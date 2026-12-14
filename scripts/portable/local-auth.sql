-- Local authentication support for the bundled Windows runtime.
-- This migration is portable-only and must run after the project's schema
-- migrations. It stores password hashes and revocable refresh sessions in the
-- central PostgreSQL database; no browser-provided role is accepted.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;

create unique index if not exists auth_users_local_email_lower_uidx
  on auth.users (lower(email))
  where email is not null and deleted_at is null;

create table if not exists private.local_auth_sessions (
  session_id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  refresh_token_hash text not null unique check (refresh_token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  check (expires_at > created_at)
);

create index if not exists local_auth_sessions_user_idx
  on private.local_auth_sessions (user_id, expires_at desc);

create table if not exists private.local_auth_login_limits (
  email_hash bytea primary key check (octet_length(email_hash) = 32),
  window_started_at timestamptz not null default now(),
  failed_attempts integer not null default 0 check (failed_attempts between 0 and 5),
  blocked_until timestamptz
);

create table if not exists private.local_auth_setup_codes (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  claimed_user_id uuid references auth.users(id) on delete set null
);

revoke all on private.local_auth_sessions from public, anon, authenticated, service_role;
revoke all on private.local_auth_login_limits from public, anon, authenticated, service_role;
revoke all on private.local_auth_setup_codes from public, anon, authenticated, service_role;

create or replace function private.local_auth_user_json(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'id', u.id,
    'email', u.email,
    'name', pg_catalog.left(coalesce(nullif(u.raw_user_meta_data ->> 'full_name', ''), pg_catalog.split_part(u.email, '@', 1)), 120),
    'created_at', u.created_at,
    'updated_at', u.updated_at,
    'app_metadata', coalesce(u.raw_app_meta_data, '{"provider":"email","providers":["email"]}'::jsonb),
    'user_metadata', coalesce(u.raw_user_meta_data, '{}'::jsonb)
  )
  from auth.users as u
  where u.id = p_user_id
    and u.deleted_at is null
    and (u.banned_until is null or u.banned_until <= pg_catalog.now());
$$;

drop function if exists public.nodria_local_auth_signup(text, text, text);
drop function if exists private.local_auth_signup(text, text, text);

create or replace function private.local_auth_signup(
  p_email text,
  p_password text,
  p_full_name text,
  p_bootstrap_code text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := pg_catalog.lower(pg_catalog.btrim(p_email));
  v_name text := pg_catalog.btrim(p_full_name);
  v_user_id uuid;
  v_setup_hash text;
begin
  if v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or pg_catalog.length(v_email) > 254
    or pg_catalog.octet_length(pg_catalog.convert_to(p_password, 'UTF8')) < 8
    or pg_catalog.octet_length(pg_catalog.convert_to(p_password, 'UTF8')) > 72
    or pg_catalog.length(v_name) < 2
    or pg_catalog.length(v_name) > 120 then
    return null;
  end if;

  if p_bootstrap_code is not null then
    if pg_catalog.length(p_bootstrap_code) > 256 then return null; end if;
    v_setup_hash := encode(extensions.digest(pg_catalog.convert_to(p_bootstrap_code, 'UTF8'), 'sha256'), 'hex');
    perform 1
      from private.local_auth_setup_codes
      where token_hash = v_setup_hash
        and claimed_at is null
        and created_at > pg_catalog.now() - interval '24 hours'
      for update;
    if not found then return null; end if;
  end if;

  insert into auth.users (
    id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmed_at
  ) values (
    pg_catalog.gen_random_uuid(), 'authenticated', 'authenticated', v_email,
    extensions.crypt(p_password, extensions.gen_salt('bf', 12)), pg_catalog.now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    pg_catalog.jsonb_build_object('full_name', v_name), pg_catalog.now(), pg_catalog.now(), pg_catalog.now()
  )
  on conflict do nothing
  returning id into v_user_id;

  if v_user_id is null then
    return null;
  end if;

  if p_bootstrap_code is not null then
    insert into public.user_role_grants (user_id, role, granted_by)
    values (v_user_id, 'super_admin', v_user_id)
    on conflict (user_id, role) do nothing;
    update private.local_auth_setup_codes
      set claimed_at = pg_catalog.now(), claimed_user_id = v_user_id
      where token_hash = v_setup_hash and claimed_at is null;
  end if;

  -- The existing on_auth_user_created_profile trigger creates the profile.
  return private.local_auth_user_json(v_user_id);
end;
$$;

create or replace function private.local_auth_login(p_email text, p_password text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := pg_catalog.lower(pg_catalog.btrim(p_email));
  v_email_hash bytea;
  v_limit private.local_auth_login_limits%rowtype;
  v_user_id uuid;
begin
  if v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or pg_catalog.length(v_email) > 254
    or pg_catalog.length(p_password) > 72 then
    return null;
  end if;

  v_email_hash := extensions.digest(pg_catalog.convert_to(v_email, 'UTF8'), 'sha256');
  insert into private.local_auth_login_limits (email_hash)
  values (v_email_hash)
  on conflict (email_hash) do nothing;

  select * into v_limit
  from private.local_auth_login_limits
  where email_hash = v_email_hash
  for update;

  if v_limit.blocked_until is not null and v_limit.blocked_until > pg_catalog.now() then
    return null;
  end if;

  if v_limit.window_started_at < pg_catalog.now() - interval '15 minutes' then
    update private.local_auth_login_limits
      set window_started_at = pg_catalog.now(), failed_attempts = 0, blocked_until = null
      where email_hash = v_email_hash;
  end if;

  select u.id into v_user_id
  from auth.users as u
  where pg_catalog.lower(u.email) = v_email
    and u.deleted_at is null
    and (u.banned_until is null or u.banned_until <= pg_catalog.now())
    and u.encrypted_password = extensions.crypt(p_password, u.encrypted_password)
  limit 1;

  if v_user_id is null then
    update private.local_auth_login_limits
      set failed_attempts = case
            when window_started_at < pg_catalog.now() - interval '15 minutes' then 1
            else least(failed_attempts + 1, 5)
          end,
          window_started_at = case
            when window_started_at < pg_catalog.now() - interval '15 minutes' then pg_catalog.now()
            else window_started_at
          end,
          blocked_until = case
            when window_started_at < pg_catalog.now() - interval '15 minutes' then null
            when failed_attempts + 1 >= 5 then pg_catalog.now() + interval '15 minutes'
            else blocked_until
          end
      where email_hash = v_email_hash;
    return null;
  end if;

  update private.local_auth_login_limits
    set window_started_at = pg_catalog.now(), failed_attempts = 0, blocked_until = null
    where email_hash = v_email_hash;

  return private.local_auth_user_json(v_user_id);
end;
$$;

create or replace function private.local_auth_add_session(
  p_user_id uuid,
  p_session_id uuid,
  p_refresh_token_hash text,
  p_expires_at timestamptz
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_refresh_token_hash !~ '^[0-9a-f]{64}$'
    or p_expires_at <= pg_catalog.now()
    or p_expires_at > pg_catalog.now() + interval '30 days'
    or private.local_auth_user_json(p_user_id) is null then
    return false;
  end if;

  insert into private.local_auth_sessions (session_id, user_id, refresh_token_hash, expires_at)
  values (p_session_id, p_user_id, p_refresh_token_hash, p_expires_at);
  return true;
exception when unique_violation then
  return false;
end;
$$;

create or replace function private.local_auth_rotate_session(
  p_old_refresh_token_hash text,
  p_new_session_id uuid,
  p_new_refresh_token_hash text,
  p_new_expires_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
begin
  if p_old_refresh_token_hash !~ '^[0-9a-f]{64}$'
    or p_new_refresh_token_hash !~ '^[0-9a-f]{64}$'
    or p_new_expires_at <= pg_catalog.now()
    or p_new_expires_at > pg_catalog.now() + interval '30 days' then
    return null;
  end if;

  update private.local_auth_sessions
    set revoked_at = pg_catalog.now()
    where refresh_token_hash = p_old_refresh_token_hash
      and revoked_at is null
      and expires_at > pg_catalog.now()
    returning user_id into v_user_id;

  if v_user_id is null or private.local_auth_user_json(v_user_id) is null then
    return null;
  end if;

  insert into private.local_auth_sessions (session_id, user_id, refresh_token_hash, expires_at)
  values (p_new_session_id, v_user_id, p_new_refresh_token_hash, p_new_expires_at);

  return private.local_auth_user_json(v_user_id);
exception when unique_violation then
  return null;
end;
$$;

create or replace function private.local_auth_get_user(p_user_id uuid, p_session_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private.local_auth_user_json(s.user_id)
  from private.local_auth_sessions as s
  where s.session_id = p_session_id
    and s.user_id = p_user_id
    and s.revoked_at is null
    and s.expires_at > pg_catalog.now();
$$;

create or replace function private.local_auth_revoke_session(p_user_id uuid, p_session_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  update private.local_auth_sessions
    set revoked_at = pg_catalog.now()
    where session_id = p_session_id and user_id = p_user_id and revoked_at is null;
  get diagnostics v_count = row_count;
  return v_count = 1;
end;
$$;

create or replace function private.local_auth_revoke_refresh_token(p_refresh_token_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if p_refresh_token_hash !~ '^[0-9a-f]{64}$' then return false; end if;
  update private.local_auth_sessions
    set revoked_at = pg_catalog.now()
    where refresh_token_hash = p_refresh_token_hash and revoked_at is null;
  get diagnostics v_count = row_count;
  return v_count = 1;
end;
$$;

create or replace function private.local_auth_update_password(p_user_id uuid, p_session_id uuid, p_password text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if pg_catalog.octet_length(pg_catalog.convert_to(p_password, 'UTF8')) < 8
    or pg_catalog.octet_length(pg_catalog.convert_to(p_password, 'UTF8')) > 72
    or not exists (
      select 1 from private.local_auth_sessions as s
      where s.user_id = p_user_id and s.session_id = p_session_id
        and s.revoked_at is null and s.expires_at > pg_catalog.now()
    ) then
    return false;
  end if;

  update auth.users
    set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf', 12)),
        updated_at = pg_catalog.now()
    where id = p_user_id and deleted_at is null;
  get diagnostics v_count = row_count;
  if v_count <> 1 then return false; end if;

  update private.local_auth_sessions
    set revoked_at = pg_catalog.now()
    where user_id = p_user_id and session_id <> p_session_id and revoked_at is null;
  return true;
end;
$$;

create or replace function private.check_local_auth_session()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_claims jsonb;
  v_role text;
  v_user_id uuid;
  v_session_id uuid;
begin
  v_claims := coalesce(nullif(pg_catalog.current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb);
  v_role := v_claims ->> 'role';
  if v_role <> 'authenticated' then return; end if;

  begin
    v_user_id := (v_claims ->> 'sub')::uuid;
    v_session_id := (v_claims ->> 'session_id')::uuid;
  exception when invalid_text_representation then
    raise exception using errcode = '28000', message = 'Invalid local session';
  end;

  if v_user_id is null or v_session_id is null or not exists (
    select 1 from private.local_auth_sessions as s
    where s.user_id = v_user_id
      and s.session_id = v_session_id
      and s.revoked_at is null
      and s.expires_at > pg_catalog.now()
  ) then
    raise exception using errcode = '28000', message = 'Invalid local session';
  end if;
end;
$$;

create or replace function public.nodria_local_auth_signup(p_email text, p_password text, p_full_name text, p_bootstrap_code text default null)
returns jsonb language sql security definer set search_path = ''
as $$ select private.local_auth_signup(p_email, p_password, p_full_name, p_bootstrap_code); $$;

create or replace function public.nodria_local_auth_login(p_email text, p_password text)
returns jsonb language sql security definer set search_path = ''
as $$ select private.local_auth_login(p_email, p_password); $$;

create or replace function public.nodria_local_auth_add_session(p_user_id uuid, p_session_id uuid, p_refresh_token_hash text, p_expires_at timestamptz)
returns boolean language sql security definer set search_path = ''
as $$ select private.local_auth_add_session(p_user_id, p_session_id, p_refresh_token_hash, p_expires_at); $$;

create or replace function public.nodria_local_auth_rotate_session(p_old_refresh_token_hash text, p_new_session_id uuid, p_new_refresh_token_hash text, p_new_expires_at timestamptz)
returns jsonb language sql security definer set search_path = ''
as $$ select private.local_auth_rotate_session(p_old_refresh_token_hash, p_new_session_id, p_new_refresh_token_hash, p_new_expires_at); $$;

create or replace function public.nodria_local_auth_get_user(p_user_id uuid, p_session_id uuid)
returns jsonb language sql security definer set search_path = ''
as $$ select private.local_auth_get_user(p_user_id, p_session_id); $$;

create or replace function public.nodria_local_auth_revoke_session(p_user_id uuid, p_session_id uuid)
returns boolean language sql security definer set search_path = ''
as $$ select private.local_auth_revoke_session(p_user_id, p_session_id); $$;

create or replace function public.nodria_local_auth_revoke_refresh_token(p_refresh_token_hash text)
returns boolean language sql security definer set search_path = ''
as $$ select private.local_auth_revoke_refresh_token(p_refresh_token_hash); $$;

create or replace function public.nodria_local_auth_update_password(p_user_id uuid, p_session_id uuid, p_password text)
returns boolean language sql security definer set search_path = ''
as $$ select private.local_auth_update_password(p_user_id, p_session_id, p_password); $$;

revoke all on function private.local_auth_user_json(uuid) from public, anon, authenticated, service_role;
revoke all on function private.local_auth_signup(text, text, text, text) from public, anon, authenticated, service_role;
revoke all on function private.local_auth_login(text, text) from public, anon, authenticated, service_role;
revoke all on function private.local_auth_add_session(uuid, uuid, text, timestamptz) from public, anon, authenticated, service_role;
revoke all on function private.local_auth_rotate_session(text, uuid, text, timestamptz) from public, anon, authenticated, service_role;
revoke all on function private.local_auth_get_user(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function private.local_auth_revoke_session(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function private.local_auth_revoke_refresh_token(text) from public, anon, authenticated, service_role;
revoke all on function private.local_auth_update_password(uuid, uuid, text) from public, anon, authenticated, service_role;
revoke all on function private.check_local_auth_session() from public;

revoke all on function public.nodria_local_auth_signup(text, text, text, text) from public, anon, authenticated;
revoke all on function public.nodria_local_auth_login(text, text) from public, anon, authenticated;
revoke all on function public.nodria_local_auth_add_session(uuid, uuid, text, timestamptz) from public, anon, authenticated;
revoke all on function public.nodria_local_auth_rotate_session(text, uuid, text, timestamptz) from public, anon, authenticated;
revoke all on function public.nodria_local_auth_get_user(uuid, uuid) from public, anon, authenticated;
revoke all on function public.nodria_local_auth_revoke_session(uuid, uuid) from public, anon, authenticated;
revoke all on function public.nodria_local_auth_revoke_refresh_token(text) from public, anon, authenticated;
revoke all on function public.nodria_local_auth_update_password(uuid, uuid, text) from public, anon, authenticated;

grant execute on function private.check_local_auth_session() to anon, authenticated, service_role;
grant execute on function public.nodria_local_auth_signup(text, text, text, text) to service_role;
grant execute on function public.nodria_local_auth_login(text, text) to service_role;
grant execute on function public.nodria_local_auth_add_session(uuid, uuid, text, timestamptz) to service_role;
grant execute on function public.nodria_local_auth_rotate_session(text, uuid, text, timestamptz) to service_role;
grant execute on function public.nodria_local_auth_get_user(uuid, uuid) to service_role;
grant execute on function public.nodria_local_auth_revoke_session(uuid, uuid) to service_role;
grant execute on function public.nodria_local_auth_revoke_refresh_token(text) to service_role;
grant execute on function public.nodria_local_auth_update_password(uuid, uuid, text) to service_role;
