-- Supabase may install this SECURITY DEFINER function as an event trigger.
-- PostgreSQL grants EXECUTE on new functions to PUBLIC by default, which makes
-- it appear callable through the exposed Data API even though its intended
-- caller is the DDL event trigger. Keep the trigger registration intact while
-- removing direct API-role execution privileges.
do $migration$
declare
  v_function_oid oid;
  v_role name;
begin
  select p.oid
    into v_function_oid
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname = 'rls_auto_enable'
     and p.pronargs = 0
     and p.prorettype = 'event_trigger'::pg_catalog.regtype;

  if v_function_oid is not null and exists (
    select 1 from pg_catalog.pg_event_trigger e where e.evtfoid = v_function_oid
  ) then
    execute pg_catalog.format(
      'revoke all privileges on function %s from public',
      v_function_oid::pg_catalog.regprocedure
    );

    for v_role in
      select r.rolname
        from pg_catalog.pg_roles r
       where r.rolname in ('anon', 'authenticated', 'service_role')
    loop
      execute pg_catalog.format(
        'revoke all privileges on function %s from %I',
        v_function_oid::pg_catalog.regprocedure,
        v_role
      );
    end loop;
  end if;
end;
$migration$;
