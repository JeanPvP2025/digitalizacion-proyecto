-- Run only against an isolated, migrated test database.
begin;
do $$
declare
  v_variant uuid;
begin
  select v.id into v_variant
  from public.product_variants v
  join public.products p on p.id = v.product_id
  join public.inventory i on i.variant_id = v.id
  join public.warehouses w on w.id = i.warehouse_id
  where v.is_active and p.is_published and w.is_active and i.on_hand > i.reserved
  order by v.id limit 1;
  if v_variant is null then raise exception 'An available published fixture is required'; end if;
  perform pg_catalog.set_config('test.guest_variant', v_variant::text, true);
  if has_function_privilege('authenticated', 'public.checkout_as_guest(uuid,jsonb,jsonb)', 'execute') then
    raise exception 'Authenticated role must use account checkout';
  end if;
end $$;
set local role anon;
do $$
declare
  v_key uuid := pg_catalog.gen_random_uuid();
  v_items jsonb := pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
    'variant_id', current_setting('test.guest_variant'), 'quantity', 1));
  v_address jsonb := '{"fullName":"Cliente Invitado","email":"guest@example.test","phone":"","address":"Calle Ficticia 10","postalCode":"28013","city":"Madrid","province":"Madrid","countryCode":"ES"}';
  v_first record;
  v_retry record;
begin
  select * into strict v_first from public.checkout_as_guest(v_key, v_items, v_address);
  select * into strict v_retry from public.checkout_as_guest(v_key, v_items, v_address);
  if v_first.order_id <> v_retry.order_id then raise exception 'Guest retry duplicated order'; end if;
  begin
    perform public.checkout_as_guest(v_key, v_items, v_address || '{"city":"Barcelona"}'::jsonb);
    raise exception 'Changed guest payload was accepted';
  exception when unique_violation then null;
  end;
  begin
    perform public.checkout_as_guest(pg_catalog.gen_random_uuid(), v_items || v_items, v_address);
    raise exception 'Duplicate guest lines were accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.checkout_as_guest(pg_catalog.gen_random_uuid(), v_items, v_address || '{"unexpected":"value"}'::jsonb);
    raise exception 'Unexpected address fields were accepted';
  exception when invalid_parameter_value then null;
  end;
  perform pg_catalog.set_config('test.guest_order', v_first.order_id::text, true);
end $$;
reset role;
do $$
begin
  if not exists (select 1 from public.orders where id = current_setting('test.guest_order')::uuid
      and customer_id is null and status = 'paid') then
    raise exception 'Guest order was not paid without an account';
  end if;
end $$;
-- Staff can see the guest snapshot through the guarded CRM read models.
insert into auth.users (id, aud, role, email, encrypted_password, raw_app_meta_data, raw_user_meta_data)
values ('10000000-0000-4000-8000-00000000a901', 'authenticated', 'authenticated', 'guest-qa-sales@example.test', '', '{}', '{}');
insert into public.user_role_grants (user_id, role)
values ('10000000-0000-4000-8000-00000000a901', 'sales_manager');
set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-00000000a901', true);
do $$
begin
  if not exists (select 1 from public.crm_order_detail(current_setting('test.guest_order')::uuid)
    where customer_id is null and customer_name = 'Cliente Invitado' and customer_email = 'guest@example.test') then
    raise exception 'Guest order missing from staff CRM detail';
  end if;
  if not exists (select 1 from public.crm_orders(null, 'guest@example.test', null, null, null, null, 50, 0)
    where order_id = current_setting('test.guest_order')::uuid) then
    raise exception 'Guest order missing from staff CRM search';
  end if;
end $$;
reset role;
rollback;
