-- Safe to run on a disposable migrated PostgreSQL database.
-- Exercises a multi-node cycle through the same table trigger used by catalog writes.
begin;

do $test$
declare
  v_root uuid := pg_catalog.gen_random_uuid();
  v_child uuid := pg_catalog.gen_random_uuid();
  v_rejected boolean := false;
  v_root_slug text;
  v_child_slug text;
begin
  v_root_slug := 'qa-root-' || pg_catalog.replace(v_root::text, '-', '');
  v_child_slug := 'qa-child-' || pg_catalog.replace(v_child::text, '-', '');

  insert into public.categories (id, slug, name, parent_id)
  values (v_root, v_root_slug, 'QA root', null);
  insert into public.categories (id, slug, name, parent_id)
  values (v_child, v_child_slug, 'QA child', v_root);

  begin
    update public.categories set parent_id = v_child where id = v_root;
  exception when check_violation then
    if sqlerrm <> 'category_hierarchy_cycle' then
      raise;
    end if;
    v_rejected := true;
  end;

  if not v_rejected then
    raise exception 'Category hierarchy accepted a multi-node cycle';
  end if;
  if (select parent_id from public.categories where id = v_root) is not null
     or (select parent_id from public.categories where id = v_child) is distinct from v_root then
    raise exception 'Rejected category update changed the existing hierarchy';
  end if;

  delete from public.categories where id = v_child;
  delete from public.categories where id = v_root;
end;
$test$;

rollback;
