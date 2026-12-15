-- Portable-only audited password recovery, applied after local-auth.sql.
-- Access is restricted to the local database owner and the bundled console tool.

create table if not exists private.local_auth_admin_recovery_events (
  event_id uuid primary key default pg_catalog.gen_random_uuid(),
  occurred_at timestamptz not null default pg_catalog.now(),
  operator_name text not null check (pg_catalog.length(operator_name) between 1 and 128),
  target_user_id uuid references auth.users(id) on delete set null,
  target_email_hash bytea not null check (pg_catalog.octet_length(target_email_hash) = 32)
);

revoke all on private.local_auth_admin_recovery_events from public, anon, authenticated, service_role;

create or replace function private.local_auth_admin_recover_password(
  p_email text,
  p_password text,
  p_operator_name text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := pg_catalog.lower(pg_catalog.btrim(p_email));
  v_email_hash bytea;
  v_user_id uuid;
  v_event_id uuid := pg_catalog.gen_random_uuid();
  v_count integer;
begin
  if p_email is null or p_password is null or p_operator_name is null
    or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or pg_catalog.length(v_email) > 254
    or pg_catalog.octet_length(pg_catalog.convert_to(p_password, 'UTF8')) < 8
    or pg_catalog.octet_length(pg_catalog.convert_to(p_password, 'UTF8')) > 72
    or pg_catalog.length(pg_catalog.btrim(p_operator_name)) < 1
    or pg_catalog.length(p_operator_name) > 128 then
    return null;
  end if;

  select u.id into v_user_id
  from auth.users as u
  where pg_catalog.lower(u.email) = v_email
    and u.deleted_at is null
    and (u.banned_until is null or u.banned_until <= pg_catalog.now())
  for update;
  if v_user_id is null then return null; end if;

  update auth.users
    set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf', 12)),
        updated_at = pg_catalog.now()
    where id = v_user_id and deleted_at is null;
  get diagnostics v_count = row_count;
  if v_count <> 1 then return null; end if;

  update private.local_auth_sessions
    set revoked_at = pg_catalog.now()
    where user_id = v_user_id and revoked_at is null;

  v_email_hash := extensions.digest(pg_catalog.convert_to(v_email, 'UTF8'), 'sha256');
  update private.local_auth_login_limits
    set window_started_at = pg_catalog.now(), failed_attempts = 0, blocked_until = null
    where email_hash = v_email_hash;

  insert into private.local_auth_admin_recovery_events (
    event_id, occurred_at, operator_name, target_user_id, target_email_hash
  ) values (
    v_event_id, pg_catalog.now(), pg_catalog.btrim(p_operator_name), v_user_id, v_email_hash
  );

  return v_event_id;
end;
$$;

revoke all on function private.local_auth_admin_recover_password(text, text, text)
  from public, anon, authenticated, service_role;
