-- The connected storefront uses a fictional payment outcome. Let an authenticated
-- customer settle only their own B2C checkout order without a server-role key.
-- The outcome and event identifier are derived in PostgreSQL, never accepted
-- from the browser. The service-only resolver remains unavailable to customers.

create or replace function public.resolve_my_demo_payment(
  p_order_id uuid,
  p_idempotency_key text
)
returns public.payment_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_order public.orders%rowtype;
  v_event_id text;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'Authentication is required to resolve a demo checkout';
  end if;
  if p_order_id is null or p_idempotency_key is null
     or pg_catalog.char_length(p_idempotency_key) not between 8 and 120 then
    raise exception using errcode = '22023', message = 'A valid checkout order and idempotency key are required';
  end if;

  select o.* into v_order
    from public.orders o
    where o.id = p_order_id
      and o.customer_id = v_user_id
      and o.idempotency_key = p_idempotency_key
    for update;
  if not found then
    raise exception using errcode = '42501', message = 'The checkout order is not available to this account';
  end if;
  if exists (
    select 1
    from public.business_quote_orders bqo
    where bqo.order_id = v_order.id
  ) then
    raise exception using errcode = '42501', message = 'Business order payments use the organization payment flow';
  end if;

  v_event_id := pg_catalog.encode(
    extensions.digest(
      pg_catalog.convert_to(v_user_id::text || ':' || p_idempotency_key || ':approved', 'UTF8'),
      'sha256'
    ),
    'hex'
  );

  return private.resolve_demo_payment(p_order_id, 'approved', v_event_id);
end;
$$;

revoke all on function public.resolve_my_demo_payment(uuid, text) from public, anon, service_role;
grant execute on function public.resolve_my_demo_payment(uuid, text) to authenticated;
