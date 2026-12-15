-- Restore checkout against the actual order_items contract. Historical
-- migration 20261030103000 used legacy column names and attempted to write to
-- generated line-total columns, so checkout failed when creating its first
-- order item. Product prices are consumer-facing IVA-inclusive amounts.
begin;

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
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Authentication is required to place an order';
  end if;
  if p_idempotency_key is null or pg_catalog.char_length(p_idempotency_key) not between 8 and 120 then
    raise exception using errcode = '22023', message = 'A valid checkout idempotency key is required';
  end if;
  if not private.is_checkout_address(p_shipping_address)
     or not private.is_checkout_address(p_billing_address) then
    raise exception using errcode = '22023', message = 'Shipping and billing addresses are incomplete';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_user_id::text || ':' || p_idempotency_key, 0)
  );

  select c.* into v_cart
    from public.carts c
    where c.id = p_cart_id
      and c.user_id = v_user_id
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
    where o.customer_id = v_user_id and o.idempotency_key = p_idempotency_key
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

commit;
