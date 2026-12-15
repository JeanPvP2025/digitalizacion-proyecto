-- Keep category parent links acyclic even when multiple editors update different
-- rows concurrently. The fixed transaction lock serializes hierarchy changes.

do $migration$
declare
  v_has_cycle boolean;
begin
  with recursive category_paths(start_id, current_id, parent_id, path, cycle_found) as (
    select category.id, category.id, category.parent_id, array[category.id], false
    from public.categories as category
    union all
    select paths.start_id, parent.id, parent.parent_id, paths.path || parent.id,
           parent.id = any(paths.path)
    from category_paths as paths
    join public.categories as parent on parent.id = paths.parent_id
    where not paths.cycle_found
  )
  select exists (select 1 from category_paths where cycle_found)
    into v_has_cycle;

  if v_has_cycle then
    raise exception using
      errcode = '23514',
      message = 'Existing category hierarchy contains a cycle; repair parent links before applying this migration';
  end if;
end;
$migration$;

create or replace function private.prevent_category_parent_cycle()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_creates_cycle boolean;
begin
  if tg_op = 'UPDATE' then
    if new.parent_id is not distinct from old.parent_id then
      return new;
    end if;
  end if;

  if new.parent_id is null then
    return new;
  end if;

  -- The category graph is one shared tree, so serialize changes to its edges.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('nodria:categories:parent-hierarchy', 0)
  );

  with recursive ancestors(id, parent_id, path) as (
    select category.id, category.parent_id, array[category.id]
    from public.categories as category
    where category.id = new.parent_id
    union all
    select parent.id, parent.parent_id, ancestors.path || parent.id
    from public.categories as parent
    join ancestors on parent.id = ancestors.parent_id
    where not (parent.id = any(ancestors.path))
  )
  select exists (select 1 from ancestors where id = new.id)
    into v_creates_cycle;

  if v_creates_cycle then
    raise exception using
      errcode = '23514',
      constraint = 'categories_parent_acyclic',
      message = 'category_hierarchy_cycle';
  end if;

  return new;
end;
$function$;

revoke all on function private.prevent_category_parent_cycle() from public, anon, authenticated, service_role;

drop trigger if exists categories_parent_acyclic on public.categories;
create trigger categories_parent_acyclic
  before insert or update of parent_id on public.categories
  for each row execute function private.prevent_category_parent_cycle();
