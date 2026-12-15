begin;

create table if not exists public.account_files (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  file_name text not null check (octet_length(file_name) between 1 and 180),
  content_type text not null check (content_type in (
    'image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/plain', 'text/csv'
  )),
  byte_size integer not null check (byte_size between 1 and 5242880),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  storage_backend text not null check (storage_backend in ('postgres', 'supabase')),
  storage_key text,
  content bytea,
  created_at timestamptz not null default now(),
  constraint account_files_storage_locator_check check (
    (storage_backend = 'postgres' and content is not null and storage_key is null and byte_size = octet_length(content))
    or
    (storage_backend = 'supabase' and content is null and storage_key = owner_id::text || '/' || id::text)
  )
);

create index if not exists account_files_owner_created_idx
  on public.account_files (owner_id, created_at desc, id desc);

alter table public.account_files enable row level security;
drop policy if exists account_files_read_own on public.account_files;
create policy account_files_read_own on public.account_files for select to authenticated
  using (owner_id = (select auth.uid()));
revoke all on public.account_files from public, anon, authenticated, service_role;

create or replace function public.list_my_account_files()
returns table (id uuid, file_name text, content_type text, byte_size integer, sha256 text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select f.id, f.file_name, f.content_type, f.byte_size, f.sha256, f.created_at
  from public.account_files f
  where f.owner_id = (select auth.uid())
  order by f.created_at desc, f.id desc;
$$;

create or replace function public.store_my_local_account_file(
  p_id uuid,
  p_file_name text,
  p_content_type text,
  p_content_base64 text,
  p_sha256 text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid := (select auth.uid());
  v_content bytea;
  v_existing public.account_files%rowtype;
  v_count bigint;
  v_total bigint;
begin
  if v_owner is null then raise exception using errcode = '28000', message = 'Authentication required'; end if;
  if p_id is null or p_file_name is null or octet_length(p_file_name) not between 1 and 180
     or p_file_name ~ '[[:cntrl:]]' or pg_catalog.strpos(p_file_name, '/') > 0
     or pg_catalog.strpos(p_file_name, pg_catalog.chr(92)) > 0
     or p_content_type not in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/plain', 'text/csv')
     or p_content_base64 is null or length(p_content_base64) > 6990508
     or length(p_content_base64) = 0 or length(p_content_base64) % 4 <> 0
     or p_content_base64 !~ '^[A-Za-z0-9+/]*={0,2}$'
     or p_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '22023', message = 'Invalid account file';
  end if;

  begin
    v_content := pg_catalog.decode(p_content_base64, 'base64');
  exception when others then
    raise exception using errcode = '22023', message = 'Invalid account file content';
  end;
  if octet_length(v_content) not between 1 and 5242880
     or encode(extensions.digest(v_content, 'sha256'), 'hex') <> p_sha256 then
    raise exception using errcode = '22023', message = 'Invalid account file content';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_owner::text, 846217));
  select * into v_existing from public.account_files f where f.id = p_id for update;
  if found then
    if v_existing.owner_id = v_owner and v_existing.storage_backend = 'postgres'
       and v_existing.file_name = p_file_name and v_existing.content_type = p_content_type
       and v_existing.sha256 = p_sha256 and v_existing.byte_size = octet_length(v_content) then
      return pg_catalog.jsonb_build_object('id', v_existing.id, 'file_name', v_existing.file_name,
        'content_type', v_existing.content_type, 'byte_size', v_existing.byte_size,
        'sha256', v_existing.sha256, 'created_at', v_existing.created_at);
    end if;
    raise exception using errcode = '23505', message = 'Account file identifier already exists';
  end if;

  select count(*), coalesce(sum(f.byte_size), 0) into v_count, v_total
  from public.account_files f where f.owner_id = v_owner;
  if v_count >= 100 or v_total + octet_length(v_content) > 104857600 then
    raise exception using errcode = '22023', message = 'Account file quota exceeded';
  end if;

  insert into public.account_files (id, owner_id, file_name, content_type, byte_size, sha256, storage_backend, content)
  values (p_id, v_owner, p_file_name, p_content_type, octet_length(v_content), p_sha256, 'postgres', v_content)
  returning * into v_existing;
  return pg_catalog.jsonb_build_object('id', v_existing.id, 'file_name', v_existing.file_name,
    'content_type', v_existing.content_type, 'byte_size', v_existing.byte_size,
    'sha256', v_existing.sha256, 'created_at', v_existing.created_at);
end;
$$;

create or replace function public.register_my_remote_account_file(
  p_id uuid,
  p_file_name text,
  p_content_type text,
  p_byte_size integer,
  p_sha256 text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid := (select auth.uid());
  v_existing public.account_files%rowtype;
  v_key text;
  v_count bigint;
  v_total bigint;
begin
  if v_owner is null then raise exception using errcode = '28000', message = 'Authentication required'; end if;
  if p_id is null or p_file_name is null or octet_length(p_file_name) not between 1 and 180
     or p_file_name ~ '[[:cntrl:]]' or pg_catalog.strpos(p_file_name, '/') > 0
     or pg_catalog.strpos(p_file_name, pg_catalog.chr(92)) > 0
     or p_content_type not in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/plain', 'text/csv')
     or p_byte_size not between 1 and 5242880 or p_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '22023', message = 'Invalid account file';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_owner::text, 846217));
  select * into v_existing from public.account_files f where f.id = p_id for update;
  if found then
    if v_existing.owner_id = v_owner and v_existing.storage_backend = 'supabase'
       and v_existing.file_name = p_file_name and v_existing.content_type = p_content_type
       and v_existing.sha256 = p_sha256 and v_existing.byte_size = p_byte_size then
      return pg_catalog.jsonb_build_object('id', v_existing.id, 'file_name', v_existing.file_name,
        'content_type', v_existing.content_type, 'byte_size', v_existing.byte_size,
        'sha256', v_existing.sha256, 'created_at', v_existing.created_at);
    end if;
    raise exception using errcode = '23505', message = 'Account file identifier already exists';
  end if;

  select count(*), coalesce(sum(f.byte_size), 0) into v_count, v_total
  from public.account_files f where f.owner_id = v_owner;
  if v_count >= 100 or v_total + p_byte_size > 104857600 then
    raise exception using errcode = '22023', message = 'Account file quota exceeded';
  end if;

  v_key := v_owner::text || '/' || p_id::text;
  insert into public.account_files (id, owner_id, file_name, content_type, byte_size, sha256, storage_backend, storage_key)
  values (p_id, v_owner, p_file_name, p_content_type, p_byte_size, p_sha256, 'supabase', v_key)
  returning * into v_existing;
  return pg_catalog.jsonb_build_object('id', v_existing.id, 'file_name', v_existing.file_name,
    'content_type', v_existing.content_type, 'byte_size', v_existing.byte_size,
    'sha256', v_existing.sha256, 'created_at', v_existing.created_at);
end;
$$;

create or replace function public.get_my_local_account_file(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object('id', f.id, 'file_name', f.file_name,
    'content_type', f.content_type, 'byte_size', f.byte_size, 'sha256', f.sha256,
    'created_at', f.created_at, 'content_base64', pg_catalog.encode(f.content, 'base64'))
  from public.account_files f
  where f.id = p_id and f.owner_id = (select auth.uid()) and f.storage_backend = 'postgres';
$$;

create or replace function public.get_my_remote_account_file(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object('id', f.id, 'file_name', f.file_name,
    'content_type', f.content_type, 'byte_size', f.byte_size, 'sha256', f.sha256,
    'created_at', f.created_at, 'storage_key', f.storage_key)
  from public.account_files f
  where f.id = p_id and f.owner_id = (select auth.uid()) and f.storage_backend = 'supabase';
$$;

create or replace function public.delete_my_local_account_file(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid := (select auth.uid());
begin
  if v_owner is null then raise exception using errcode = '28000', message = 'Authentication required'; end if;
  delete from public.account_files f where f.id = p_id and f.owner_id = v_owner and f.storage_backend = 'postgres';
  return found;
end;
$$;

create or replace function public.delete_my_remote_account_file(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid := (select auth.uid());
begin
  if v_owner is null then raise exception using errcode = '28000', message = 'Authentication required'; end if;
  delete from public.account_files f where f.id = p_id and f.owner_id = v_owner and f.storage_backend = 'supabase';
  return found;
end;
$$;

revoke all on function public.list_my_account_files() from public, anon;
revoke all on function public.store_my_local_account_file(uuid, text, text, text, text) from public, anon;
revoke all on function public.register_my_remote_account_file(uuid, text, text, integer, text) from public, anon;
revoke all on function public.get_my_local_account_file(uuid) from public, anon;
revoke all on function public.get_my_remote_account_file(uuid) from public, anon;
revoke all on function public.delete_my_local_account_file(uuid) from public, anon;
revoke all on function public.delete_my_remote_account_file(uuid) from public, anon;
grant execute on function public.list_my_account_files() to authenticated;
grant execute on function public.store_my_local_account_file(uuid, text, text, text, text) to authenticated;
grant execute on function public.register_my_remote_account_file(uuid, text, text, integer, text) to authenticated;
grant execute on function public.get_my_local_account_file(uuid) to authenticated;
grant execute on function public.get_my_remote_account_file(uuid) to authenticated;
grant execute on function public.delete_my_local_account_file(uuid) to authenticated;
grant execute on function public.delete_my_remote_account_file(uuid) to authenticated;

-- Supabase Storage is private and is accessed only through the server route
-- with its server-only service credential. Portable modes skip this block and
-- store the bytes in account_files.content so PostgreSQL backups include them.
do $$
begin
  if pg_catalog.to_regclass('storage.buckets') is not null then
    execute $bucket$
      insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
      values ('nodria-private-files', 'nodria-private-files', false, 5242880,
        array['image/jpeg','image/png','image/webp','application/pdf','text/plain','text/csv']::text[])
      on conflict (id) do update set name = excluded.name, public = false,
        file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types
    $bucket$;
  end if;
end;
$$;

commit;
