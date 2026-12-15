-- Extend column-level audit coverage without storing row values or other PII.
-- Inventory quantities and reasons remain in the append-only movement ledger.

create or replace function private.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  old_row jsonb;
  new_row jsonb;
  row_id text;
  changed text[];
begin
  if tg_op = 'INSERT' then
    new_row := pg_catalog.to_jsonb(new);
    row_id := case tg_table_name
      when 'inventory' then (new_row ->> 'warehouse_id') || ':' || (new_row ->> 'variant_id')
      when 'organization_memberships' then (new_row ->> 'organization_id') || ':' || (new_row ->> 'user_id')
      when 'user_role_grants' then (new_row ->> 'user_id') || ':' || (new_row ->> 'role')
      else new_row ->> 'id'
    end;
    select coalesce(pg_catalog.array_agg(fields.key order by fields.key), '{}'::text[])
      into changed
      from pg_catalog.jsonb_each(new_row) as fields(key, value);
  elsif tg_op = 'DELETE' then
    old_row := pg_catalog.to_jsonb(old);
    row_id := case tg_table_name
      when 'inventory' then (old_row ->> 'warehouse_id') || ':' || (old_row ->> 'variant_id')
      when 'organization_memberships' then (old_row ->> 'organization_id') || ':' || (old_row ->> 'user_id')
      when 'user_role_grants' then (old_row ->> 'user_id') || ':' || (old_row ->> 'role')
      else old_row ->> 'id'
    end;
    select coalesce(pg_catalog.array_agg(fields.key order by fields.key), '{}'::text[])
      into changed
      from pg_catalog.jsonb_each(old_row) as fields(key, value);
  else
    old_row := pg_catalog.to_jsonb(old);
    new_row := pg_catalog.to_jsonb(new);
    row_id := case tg_table_name
      when 'inventory' then (new_row ->> 'warehouse_id') || ':' || (new_row ->> 'variant_id')
      when 'organization_memberships' then (new_row ->> 'organization_id') || ':' || (new_row ->> 'user_id')
      when 'user_role_grants' then (new_row ->> 'user_id') || ':' || (new_row ->> 'role')
      else new_row ->> 'id'
    end;
    select coalesce(pg_catalog.array_agg(fields.key order by fields.key), '{}'::text[])
      into changed
      from pg_catalog.jsonb_each(new_row) as fields(key, value)
      where old_row -> fields.key is distinct from fields.value;
  end if;

  insert into public.audit_events (actor_user_id, action, entity_type, entity_id, changed_columns)
  values ((select auth.uid()), tg_op, tg_table_name, row_id, changed);

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$function$;

revoke all on function private.audit_row_change() from public, anon, authenticated, service_role;

do $migration$
declare
  v_table text;
  v_trigger text;
  v_operation text;
begin
  for v_table, v_trigger, v_operation in
    select * from (values
      ('profiles', 'profiles_audit', 'INSERT OR UPDATE OR DELETE'),
      ('user_role_grants', 'user_role_grants_audit', 'INSERT OR UPDATE OR DELETE'),
      ('organizations', 'organizations_audit', 'INSERT OR UPDATE OR DELETE'),
      ('crm_leads', 'crm_leads_audit', 'INSERT OR UPDATE OR DELETE'),
      ('quote_inquiries', 'quote_inquiries_audit', 'INSERT OR UPDATE OR DELETE'),
      ('quotes', 'quotes_audit', 'INSERT OR UPDATE OR DELETE'),
      ('quote_items', 'quote_items_audit', 'INSERT OR UPDATE OR DELETE'),
      ('support_tickets', 'support_tickets_audit', 'INSERT OR UPDATE OR DELETE'),
      ('support_messages', 'support_messages_audit', 'INSERT OR UPDATE OR DELETE'),
      ('return_requests', 'return_requests_audit', 'INSERT OR UPDATE OR DELETE'),
      ('return_items', 'return_items_audit', 'INSERT OR UPDATE OR DELETE'),
      ('inventory_suppliers', 'inventory_suppliers_audit', 'INSERT OR UPDATE OR DELETE'),
      ('purchase_orders', 'purchase_orders_audit', 'INSERT OR UPDATE OR DELETE'),
      ('purchase_order_lines', 'purchase_order_lines_audit', 'INSERT OR UPDATE OR DELETE'),
      ('purchase_order_receipts', 'purchase_order_receipts_audit', 'INSERT OR UPDATE OR DELETE'),
      ('purchase_order_receipt_lines', 'purchase_order_receipt_lines_audit', 'INSERT OR UPDATE OR DELETE')
    ) as audit_targets(table_name, trigger_name, trigger_operation)
  loop
    execute pg_catalog.format('drop trigger if exists %I on public.%I', v_trigger, v_table);
    execute pg_catalog.format(
      'create trigger %I after %s on public.%I for each row execute function private.audit_row_change()',
      v_trigger, v_operation, v_table
    );
  end loop;
end;
$migration$;
