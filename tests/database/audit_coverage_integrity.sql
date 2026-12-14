-- Safe to run only against a disposable migrated database.
-- Confirms sensitive role changes include actor/action/entity metadata without storing row values.
begin;

do $test$
declare
  v_user_id uuid := pg_catalog.gen_random_uuid();
  v_email text := 'audit-coverage-' || pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', '') || '@nodria.test';
  v_organization_id uuid;
  v_slug text := 'qa-audit-' || pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', '');
  v_role_event_count integer;
  v_audited_trigger_count integer;
begin
  insert into auth.users (id, aud, role, email, encrypted_password, raw_app_meta_data, raw_user_meta_data)
  values (v_user_id, 'authenticated', 'authenticated', v_email, '', '{}', '{}');
  perform pg_catalog.set_config('request.jwt.claim.sub', v_user_id::text, true);
  perform pg_catalog.set_config('request.jwt.claims', pg_catalog.jsonb_build_object(
    'sub', v_user_id, 'role', 'authenticated'
  )::text, true);

  insert into public.user_role_grants (user_id, role, granted_by)
  values (v_user_id, 'support_agent', v_user_id);
  update public.user_role_grants set role = 'fulfillment_manager'
    where user_id = v_user_id and role = 'support_agent';
  delete from public.user_role_grants
    where user_id = v_user_id and role = 'fulfillment_manager';

  select count(*)::integer into v_role_event_count
  from public.audit_events
  where entity_type = 'user_role_grants'
    and entity_id in (v_user_id::text || ':support_agent', v_user_id::text || ':fulfillment_manager')
    and actor_user_id = v_user_id;
  if v_role_event_count <> 3 then
    raise exception 'Expected actor-attributed INSERT, UPDATE, and DELETE audit events for role grants; got %', v_role_event_count;
  end if;

  if not exists (
    select 1 from public.audit_events
    where entity_type = 'user_role_grants' and entity_id = v_user_id::text || ':support_agent'
      and action = 'INSERT' and actor_user_id = v_user_id
      and changed_columns @> array['user_id', 'role', 'granted_by', 'granted_at']::text[]
  ) then
    raise exception 'Role grant audit metadata or composite entity key was not recorded';
  end if;

  select private.create_organization(v_slug, 'Auditoría QA SL', 'Auditoría QA', null, null)
    into v_organization_id;
  if not exists (
    select 1 from public.audit_events
    where entity_type = 'organizations' and entity_id = v_organization_id::text
      and action = 'INSERT' and actor_user_id = v_user_id
      and changed_columns @> array['created_by', 'slug']::text[]
  ) then
    raise exception 'Organization creation was not recorded with its actor and changed columns';
  end if;

  select count(*)::integer into v_audited_trigger_count
  from pg_catalog.pg_trigger
  where not tgisinternal
    and tgname in (
      'profiles_audit', 'user_role_grants_audit', 'organizations_audit', 'crm_leads_audit',
      'quote_inquiries_audit', 'quotes_audit', 'quote_items_audit', 'support_tickets_audit',
      'support_messages_audit', 'return_requests_audit', 'return_items_audit',
      'inventory_suppliers_audit', 'purchase_orders_audit', 'purchase_order_lines_audit',
      'purchase_order_receipts_audit', 'purchase_order_receipt_lines_audit'
    );
  if v_audited_trigger_count <> 16 then
    raise exception 'Expected audit triggers on all 16 sensitive tables; got %', v_audited_trigger_count;
  end if;
end;
$test$;

rollback;
