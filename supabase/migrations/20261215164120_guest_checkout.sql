-- Guest checkout uses the same stock locks, price calculation and payment
-- simulation as account checkout. No auth account or role is created.
begin;
alter table public.carts alter column user_id drop not null;
alter table public.carts add column guest_checkout_key uuid unique;
alter table public.carts add constraint carts_owner_or_guest_check check (
  (user_id is not null and guest_checkout_key is null) or
  (user_id is null and guest_checkout_key is not null and organization_id is null)
);
alter table public.orders alter column customer_id drop not null;
create unique index orders_guest_idempotency_idx on public.orders (idempotency_key) where customer_id is null;

create or replace function private.place_order(
  p_cart_id uuid,
  p_idempotency_key text,
  p_shipping_address jsonb,
  p_billing_address jsonb
)
returns table(order_id uuid, order_number text, grand_total numeric, currency text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_cart public.carts%rowtype;
  v_existing public.orders%rowtype;
  v_item record;
  v_stock record;
  v_order_id uuid;
  v_order_number text;
  v_order_item_id uuid;
  v_currency text;
  v_subtotal numeric(12,2) := 0;
  v_tax_total numeric(12,2) := 0;
  v_grand_total numeric(12,2);
  v_available integer;
  v_remaining integer;
  v_take integer;
  v_payload_items jsonb;
  v_checkout_fingerprint text;
begin
  -- Anonymous checkout is reachable only through the guest wrapper. Its random
  -- UUID key must also match the private cart created by that wrapper.
  if v_user_id is null and (p_idempotency_key is null or p_idempotency_key !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') then
    raise exception using errcode = '28000', message = 'A guest checkout key is required';
  end if;
  if p_idempotency_key is null or pg_catalog.char_length(p_idempotency_key) not between 8 and 120 then
    raise exception using errcode = '22023', message = 'A valid checkout idempotency key is required';
  end if;
  if not private.is_checkout_address(p_shipping_address)
     or not private.is_checkout_address(p_billing_address) then
    raise exception using errcode = '22023', message = 'Shipping and billing addresses are incomplete';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(coalesce(v_user_id::text, 'guest') || ':' || p_idempotency_key, 0)
  );

  select c.* into v_cart
    from public.carts c
    where c.id = p_cart_id
      and ((v_user_id is not null and c.user_id = v_user_id)
        or (v_user_id is null and c.user_id is null and c.guest_checkout_key::text = pg_catalog.lower(p_idempotency_key)))
      and c.status in ('active', 'converted')
    for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Customer cart not found';
  end if;
  if v_cart.organization_id is not null and not private.is_org_member(v_cart.organization_id) then
    raise exception using errcode = '42501', message = 'The current user is not a member of this organization';
  end if;

  perform ci.id
    from public.cart_items ci
    where ci.cart_id = p_cart_id
    order by ci.variant_id
    for update of ci;
  if not exists (select 1 from public.cart_items ci where ci.cart_id = p_cart_id) then
    raise exception using errcode = '22023', message = 'Cannot place an empty cart';
  end if;
  select pg_catalog.jsonb_agg(
           pg_catalog.jsonb_build_array(ci.variant_id::text, ci.quantity)
           order by ci.variant_id
         )
    into v_payload_items
    from public.cart_items ci
    where ci.cart_id = p_cart_id;
  v_checkout_fingerprint := private.checkout_payload_fingerprint(
    v_payload_items, p_shipping_address, p_billing_address
  );

  select o.* into v_existing
    from public.orders o
    where o.customer_id is not distinct from v_user_id and o.idempotency_key = p_idempotency_key
    for update;
  if found then
    if v_existing.checkout_fingerprint is distinct from v_checkout_fingerprint then
      raise exception using errcode = '23505', message = 'Checkout idempotency key was reused with a different payload';
    end if;
    return query select v_existing.id, v_existing.order_number, v_existing.grand_total, v_existing.currency;
    return;
  end if;
  if v_cart.status <> 'active' then
    raise exception using errcode = 'P0002', message = 'Active cart not found';
  end if;

  -- Lock variants and all active warehouse rows before checking availability.
  -- Published storefront items and tagged PC Builder components are sellable.
  for v_item in
    select ci.variant_id, ci.quantity, v.sku, v.current_price, v.currency, v.tax_rate,
           v.title as variant_title, v.attributes, v.is_active,
           p.id as product_id, p.name as product_name, p.is_published
      from public.cart_items ci
      join public.product_variants v on v.id = ci.variant_id
      join public.products p on p.id = v.product_id
      where ci.cart_id = p_cart_id
      order by ci.variant_id
      for share of v, p
  loop
    if not v_item.is_active or not (v_item.is_published or (v_item.attributes ? 'pc_builder')) then
      raise exception using errcode = 'P0001', message = 'A cart item is no longer available';
    end if;
    if v_item.currency <> v_cart.currency then
      raise exception using errcode = '22023', message = 'Cart and product currencies do not match';
    end if;
    if v_currency is null then
      v_currency := v_item.currency;
    elsif v_currency <> v_item.currency then
      raise exception using errcode = '22023', message = 'A cart cannot mix currencies';
    end if;

    perform i.warehouse_id
      from public.inventory i
      join public.warehouses w on w.id = i.warehouse_id
      where i.variant_id = v_item.variant_id and w.is_active
      order by w.code, i.warehouse_id
      for update of i;
    select coalesce(pg_catalog.sum(i.on_hand - i.reserved), 0)::integer into v_available
      from public.inventory i
      join public.warehouses w on w.id = i.warehouse_id
      where i.variant_id = v_item.variant_id and w.is_active;
    if v_available < v_item.quantity then
      raise exception using errcode = 'P0001', message = 'Insufficient inventory for variant ' || v_item.sku;
    end if;

    -- current_price includes IVA; match the generated order_items snapshots.
    v_subtotal := v_subtotal + pg_catalog.round(
      v_item.current_price * v_item.quantity / (1 + v_item.tax_rate), 2
    );
    v_tax_total := v_tax_total + pg_catalog.round(v_item.current_price * v_item.quantity, 2)
      - pg_catalog.round(v_item.current_price * v_item.quantity / (1 + v_item.tax_rate), 2);
  end loop;

  if v_currency is null then
    raise exception using errcode = '22023', message = 'Cannot place an empty cart';
  end if;
  v_grand_total := v_subtotal + v_tax_total;
  v_order_id := pg_catalog.gen_random_uuid();
  v_order_number := 'NOD-' || pg_catalog.to_char(pg_catalog.now(), 'YYYYMMDD') || '-'
    || pg_catalog.upper(pg_catalog.substr(pg_catalog.replace(v_order_id::text, '-', ''), 1, 10));

  insert into public.orders (
    id, order_number, customer_id, status, subtotal, tax_total, grand_total,
    currency, shipping_address, billing_address, idempotency_key, checkout_fingerprint
  ) values (
    v_order_id, v_order_number, v_user_id, 'pending_payment', v_subtotal, v_tax_total,
    v_grand_total, v_currency, p_shipping_address, p_billing_address, p_idempotency_key,
    v_checkout_fingerprint
  );

  for v_item in
    select ci.variant_id, ci.quantity, v.sku, v.current_price, v.currency, v.tax_rate,
           v.title as variant_title, v.attributes,
           p.id as product_id, p.name as product_name
      from public.cart_items ci
      join public.product_variants v on v.id = ci.variant_id
      join public.products p on p.id = v.product_id
      where ci.cart_id = p_cart_id
      order by ci.variant_id
  loop
    v_order_item_id := pg_catalog.gen_random_uuid();
    insert into public.order_items (
      id, order_id, variant_id, product_id, product_name, product_sku,
      variant_title, variant_attributes, quantity, unit_price, currency, tax_rate
    ) values (
      v_order_item_id, v_order_id, v_item.variant_id, v_item.product_id, v_item.product_name,
      v_item.sku, v_item.variant_title, v_item.attributes, v_item.quantity,
      v_item.current_price, v_item.currency, v_item.tax_rate
    );

    v_remaining := v_item.quantity;
    for v_stock in
      select i.warehouse_id, (i.on_hand - i.reserved)::integer as available
        from public.inventory i
        join public.warehouses w on w.id = i.warehouse_id
        where i.variant_id = v_item.variant_id and w.is_active and (i.on_hand - i.reserved) > 0
        order by w.code, i.warehouse_id
        for update of i
    loop
      exit when v_remaining = 0;
      v_take := least(v_remaining, v_stock.available);
      update public.inventory
        set reserved = reserved + v_take, updated_at = pg_catalog.now()
        where warehouse_id = v_stock.warehouse_id and variant_id = v_item.variant_id;
      insert into public.inventory_reservations (order_item_id, warehouse_id, quantity)
        values (v_order_item_id, v_stock.warehouse_id, v_take);
      v_remaining := v_remaining - v_take;
    end loop;
    if v_remaining > 0 then
      raise exception using errcode = 'P0001', message = 'Inventory changed during checkout; retry the order';
    end if;
  end loop;

  insert into public.payment_transactions (order_id, provider, status, amount, currency)
    values (v_order_id, 'checkout', 'pending', v_grand_total, v_currency);
  insert into public.order_events (order_id, actor_user_id, event_key, note, details)
    values (v_order_id, v_user_id, 'order_created', 'Pedido creado; pago pendiente',
      pg_catalog.jsonb_build_object('status', 'pending_payment'));
  update public.carts set status = 'converted' where id = p_cart_id;

  return query select v_order_id, v_order_number, v_grand_total, v_currency;
end;
$$;

-- The UUID is a random, unguessable retry capability. No guest order lookup
-- or address is exposed. A replay must match the original payload.
create or replace function public.checkout_as_guest(
  p_key uuid, p_items jsonb, p_address jsonb
)
returns table(order_id uuid, order_number text, grand_total numeric, currency text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cart uuid;
  v_order public.orders%rowtype;
  v_item jsonb;
  v_items jsonb;
  v_fingerprint text;
  v_result record;
  v_count integer;
begin
  if auth.uid() is not null or p_key is null then
    raise exception using errcode = '42501', message = 'Guest checkout requires an anonymous request';
  end if;
  if pg_catalog.jsonb_typeof(p_address) is distinct from 'object'
     or pg_catalog.octet_length(p_address::text) > 2048
     or p_address - array['fullName','email','phone','address','postalCode','city','province','countryCode'] <> '{}'::jsonb
     or not private.is_checkout_address(p_address)
     or pg_catalog.char_length(coalesce(p_address ->> 'fullName', '')) not between 2 and 100
     or pg_catalog.char_length(coalesce(p_address ->> 'address', '')) not between 5 and 160
     or pg_catalog.char_length(coalesce(p_address ->> 'city', '')) not between 2 and 80
     or coalesce(p_address ->> 'email', '') !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
     or pg_catalog.char_length(coalesce(p_address ->> 'email', '')) > 200
     or pg_catalog.char_length(coalesce(p_address ->> 'phone', '')) > 30
     or pg_catalog.char_length(coalesce(p_address ->> 'province', '')) not between 2 and 80 then
    raise exception using errcode = '22023', message = 'Invalid guest delivery address';
  end if;
  if pg_catalog.jsonb_typeof(p_items) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'Invalid checkout items';
  end if;
  v_count := pg_catalog.jsonb_array_length(p_items);
  if v_count not between 1 and 32 then
    raise exception using errcode = '22023', message = 'Invalid checkout item count';
  end if;
  for v_item in select e.value from pg_catalog.jsonb_array_elements(p_items) e(value)
  loop
    if pg_catalog.jsonb_typeof(v_item) is distinct from 'object'
       or v_item - 'variant_id' - 'quantity' <> '{}'::jsonb
       or coalesce(v_item ->> 'variant_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or coalesce(v_item ->> 'quantity', '') !~ '^(1|2|3|4|5|6|7|8|9|10)$' then
      raise exception using errcode = '22023', message = 'Invalid checkout item';
    end if;
  end loop;
  if v_count <> (select pg_catalog.count(distinct (e.value ->> 'variant_id')::uuid)::integer
    from pg_catalog.jsonb_array_elements(p_items) e(value)) then
    raise exception using errcode = '22023', message = 'Duplicate checkout item';
  end if;
  select pg_catalog.jsonb_agg(
    pg_catalog.jsonb_build_array((e.value ->> 'variant_id')::uuid::text, (e.value ->> 'quantity')::integer)
    order by (e.value ->> 'variant_id')::uuid
  ) into v_items from pg_catalog.jsonb_array_elements(p_items) e(value);
  v_fingerprint := private.checkout_payload_fingerprint(v_items, p_address, p_address);
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('guest:' || p_key::text, 0));
  select o.* into v_order from public.orders o
    where o.customer_id is null and o.idempotency_key = p_key::text for update;
  if found then
    if v_order.checkout_fingerprint is distinct from v_fingerprint then
      raise exception using errcode = '23505', message = 'Checkout idempotency key was reused with a different payload';
    end if;
  else
    -- Bound direct anonymous RPC abuse even when callers bypass the web server.
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('nodria-guest-checkout-quota', 0));
    if (select pg_catalog.count(*) from public.orders o
      where o.customer_id is null and o.placed_at > pg_catalog.now() - interval '1 minute') >= 60 then
      raise exception using errcode = '53300', message = 'Guest checkout capacity reached';
    end if;
    insert into public.carts (user_id, guest_checkout_key) values (null, p_key) returning id into v_cart;
    insert into public.cart_items (cart_id, variant_id, quantity)
      select v_cart, (e.value ->> 'variant_id')::uuid, (e.value ->> 'quantity')::integer
      from pg_catalog.jsonb_array_elements(p_items) e(value);
    select * into v_result from private.place_order(v_cart, p_key::text, p_address, p_address);
    select o.* into strict v_order from public.orders o where o.id = v_result.order_id;
  end if;
  perform private.resolve_demo_payment(v_order.id, 'approved',
    pg_catalog.encode(extensions.digest(pg_catalog.convert_to('guest:' || p_key::text || ':approved', 'UTF8'), 'sha256'), 'hex'));
  return query select v_order.id, v_order.order_number, v_order.grand_total, v_order.currency;
end;
$$;
revoke all on function public.checkout_as_guest(uuid, jsonb, jsonb) from public, authenticated, service_role;
grant execute on function public.checkout_as_guest(uuid, jsonb, jsonb) to anon;

create or replace function public.crm_orders(
  p_customer_id uuid default null,
  p_query text default null,
  p_order_status text default null,
  p_payment_status text default null,
  p_fulfillment_status text default null,
  p_return_status text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  order_id uuid,
  order_number text,
  customer_id uuid,
  customer_name text,
  customer_email text,
  organization_name text,
  order_status text,
  payment_status text,
  fulfillment_status text,
  return_status text,
  grand_total numeric,
  currency text,
  placed_at timestamptz,
  total_count bigint
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_query text := pg_catalog.left(pg_catalog.btrim(coalesce(p_query, '')), 100);
begin
  if auth.uid() is null or not (select private.has_any_staff_role(array['sales_manager', 'super_admin']::public.app_role[])) then
    raise exception using errcode = '42501', message = 'CRM order access is required';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 100 or p_offset is null or p_offset < 0 or p_offset > 100000 then
    raise exception using errcode = '22023', message = 'Invalid order pagination';
  end if;
  if p_order_status is not null and p_order_status not in ('pending_payment', 'paid', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded') then
    raise exception using errcode = '22023', message = 'Invalid order status filter';
  end if;
  if p_payment_status is not null and p_payment_status not in ('pending', 'authorized', 'paid', 'failed', 'partially_refunded', 'refunded') then
    raise exception using errcode = '22023', message = 'Invalid payment status filter';
  end if;
  if p_fulfillment_status is not null and p_fulfillment_status not in ('not_started', 'pending', 'picking', 'packed', 'shipped', 'delivered', 'cancelled', 'not_required') then
    raise exception using errcode = '22023', message = 'Invalid fulfillment status filter';
  end if;
  if p_return_status is not null and p_return_status not in ('requested', 'approved', 'rejected', 'received', 'refunded', 'closed') then
    raise exception using errcode = '22023', message = 'Invalid return status filter';
  end if;

  return query
  with classified as (
    select
      o.id,
      o.order_number,
      o.customer_id,
      coalesce(nullif(p.display_name, ''), nullif(o.shipping_address ->> 'fullName', ''), 'Invitado') as customer_name,
      coalesce(p.email, o.shipping_address ->> 'email', '') as customer_email,
      org.display_name as organization_name,
      o.status::text as order_status,
      latest_payment.status as payment_status,
      case
        when o.status = 'cancelled' then 'cancelled'
        when o.status = 'refunded' then 'not_required'
        when coalesce(event_flags.was_delivered, false) then 'delivered'
        when o.status = 'shipped' or coalesce(event_flags.was_shipped, false) then 'shipped'
        when coalesce(event_flags.was_packed, false) then 'packed'
        when coalesce(event_flags.was_picking, false) then 'picking'
        when o.status in ('paid', 'processing') then 'pending'
        else 'not_started'
      end as fulfillment_status,
      latest_return.status as return_status,
      o.grand_total,
      o.currency,
      o.placed_at
    from public.orders o
    left join public.profiles p on p.id = o.customer_id
    left join public.organizations org on org.id = o.organization_id
    left join lateral (
      select pt.status::text as status
      from public.payment_transactions pt
      where pt.order_id = o.id
      order by pt.created_at desc, pt.id desc
      limit 1
    ) latest_payment on true
    left join lateral (
      select
        pg_catalog.bool_or(e.event_key = 'order_picking_started') as was_picking,
        pg_catalog.bool_or(e.event_key = 'order_packed') as was_packed,
        pg_catalog.bool_or(e.event_key = 'order_shipped') as was_shipped,
        pg_catalog.bool_or(e.event_key = 'order_delivered') as was_delivered
      from public.order_events e
      where e.order_id = o.id
    ) event_flags on true
    left join lateral (
      select rr.status::text as status
      from public.return_requests rr
      where rr.order_id = o.id
      order by rr.requested_at desc, rr.id desc
      limit 1
    ) latest_return on true
    where not exists (
        select 1 from public.user_role_grants g where g.user_id = p.id
      )
      and (p_customer_id is null or o.customer_id = p_customer_id)
      and (p_order_status is null or o.status::text = p_order_status)
      and (p_payment_status is null or latest_payment.status = p_payment_status)
      and (p_return_status is null or latest_return.status = p_return_status)
      and (p_fulfillment_status is null or
        case
          when o.status = 'cancelled' then 'cancelled'
          when o.status = 'refunded' then 'not_required'
          when coalesce(event_flags.was_delivered, false) then 'delivered'
          when o.status = 'shipped' or coalesce(event_flags.was_shipped, false) then 'shipped'
          when coalesce(event_flags.was_packed, false) then 'packed'
          when coalesce(event_flags.was_picking, false) then 'picking'
          when o.status in ('paid', 'processing') then 'pending'
          else 'not_started'
        end = p_fulfillment_status)
      and (
        v_query = ''
        or pg_catalog.strpos(pg_catalog.lower(o.order_number), pg_catalog.lower(v_query)) > 0
        or pg_catalog.strpos(pg_catalog.lower(coalesce(p.display_name, o.shipping_address ->> 'fullName', '')), pg_catalog.lower(v_query)) > 0
        or pg_catalog.strpos(pg_catalog.lower(coalesce(p.email, o.shipping_address ->> 'email', '')), pg_catalog.lower(v_query)) > 0
        or pg_catalog.strpos(pg_catalog.lower(coalesce(org.display_name, '')), pg_catalog.lower(v_query)) > 0
        or exists (
          select 1 from public.order_items oi
          where oi.order_id = o.id
            and (pg_catalog.strpos(pg_catalog.lower(oi.product_name), pg_catalog.lower(v_query)) > 0
              or pg_catalog.strpos(pg_catalog.lower(oi.product_sku), pg_catalog.lower(v_query)) > 0)
        )
      )
  )
  select
    c.id, c.order_number, c.customer_id, c.customer_name, c.customer_email,
    c.organization_name, c.order_status, c.payment_status, c.fulfillment_status,
    c.return_status, c.grand_total, c.currency, c.placed_at,
    pg_catalog.count(*) over ()::bigint
  from classified c
  order by c.placed_at desc, c.id
  limit p_limit offset p_offset;
end;
$$;

revoke all on function public.crm_orders(uuid, text, text, text, text, text, integer, integer) from public, anon;
grant execute on function public.crm_orders(uuid, text, text, text, text, text, integer, integer) to authenticated;

create or replace function public.crm_order_detail(p_order_id uuid)
returns table (
  order_id uuid,
  order_number text,
  customer_id uuid,
  customer_name text,
  customer_email text,
  organization_name text,
  order_status text,
  payment_status text,
  fulfillment_status text,
  return_status text,
  subtotal numeric,
  tax_total numeric,
  shipping_total numeric,
  discount_total numeric,
  grand_total numeric,
  currency text,
  placed_at timestamptz,
  items jsonb,
  timeline jsonb
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not (select private.has_any_staff_role(array['sales_manager', 'super_admin']::public.app_role[])) then
    raise exception using errcode = '42501', message = 'CRM order access is required';
  end if;

  return query
  select
    o.id,
    o.order_number,
    o.customer_id,
    coalesce(nullif(p.display_name, ''), nullif(o.shipping_address ->> 'fullName', ''), 'Invitado'),
    coalesce(p.email, o.shipping_address ->> 'email', ''),
    org.display_name,
    o.status::text,
    latest_payment.status,
    case
      when o.status = 'cancelled' then 'cancelled'
      when o.status = 'refunded' then 'not_required'
      when coalesce(event_flags.was_delivered, false) then 'delivered'
      when o.status = 'shipped' or coalesce(event_flags.was_shipped, false) then 'shipped'
      when coalesce(event_flags.was_packed, false) then 'packed'
      when coalesce(event_flags.was_picking, false) then 'picking'
      when o.status in ('paid', 'processing') then 'pending'
      else 'not_started'
    end,
    latest_return.status,
    o.subtotal,
    o.tax_total,
    o.shipping_total,
    o.discount_total,
    o.grand_total,
    o.currency,
    o.placed_at,
    coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'productName', oi.product_name,
        'sku', oi.product_sku,
        'variantTitle', oi.variant_title,
        'quantity', oi.quantity,
        'unitPrice', oi.unit_price,
        'lineTotal', oi.line_total,
        'currency', oi.currency
      ) order by oi.created_at, oi.id)
      from public.order_items oi where oi.order_id = o.id
    ), '[]'::jsonb),
    coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'eventKey', e.event_key,
        'note', e.note,
        'occurredAt', e.occurred_at
      ) order by e.occurred_at desc, e.id desc)
      from (
        select oe.id, oe.event_key, oe.note, oe.occurred_at
        from public.order_events oe
        where oe.order_id = o.id
        order by oe.occurred_at desc, oe.id desc
        limit 40
      ) e
    ), '[]'::jsonb)
  from public.orders o
  left join public.profiles p on p.id = o.customer_id
  left join public.organizations org on org.id = o.organization_id
  left join lateral (
    select pt.status::text as status
    from public.payment_transactions pt
    where pt.order_id = o.id
    order by pt.created_at desc, pt.id desc
    limit 1
  ) latest_payment on true
  left join lateral (
    select
      pg_catalog.bool_or(e.event_key = 'order_picking_started') as was_picking,
      pg_catalog.bool_or(e.event_key = 'order_packed') as was_packed,
      pg_catalog.bool_or(e.event_key = 'order_shipped') as was_shipped,
      pg_catalog.bool_or(e.event_key = 'order_delivered') as was_delivered
    from public.order_events e
    where e.order_id = o.id
  ) event_flags on true
  left join lateral (
    select rr.status::text as status
    from public.return_requests rr
    where rr.order_id = o.id
    order by rr.requested_at desc, rr.id desc
    limit 1
  ) latest_return on true
  where o.id = p_order_id
    and not exists (select 1 from public.user_role_grants g where g.user_id = p.id);
end;
$$;

revoke all on function public.crm_order_detail(uuid) from public, anon;
grant execute on function public.crm_order_detail(uuid) to authenticated;

commit;
