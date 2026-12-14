-- Central, owner-scoped carts for authenticated storefront users.
-- All mutations are serialized on the owner's active cart row so parallel
-- requests from different devices cannot overwrite one another.

begin;

create or replace function public.get_or_create_my_cart()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_cart_id uuid;
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Authentication is required';
  end if;

  insert into public.carts (user_id, status, currency)
  values (v_user_id, 'active', 'EUR')
  on conflict (user_id) where status = 'active' do nothing;

  select c.id into v_cart_id
  from public.carts c
  where c.user_id = v_user_id and c.status = 'active'
  for update;

  if v_cart_id is null then
    raise exception using errcode = 'P0001', message = 'Could not create active cart';
  end if;
  return v_cart_id;
end;
$$;

revoke all on function public.get_or_create_my_cart() from public, anon;
grant execute on function public.get_or_create_my_cart() to authenticated;

create or replace function public.mutate_my_cart(p_operation text, p_items jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_cart_id uuid;
  v_entry jsonb;
  v_variant_id uuid;
  v_product_id text;
  v_quantity integer;
  v_allowed boolean;
  v_item_count integer;
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Authentication is required';
  end if;
  if p_operation not in ('add', 'addMany', 'set', 'remove', 'clear', 'merge')
     or p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception using errcode = '22023', message = 'Invalid cart operation';
  end if;

  v_item_count := jsonb_array_length(p_items);
  if (p_operation in ('add', 'set', 'remove') and v_item_count <> 1)
     or (p_operation = 'clear' and v_item_count <> 0)
     or (p_operation in ('merge', 'addMany') and v_item_count > 64)
     or (p_operation = 'addMany' and v_item_count = 0) then
    raise exception using errcode = '22023', message = 'Invalid cart item count';
  end if;

  v_cart_id := public.get_or_create_my_cart();
  -- get_or_create_my_cart locks this same row. Keep the lock for this entire
  -- transaction, including each cart_items upsert below.

  if p_operation = 'clear' then
    delete from public.cart_items ci where ci.cart_id = v_cart_id;
    update public.carts c set updated_at = now() where c.id = v_cart_id;
    return v_cart_id;
  end if;

  for v_entry in select value from jsonb_array_elements(p_items) as item(value)
  loop
    if jsonb_typeof(v_entry) <> 'object'
       or exists (
         select 1 from jsonb_object_keys(v_entry) as entry_key(key)
         where entry_key.key not in ('variantId', 'productId', 'quantity')
       )
       or ((v_entry ? 'variantId') = (v_entry ? 'productId')) then
      raise exception using errcode = '22023', message = 'Invalid cart item';
    end if;

    v_variant_id := null;
    v_product_id := null;
    if v_entry ? 'variantId' then
      if jsonb_typeof(v_entry->'variantId') <> 'string' then
        raise exception using errcode = '22023', message = 'Invalid variant identifier';
      end if;
      v_variant_id := (v_entry->>'variantId')::uuid;
    else
      if jsonb_typeof(v_entry->'productId') <> 'string' or length(v_entry->>'productId') not between 1 and 160 then
        raise exception using errcode = '22023', message = 'Invalid product identifier';
      end if;
      v_product_id := v_entry->>'productId';
      select pv.id into v_variant_id
      from public.product_variants pv
      join public.products p on p.id = pv.product_id
      where pv.product_id = v_product_id
        and pv.is_active
        and p.is_published
        and pv.currency = 'EUR'
        and pv.attributes->'nodria_store'->>'mode' = 'academic_demo'
      order by (pv.sku = p.sku) desc, pv.current_price asc, pv.sku asc
      limit 1;
      if v_variant_id is null then
        raise exception using errcode = 'P0002', message = 'Product is not available';
      end if;
    end if;

    if p_operation = 'remove' then
      delete from public.cart_items ci
      where ci.cart_id = v_cart_id and ci.variant_id = v_variant_id;
      continue;
    end if;

    if not (v_entry ? 'quantity') or jsonb_typeof(v_entry->'quantity') <> 'number' then
      raise exception using errcode = '22023', message = 'Invalid cart quantity';
    end if;
    v_quantity := (v_entry->>'quantity')::integer;

    if p_operation = 'set' and v_quantity = 0 then
      delete from public.cart_items ci
      where ci.cart_id = v_cart_id and ci.variant_id = v_variant_id;
      continue;
    end if;
    if v_quantity not between 1 and 10 then
      raise exception using errcode = '22023', message = 'Cart quantity must be between 1 and 10';
    end if;

    select exists (
      select 1
      from public.product_variants pv
      join public.products p on p.id = pv.product_id
      where pv.id = v_variant_id
        and pv.is_active
        and (p.is_published or pv.attributes ? 'pc_builder')
    ) into v_allowed;
    if not v_allowed then
      raise exception using errcode = 'P0002', message = 'Variant is not available';
    end if;

    if p_operation in ('add', 'addMany') then
      insert into public.cart_items (cart_id, variant_id, quantity)
      values (v_cart_id, v_variant_id, v_quantity)
      on conflict (cart_id, variant_id) do update
        set quantity = least(10, public.cart_items.quantity + excluded.quantity), added_at = now();
    elsif p_operation = 'merge' then
      -- A retryable guest-cart import never doubles a cart if the response was
      -- lost. Existing shared quantity wins over the imported device snapshot.
      insert into public.cart_items (cart_id, variant_id, quantity)
      values (v_cart_id, v_variant_id, v_quantity)
      on conflict (cart_id, variant_id) do update
        set quantity = greatest(public.cart_items.quantity, excluded.quantity);
    else
      insert into public.cart_items (cart_id, variant_id, quantity)
      values (v_cart_id, v_variant_id, v_quantity)
      on conflict (cart_id, variant_id) do update
        set quantity = excluded.quantity, added_at = now();
    end if;
  end loop;

  update public.carts c set updated_at = now() where c.id = v_cart_id;
  return v_cart_id;
end;
$$;

revoke all on function public.mutate_my_cart(text, jsonb) from public, anon;
grant execute on function public.mutate_my_cart(text, jsonb) to authenticated;

-- Force authenticated browser writes through the validated, serialized RPCs.
-- Checkout still mutates carts inside its existing SECURITY DEFINER transaction.
revoke insert, update, delete on public.carts from anon, authenticated;
revoke insert, update, delete on public.cart_items from anon, authenticated;
grant select on public.carts, public.cart_items to authenticated;

commit;
