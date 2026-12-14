begin;

-- Public store reads use the bounded availability RPC. They must not be able
-- to inspect warehouse rows or the physical/reserved inventory ledger.
drop policy if exists nodria_demo_inventory_public_read on public.inventory;
revoke all on table public.inventory from anon;

create or replace function public.get_public_catalog_availability()
returns table (variant_id uuid, available_quantity integer)
language sql
stable
security definer
set search_path = ''
as $$
  select i.variant_id, pg_catalog.sum(i.on_hand - i.reserved)::integer
  from public.inventory i
  join public.warehouses w on w.id = i.warehouse_id and w.is_active and w.code = 'NODRIA-DEMO'
  join public.product_variants v on v.id = i.variant_id and v.is_active
    and v.attributes #>> '{nodria_store,mode}' = 'academic_demo'
  join public.products p on p.id = v.product_id
    and (p.is_published or v.attributes ? 'pc_builder')
  group by i.variant_id
  having pg_catalog.sum(i.on_hand - i.reserved) > 0;
$$;

revoke all on function public.get_public_catalog_availability() from public, anon, authenticated;
grant execute on function public.get_public_catalog_availability() to anon, authenticated;

commit;
