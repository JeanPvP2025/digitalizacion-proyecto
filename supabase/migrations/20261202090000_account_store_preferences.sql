-- Account-scoped storefront preferences. The database is the source of truth
-- for signed-in users; browser storage is only the guest state and migration input.

begin;

create table public.user_store_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  favorite_product_ids text[] not null default array[]::text[],
  compared_product_ids text[] not null default array[]::text[],
  recent_searches text[] not null default array[]::text[],
  saved_pc_builds jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  constraint user_store_preferences_favorites_limit check (cardinality(favorite_product_ids) <= 500),
  constraint user_store_preferences_compare_limit check (cardinality(compared_product_ids) <= 4),
  constraint user_store_preferences_searches_limit check (cardinality(recent_searches) <= 5),
  constraint user_store_preferences_builds_shape check (
    jsonb_typeof(saved_pc_builds) = 'array' and jsonb_array_length(saved_pc_builds) <= 10
  )
);

alter table public.user_store_preferences enable row level security;
revoke all on table public.user_store_preferences from public, anon, authenticated, service_role;

create or replace function private.upsert_saved_pc_build(p_builds jsonb, p_build jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_id text;
  v_name text;
  v_saved_at text;
  v_selection jsonb;
  v_build jsonb;
  v_without_existing jsonb;
  v_combined jsonb;
begin
  if jsonb_typeof(p_builds) <> 'array'
     or jsonb_typeof(p_build) <> 'object'
     or (select count(*) from pg_catalog.jsonb_object_keys(p_build)) <> 4
     or exists (
       select 1 from jsonb_object_keys(p_build) as build_key(key)
       where build_key.key not in ('id', 'name', 'savedAt', 'selection')
     ) then
    raise exception using errcode = '22023', message = 'Invalid saved PC build';
  end if;

  v_id := p_build->>'id';
  v_name := btrim(p_build->>'name');
  v_saved_at := p_build->>'savedAt';
  v_selection := p_build->'selection';
  if v_id is null or v_id !~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$'
     or v_name is null or length(v_name) not between 1 and 60
     or v_saved_at is null or length(v_saved_at) not between 10 and 40
     or jsonb_typeof(v_selection) <> 'object'
     or (select count(*) from pg_catalog.jsonb_object_keys(v_selection)) <> 8
     or not (v_selection ?& array['cpu', 'motherboard', 'memory', 'case', 'gpu', 'psu', 'storage', 'cooler'])
     or exists (
       select 1 from jsonb_each(v_selection) as selection_item(category, value)
       where selection_item.category not in ('cpu', 'motherboard', 'memory', 'case', 'gpu', 'psu', 'storage', 'cooler')
          or (jsonb_typeof(selection_item.value) <> 'null'
              and (jsonb_typeof(selection_item.value) <> 'string'
                   or length(selection_item.value #>> '{}') not between 1 and 160))
     ) then
    raise exception using errcode = '22023', message = 'Invalid saved PC build';
  end if;

  v_build := jsonb_build_object(
    'id', v_id,
    'name', v_name,
    'savedAt', v_saved_at,
    'selection', v_selection
  );
  select coalesce(jsonb_agg(existing.value order by existing.ordinality), '[]'::jsonb)
  into v_without_existing
  from jsonb_array_elements(p_builds) with ordinality as existing(value, ordinality)
  where existing.value->>'id' <> v_id;

  v_combined := jsonb_build_array(v_build) || v_without_existing;
  return (
    select coalesce(jsonb_agg(kept.value order by kept.ordinality), '[]'::jsonb)
    from jsonb_array_elements(v_combined) with ordinality as kept(value, ordinality)
    where kept.ordinality <= 10
  );
end;
$$;
revoke all on function private.upsert_saved_pc_build(jsonb, jsonb) from public, anon, authenticated, service_role;

create or replace function public.get_my_store_preferences()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_preferences public.user_store_preferences%rowtype;
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Authentication is required';
  end if;

  select * into v_preferences
  from public.user_store_preferences p
  where p.user_id = v_user_id;

  if not found then
    return jsonb_build_object(
      'favorites', '[]'::jsonb,
      'compareProductIds', '[]'::jsonb,
      'recentSearches', '[]'::jsonb,
      'savedBuilds', '[]'::jsonb
    );
  end if;

  return jsonb_build_object(
    'favorites', to_jsonb(v_preferences.favorite_product_ids),
    'compareProductIds', to_jsonb(v_preferences.compared_product_ids),
    'recentSearches', to_jsonb(v_preferences.recent_searches),
    'savedBuilds', v_preferences.saved_pc_builds
  );
end;
$$;
revoke all on function public.get_my_store_preferences() from public, anon;
grant execute on function public.get_my_store_preferences() to authenticated;

create or replace function public.mutate_my_store_preferences(p_operation text, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_preferences public.user_store_preferences%rowtype;
  v_id text;
  v_term text;
  v_entry jsonb;
  v_builds jsonb;
  v_local_builds jsonb := '[]'::jsonb;
  v_merged_builds jsonb;
  v_build_id text;
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Authentication is required';
  end if;
  if p_operation is null or p_payload is null or p_operation not in (
       'favorite.add', 'favorite.remove', 'compare.add', 'compare.remove', 'compare.clear',
       'search.add', 'search.clear', 'build.upsert', 'build.remove', 'merge'
     )
     or jsonb_typeof(p_payload) <> 'object' then
    raise exception using errcode = '22023', message = 'Invalid store preference operation';
  end if;

  insert into public.user_store_preferences (user_id)
  values (v_user_id)
  on conflict (user_id) do nothing;

  select * into v_preferences
  from public.user_store_preferences p
  where p.user_id = v_user_id
  for update;

  if p_operation in ('favorite.add', 'favorite.remove', 'compare.add', 'compare.remove') then
    if (select count(*) from pg_catalog.jsonb_object_keys(p_payload)) <> 1
       or not (p_payload ? 'productId')
       or jsonb_typeof(p_payload->'productId') <> 'string' then
      raise exception using errcode = '22023', message = 'Invalid product preference';
    end if;
    v_id := p_payload->>'productId';
    if length(v_id) not between 1 and 160 then
      raise exception using errcode = '22023', message = 'Invalid product preference';
    end if;

    if p_operation = 'favorite.add' then
      if not exists (select 1 from public.products p where p.id::text = v_id and p.is_published) then
        raise exception using errcode = 'P0002', message = 'Product is not available';
      end if;
      if not (v_id = any(v_preferences.favorite_product_ids)) then
        if cardinality(v_preferences.favorite_product_ids) >= 500 then
          raise exception using errcode = '22023', message = 'Favorite list is full';
        end if;
        v_preferences.favorite_product_ids := array_append(v_preferences.favorite_product_ids, v_id);
      end if;
    elsif p_operation = 'favorite.remove' then
      v_preferences.favorite_product_ids := array_remove(v_preferences.favorite_product_ids, v_id);
    elsif p_operation = 'compare.add' then
      if not exists (select 1 from public.products p where p.id::text = v_id and p.is_published) then
        raise exception using errcode = 'P0002', message = 'Product is not available';
      end if;
      if not (v_id = any(v_preferences.compared_product_ids)) then
        if cardinality(v_preferences.compared_product_ids) >= 4 then
          raise exception using errcode = '22023', message = 'Comparison list is full';
        end if;
        v_preferences.compared_product_ids := array_append(v_preferences.compared_product_ids, v_id);
      end if;
    else
      v_preferences.compared_product_ids := array_remove(v_preferences.compared_product_ids, v_id);
    end if;

  elsif p_operation = 'compare.clear' or p_operation = 'search.clear' then
    if (select count(*) from pg_catalog.jsonb_object_keys(p_payload)) <> 0 then
      raise exception using errcode = '22023', message = 'Invalid clear operation';
    end if;
    if p_operation = 'compare.clear' then
      v_preferences.compared_product_ids := array[]::text[];
    else
      v_preferences.recent_searches := array[]::text[];
    end if;

  elsif p_operation = 'search.add' then
    if (select count(*) from pg_catalog.jsonb_object_keys(p_payload)) <> 1
       or not (p_payload ? 'term')
       or jsonb_typeof(p_payload->'term') <> 'string' then
      raise exception using errcode = '22023', message = 'Invalid search term';
    end if;
    v_term := btrim(p_payload->>'term');
    if length(v_term) not between 1 and 80 or v_term ~ '[[:cntrl:]]' then
      raise exception using errcode = '22023', message = 'Invalid search term';
    end if;
    v_preferences.recent_searches := array_prepend(
      v_term,
      array(
        select previous.term
        from unnest(v_preferences.recent_searches) with ordinality as previous(term, ordinality)
        where lower(previous.term) <> lower(v_term)
        order by previous.ordinality
        limit 4
      )
    );

  elsif p_operation = 'build.upsert' then
    if (select count(*) from pg_catalog.jsonb_object_keys(p_payload)) <> 1 or not (p_payload ? 'build') then
      raise exception using errcode = '22023', message = 'Invalid saved PC build';
    end if;
    v_preferences.saved_pc_builds := private.upsert_saved_pc_build(v_preferences.saved_pc_builds, p_payload->'build');

  elsif p_operation = 'build.remove' then
    if (select count(*) from pg_catalog.jsonb_object_keys(p_payload)) <> 1
       or not (p_payload ? 'id')
       or jsonb_typeof(p_payload->'id') <> 'string' then
      raise exception using errcode = '22023', message = 'Invalid saved PC build identifier';
    end if;
    v_build_id := p_payload->>'id';
    if v_build_id !~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$' then
      raise exception using errcode = '22023', message = 'Invalid saved PC build identifier';
    end if;
    select coalesce(jsonb_agg(saved.value order by saved.ordinality), '[]'::jsonb)
    into v_preferences.saved_pc_builds
    from jsonb_array_elements(v_preferences.saved_pc_builds) with ordinality as saved(value, ordinality)
    where saved.value->>'id' <> v_build_id;

  elsif p_operation = 'merge' then
    if (select count(*) from pg_catalog.jsonb_object_keys(p_payload)) <> 4
       or not (p_payload ?& array['favorites', 'compareProductIds', 'recentSearches', 'savedBuilds'])
       or exists (
         select 1 from jsonb_object_keys(p_payload) as payload_key(key)
         where payload_key.key not in ('favorites', 'compareProductIds', 'recentSearches', 'savedBuilds')
       )
       or jsonb_typeof(p_payload->'favorites') <> 'array'
       or jsonb_typeof(p_payload->'compareProductIds') <> 'array'
       or jsonb_typeof(p_payload->'recentSearches') <> 'array'
       or jsonb_typeof(p_payload->'savedBuilds') <> 'array'
       or jsonb_array_length(p_payload->'favorites') > 500
       or jsonb_array_length(p_payload->'compareProductIds') > 4
       or jsonb_array_length(p_payload->'recentSearches') > 5
       or jsonb_array_length(p_payload->'savedBuilds') > 10 then
      raise exception using errcode = '22023', message = 'Invalid local preference import';
    end if;

    for v_entry in select value from jsonb_array_elements(p_payload->'favorites') as item(value)
    loop
      if jsonb_typeof(v_entry) <> 'string' then
        raise exception using errcode = '22023', message = 'Invalid imported favorite';
      end if;
      v_id := v_entry #>> '{}';
      if length(v_id) not between 1 and 160 then
        raise exception using errcode = '22023', message = 'Invalid imported favorite';
      end if;
      if cardinality(v_preferences.favorite_product_ids) < 500
         and not (v_id = any(v_preferences.favorite_product_ids))
         and exists (select 1 from public.products p where p.id::text = v_id and p.is_published) then
        v_preferences.favorite_product_ids := array_append(v_preferences.favorite_product_ids, v_id);
      end if;
    end loop;

    for v_entry in select value from jsonb_array_elements(p_payload->'compareProductIds') as item(value)
    loop
      if jsonb_typeof(v_entry) <> 'string' then
        raise exception using errcode = '22023', message = 'Invalid imported comparison';
      end if;
      v_id := v_entry #>> '{}';
      if length(v_id) not between 1 and 160 then
        raise exception using errcode = '22023', message = 'Invalid imported comparison';
      end if;
      if cardinality(v_preferences.compared_product_ids) < 4
         and not (v_id = any(v_preferences.compared_product_ids))
         and exists (select 1 from public.products p where p.id::text = v_id and p.is_published) then
        v_preferences.compared_product_ids := array_append(v_preferences.compared_product_ids, v_id);
      end if;
    end loop;

    for v_entry in select value from jsonb_array_elements(p_payload->'recentSearches') as item(value)
    loop
      if jsonb_typeof(v_entry) <> 'string' then
        raise exception using errcode = '22023', message = 'Invalid imported search';
      end if;
      v_term := btrim(v_entry #>> '{}');
      if length(v_term) not between 1 and 80 or v_term ~ '[[:cntrl:]]' then
        raise exception using errcode = '22023', message = 'Invalid imported search';
      end if;
      if cardinality(v_preferences.recent_searches) < 5
         and not exists (
           select 1 from unnest(v_preferences.recent_searches) as previous(term)
           where lower(previous.term) = lower(v_term)
         ) then
        v_preferences.recent_searches := array_append(v_preferences.recent_searches, v_term);
      end if;
    end loop;

    for v_entry in
      select item.value
      from jsonb_array_elements(p_payload->'savedBuilds') with ordinality as item(value, ordinality)
      order by item.ordinality desc
    loop
      v_local_builds := private.upsert_saved_pc_build(v_local_builds, v_entry);
    end loop;
    v_merged_builds := v_preferences.saved_pc_builds;
    for v_entry in select value from jsonb_array_elements(v_local_builds) as item(value)
    loop
      if jsonb_array_length(v_merged_builds) >= 10 then exit; end if;
      if not exists (
        select 1 from jsonb_array_elements(v_merged_builds) as existing(value)
        where existing.value->>'id' = v_entry->>'id'
      ) then
        v_merged_builds := v_merged_builds || jsonb_build_array(v_entry);
      end if;
    end loop;
    v_preferences.saved_pc_builds := v_merged_builds;
  end if;

  update public.user_store_preferences p
  set favorite_product_ids = v_preferences.favorite_product_ids,
      compared_product_ids = v_preferences.compared_product_ids,
      recent_searches = v_preferences.recent_searches,
      saved_pc_builds = v_preferences.saved_pc_builds,
      updated_at = now()
  where p.user_id = v_user_id
  returning * into v_preferences;

  return jsonb_build_object(
    'favorites', to_jsonb(v_preferences.favorite_product_ids),
    'compareProductIds', to_jsonb(v_preferences.compared_product_ids),
    'recentSearches', to_jsonb(v_preferences.recent_searches),
    'savedBuilds', v_preferences.saved_pc_builds
  );
end;
$$;
revoke all on function public.mutate_my_store_preferences(text, jsonb) from public, anon;
grant execute on function public.mutate_my_store_preferences(text, jsonb) to authenticated;

commit;
