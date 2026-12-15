-- Demo-only NODRIA catalogue and prospect records. No Auth users or credentials are seeded.

insert into public.categories (slug, name, description, sort_order, is_active)
values
  ('ordenadores', 'Ordenadores', 'Portátiles, sobremesa y workstations', 10, true),
  ('componentes', 'Componentes', 'Piezas para crear tu propio equipo', 20, true),
  ('monitores', 'Monitores', 'Color, resolución y fluidez', 30, true),
  ('redes', 'Redes', 'Conectividad sin límites', 40, true),
  ('telefonia', 'Telefonía', 'Móvil, tablet y accesorios', 50, true),
  ('almacenamiento', 'Almacenamiento', 'Tus datos, siempre a mano', 60, true)
on conflict (slug) do update set
  name = excluded.name,
  description = excluded.description,
  sort_order = excluded.sort_order,
  is_active = excluded.is_active;

insert into public.products (
  id, slug, sku, name, brand, summary, description, image_url, image_alt, badge,
  rating_average, rating_count, is_featured, is_published, published_at
)
values
  (
    'pr_fluxbook14', 'fluxbook-14-pro', 'NOD-FB14-PRO', 'FluxBook 14 Pro', 'NODRIA',
    'Rendimiento de estación de trabajo en un chasis ligero, construido para crear sin límites.',
    'Portátil profesional NODRIA con pantalla OLED de alta resolución y almacenamiento rápido.',
    'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=1200&q=85',
    'Portátil fino de aluminio abierto sobre una mesa de trabajo', '-200 €', 4.8, 126, true, true, now()
  ),
  (
    'pr_foundry_s', 'foundry-s-studio', 'NOD-FS-02', 'Foundry S Studio', 'NODRIA',
    'Una workstation silenciosa y equilibrada para proyectos exigentes y largas jornadas.',
    'Equipo de sobremesa ensamblado para creación profesional y cargas de trabajo exigentes.',
    'https://images.unsplash.com/photo-1587202372775-e229f172b9d7?auto=format&fit=crop&w=1200&q=85',
    'Torre de ordenador de sobremesa en un escritorio de trabajo', 'Montaje gratuito', 4.9, 84, true, true, now()
  ),
  (
    'pr_loom27', 'loom-27-4k', 'NOD-LM27-4K', 'Loom 27 4K', 'NODRIA',
    'Color preciso, negros profundos y espacio de sobra para dar forma a cada detalle.',
    'Monitor profesional 4K con panel IPS Black y frecuencia de actualización de 144 Hz.',
    'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=1200&q=85',
    'Monitor de escritorio de alta resolución visto de frente', '-10 %', 4.7, 52, true, true, now()
  ),
  (
    'pr_linkmesh', 'linkmesh-x7-pro', 'NOD-LMX7-PRO', 'LinkMesh X7 Pro', 'NODRIA',
    'Wi-Fi 7 de nueva generación con una cobertura estable para hogares conectados.',
    'Sistema de red Wi-Fi 7 con conectividad multigigabit para hogares y espacios de trabajo.',
    'https://images.unsplash.com/photo-1606904825846-647eb07f5be2?auto=format&fit=crop&w=1200&q=85',
    'Router inalámbrico de diseño compacto en un entorno doméstico', null, 4.6, 41, false, true, now()
  ),
  (
    'pr_slateair', 'slate-air-11', 'NOD-SA11-256', 'Slate Air 11', 'NODRIA',
    'Una pantalla amplia y ligera para trabajar, estudiar y desconectar en cualquier lugar.',
    'Tablet ligera con 256 GB de almacenamiento y pantalla de 11 pulgadas.',
    'https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?auto=format&fit=crop&w=1200&q=85',
    'Tablet ligera de color claro junto a accesorios de trabajo', null, 4.5, 63, false, true, now()
  ),
  (
    'pr_arcssd', 'arc-ssd-2tb', 'NOD-ARC-2T', 'Arc SSD 2 TB', 'NODRIA',
    'Carga tus proyectos en segundos con almacenamiento NVMe rápido y fiable.',
    'Unidad NVMe PCIe 4.0 de 2 TB, con hasta 7.100 MB/s de lectura secuencial.',
    'https://images.unsplash.com/photo-1597872200969-2b65d56bd16b?auto=format&fit=crop&w=1200&q=85',
    'Unidad de almacenamiento SSD compacta sobre fondo neutro', null, 4.8, 98, false, true, now()
  ),
  (
    'pr_nodria_cpu_a5', 'n-core-a5-7600', 'NOD-CPU-A5-7600', 'N-Core A5 7600', 'NODRIA',
    'Procesador de seis núcleos para una estación equilibrada de trabajo y juego.',
    'Procesador ficticio de demostración con socket AM5 y soporte DDR5.',
    'https://images.unsplash.com/photo-1555617981-dac3880eac6e?auto=format&fit=crop&w=1200&q=85',
    'Procesador de escritorio sobre una placa base', null, 0, 0, false, true, now()
  ),
  (
    'pr_nodria_board_a5', 'n-board-a5-atx', 'NOD-MB-A5-ATX', 'N-Board A5 ATX', 'NODRIA',
    'Placa base ATX con socket AM5 y cuatro ranuras DDR5.',
    'Placa base ficticia de demostración compatible con procesadores AM5 y memoria DDR5.',
    'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1200&q=85',
    'Circuitos electrónicos en una placa', null, 0, 0, false, true, now()
  ),
  (
    'pr_nodria_memory_d5', 'n-memory-d5-32', 'NOD-RAM-D5-32', 'N-Memory DDR5 32 GB', 'NODRIA',
    'Kit ficticio de memoria DDR5 de 32 GB en dos módulos.',
    'Memoria de demostración DDR5 de 6000 MT/s en kit de dos módulos.',
    'https://images.unsplash.com/photo-1562976540-1502c2145186?auto=format&fit=crop&w=1200&q=85',
    'Módulos de memoria para ordenador', null, 0, 0, false, true, now()
  ),
  (
    'pr_nodria_case_atx', 'n-case-atx-air', 'NOD-CASE-ATX', 'N-Case Air ATX', 'NODRIA',
    'Caja de torre ficticia con espacio para placas ATX y gráficas de hasta 340 mm.',
    'Caja de demostración compatible con formatos ATX y microATX.',
    'https://images.unsplash.com/photo-1587202372634-32705e3bf49c?auto=format&fit=crop&w=1200&q=85',
    'Torre de ordenador de demostración', null, 0, 0, false, true, now()
  ),
  (
    'pr_nodria_psu_650', 'n-power-650g', 'NOD-PSU-650G', 'N-Power 650 Gold', 'NODRIA',
    'Fuente ficticia de 650 W con certificación de eficiencia Gold.',
    'Fuente de alimentación de demostración, 650 W y 80+ Gold.',
    'https://images.unsplash.com/photo-1591488320449-011701bb6704?auto=format&fit=crop&w=1200&q=85',
    'Componentes internos de ordenador', null, 0, 0, false, true, now()
  ),
  (
    'pr_nodria_nvme_1tb', 'n-arc-nvme-1tb', 'NOD-SSD-NVME-1T', 'N-Arc NVMe 1 TB', 'NODRIA',
    'Unidad ficticia NVMe PCIe 4.0 de 1 TB.',
    'Almacenamiento de demostración NVMe PCIe 4.0 con capacidad de 1 TB.',
    'https://images.unsplash.com/photo-1597872200969-2b65d56bd16b?auto=format&fit=crop&w=1200&q=85',
    'Unidad de almacenamiento SSD compacta sobre fondo neutro', null, 0, 0, false, true, now()
  )
on conflict (id) do update set
  slug = excluded.slug,
  sku = excluded.sku,
  name = excluded.name,
  brand = excluded.brand,
  summary = excluded.summary,
  description = excluded.description,
  image_url = excluded.image_url,
  image_alt = excluded.image_alt,
  badge = excluded.badge,
  rating_average = excluded.rating_average,
  rating_count = excluded.rating_count,
  is_featured = excluded.is_featured,
  is_published = excluded.is_published,
  published_at = excluded.published_at;

insert into public.product_categories (product_id, category_id)
select mapping.product_id, categories.id
from (values
  ('pr_fluxbook14', 'ordenadores'),
  ('pr_foundry_s', 'ordenadores'),
  ('pr_loom27', 'monitores'),
  ('pr_linkmesh', 'redes'),
  ('pr_slateair', 'telefonia'),
  ('pr_arcssd', 'almacenamiento'),
  ('pr_nodria_cpu_a5', 'componentes'),
  ('pr_nodria_board_a5', 'componentes'),
  ('pr_nodria_memory_d5', 'componentes'),
  ('pr_nodria_case_atx', 'componentes'),
  ('pr_nodria_psu_650', 'componentes'),
  ('pr_nodria_nvme_1tb', 'almacenamiento')
) as mapping(product_id, category_slug)
join public.categories on categories.slug = mapping.category_slug
on conflict (product_id, category_id) do nothing;

insert into public.product_variants (
  product_id, sku, title, attributes, current_price, compare_at_price, currency, tax_rate, is_active
)
values
  ('pr_fluxbook14', 'NOD-FB14-PRO', '32 GB · 1 TB', '{"memory":"32 GB LPDDR5X","storage":"1 TB NVMe Gen 4"}', 1499.00, 1699.00, 'EUR', 0.21, true),
  ('pr_foundry_s', 'NOD-FS-02', '64 GB · 2 TB', '{"memory":"64 GB DDR5 6000","storage":"2 TB NVMe Gen 4"}', 2499.00, null, 'EUR', 0.21, true),
  ('pr_loom27', 'NOD-LM27-4K', 'IPS Black · 144 Hz', '{"panel":"IPS Black","resolution":"3840 × 2160","refresh_rate":"144 Hz"}', 629.00, 699.00, 'EUR', 0.21, true),
  ('pr_linkmesh', 'NOD-LMX7-PRO', 'Wi-Fi 7', '{"standard":"Wi-Fi 7 · 802.11be","coverage":"230 m²"}', 289.00, null, 'EUR', 0.21, true),
  ('pr_slateair', 'NOD-SA11-256', '256 GB', '{"memory":"8 GB","storage":"256 GB","display":"11 pulgadas"}', 549.00, null, 'EUR', 0.21, true),
  ('pr_arcssd', 'NOD-ARC-2T', '2 TB', '{"capacity":"2 TB","interface":"NVMe PCIe 4.0 ×4"}', 179.00, null, 'EUR', 0.21, true),
  ('pr_nodria_cpu_a5', 'NOD-CPU-A5-7600', '6 núcleos', '{"pc_builder":{"category":"cpu","socket":"AM5","memory_generations":["DDR5"],"estimated_power_w":105,"integrated_graphics":true}}', 229.00, null, 'EUR', 0.21, true),
  ('pr_nodria_board_a5', 'NOD-MB-A5-ATX', 'ATX · AM5 · DDR5', '{"pc_builder":{"category":"motherboard","socket":"AM5","form_factor":"ATX","memory_generation":"DDR5","max_memory_gb":192,"estimated_power_w":55}}', 169.00, null, 'EUR', 0.21, true),
  ('pr_nodria_memory_d5', 'NOD-RAM-D5-32', '32 GB · 2 × 16 GB', '{"pc_builder":{"category":"memory","generation":"DDR5","capacity_gb":32,"kit_modules":2,"speed_mt_per_s":6000,"estimated_power_w":8}}', 99.00, null, 'EUR', 0.21, true),
  ('pr_nodria_case_atx', 'NOD-CASE-ATX', 'ATX · Air', '{"pc_builder":{"category":"case","supported_form_factors":["ATX","microATX"],"max_gpu_length_mm":340,"estimated_power_w":20}}', 89.00, null, 'EUR', 0.21, true),
  ('pr_nodria_psu_650', 'NOD-PSU-650G', '650 W · 80+ Gold', '{"pc_builder":{"category":"psu","capacity_w":650,"efficiency_label":"80+ Gold"}}', 109.00, null, 'EUR', 0.21, true),
  ('pr_nodria_nvme_1tb', 'NOD-SSD-NVME-1T', '1 TB', '{"pc_builder":{"category":"storage","capacity_tb":1,"interface":"NVMe PCIe 4.0","estimated_power_w":6}}', 79.00, null, 'EUR', 0.21, true)
on conflict (sku) do update set
  product_id = excluded.product_id,
  title = excluded.title,
  attributes = excluded.attributes,
  current_price = excluded.current_price,
  compare_at_price = excluded.compare_at_price,
  currency = excluded.currency,
  tax_rate = excluded.tax_rate,
  is_active = excluded.is_active;

insert into public.product_specifications (product_id, label, value, sort_order)
values
  ('pr_fluxbook14', 'Procesador', 'NODRIA Core 9 · 16 núcleos', 10),
  ('pr_fluxbook14', 'Memoria', '32 GB LPDDR5X', 20),
  ('pr_fluxbook14', 'Almacenamiento', '1 TB NVMe Gen 4', 30),
  ('pr_fluxbook14', 'Pantalla', '14″ OLED · 2.8K · 120 Hz', 40),
  ('pr_foundry_s', 'Procesador', 'AMD Ryzen 9 9900X', 10),
  ('pr_foundry_s', 'Gráfica', 'NVIDIA GeForce RTX 5070 Ti · 16 GB', 20),
  ('pr_foundry_s', 'Memoria', '64 GB DDR5 6000', 30),
  ('pr_foundry_s', 'Almacenamiento', '2 TB NVMe Gen 4', 40),
  ('pr_loom27', 'Panel', 'IPS Black · 27 pulgadas', 10),
  ('pr_loom27', 'Resolución', '3840 × 2160 · 4K UHD', 20),
  ('pr_loom27', 'Frecuencia', '144 Hz · Adaptive Sync', 30),
  ('pr_loom27', 'Conexiones', '2× HDMI 2.1 · USB-C 90 W', 40),
  ('pr_linkmesh', 'Estándar', 'Wi-Fi 7 · 802.11be', 10),
  ('pr_linkmesh', 'Velocidad', 'Hasta 11 Gbps', 20),
  ('pr_linkmesh', 'Puertos', '1× 10 GbE · 4× 2.5 GbE', 30),
  ('pr_linkmesh', 'Cobertura', 'Hasta 230 m² por unidad', 40),
  ('pr_slateair', 'Procesador', 'NODRIA A8 · 8 núcleos', 10),
  ('pr_slateair', 'Memoria', '8 GB', 20),
  ('pr_slateair', 'Almacenamiento', '256 GB', 30),
  ('pr_slateair', 'Pantalla', '11″ Liquid Retina · 120 Hz', 40),
  ('pr_arcssd', 'Capacidad', '2 TB', 10),
  ('pr_arcssd', 'Interfaz', 'NVMe PCIe 4.0 ×4', 20),
  ('pr_arcssd', 'Lectura secuencial', 'Hasta 7.100 MB/s', 30),
  ('pr_arcssd', 'Garantía', '5 años limitada', 40)
on conflict (product_id, label) do update set
  value = excluded.value,
  sort_order = excluded.sort_order;

insert into public.warehouses (code, name, city, country_code, is_active)
values ('MAD-CENTRAL', 'NODRIA Centro logístico Madrid', 'Madrid', 'ES', true)
on conflict (code) do update set
  name = excluded.name,
  city = excluded.city,
  country_code = excluded.country_code,
  is_active = excluded.is_active;

insert into public.inventory (warehouse_id, variant_id, on_hand, reserved)
select w.id, v.id, stock.on_hand, 0
from (values
  ('NOD-FB14-PRO', 14),
  ('NOD-FS-02', 6),
  ('NOD-LM27-4K', 21),
  ('NOD-LMX7-PRO', 18),
  ('NOD-SA11-256', 32),
  ('NOD-ARC-2T', 47),
  ('NOD-CPU-A5-7600', 12),
  ('NOD-MB-A5-ATX', 12),
  ('NOD-RAM-D5-32', 20),
  ('NOD-CASE-ATX', 10),
  ('NOD-PSU-650G', 12),
  ('NOD-SSD-NVME-1T', 24)
) as stock(sku, on_hand)
join public.product_variants v on v.sku = stock.sku
join public.warehouses w on w.code = 'MAD-CENTRAL'
on conflict (warehouse_id, variant_id) do nothing;

insert into public.crm_leads (contact_name, email, phone, company, source, message, consent_to_contact)
select 'Cliente demo NODRIA', 'demo.cliente@nodria.example', '+34 910 000 321', 'Estudio Prisma', 'seed',
  'Solicitud de información para equipar un pequeño estudio creativo.', true
where not exists (
  select 1 from public.crm_leads where email = 'demo.cliente@nodria.example' and source = 'seed'
);

-- Keep legacy seed rows for historical references, but never expose the synthetic catalogue.
do $$
declare
  v_stock record;
begin
  for v_stock in
    select i.warehouse_id, i.variant_id, i.on_hand, i.reserved
    from public.inventory i
    join public.product_variants v on v.id = i.variant_id
    join public.products p on p.id = v.product_id
    where (p.id like 'pr_depth_%' or p.id like 'pr_nodria_%'
       or p.id in ('pr_fluxbook14','pr_foundry_s','pr_loom27','pr_linkmesh','pr_slateair','pr_arcssd')
       or p.sku like 'NOD-%' or p.image_url ilike '%images.unsplash.com%')
      and i.on_hand > i.reserved
  loop
    perform private.adjust_inventory(
      v_stock.warehouse_id, v_stock.variant_id,
      v_stock.reserved - v_stock.on_hand,
      'Retirada de inventario sintético de seed; referencia externa sin venta NODRIA'
    );
  end loop;

  update public.product_variants variant
     set is_active = false, updated_at = now()
   where variant.product_id in (
     select product.id from public.products product
     where product.id like 'pr_depth_%' or product.id like 'pr_nodria_%'
        or product.id in ('pr_fluxbook14','pr_foundry_s','pr_loom27','pr_linkmesh','pr_slateair','pr_arcssd')
        or product.sku like 'NOD-%' or product.image_url ilike '%images.unsplash.com%'
   );

  update public.products product
     set is_published = false, is_featured = false, badge = null,
         rating_average = 0, rating_count = 0, updated_at = now()
   where product.id like 'pr_depth_%' or product.id like 'pr_nodria_%'
      or product.id in ('pr_fluxbook14','pr_foundry_s','pr_loom27','pr_linkmesh','pr_slateair','pr_arcssd')
      or product.sku like 'NOD-%' or product.image_url ilike '%images.unsplash.com%';
end;
$$;

insert into public.quote_inquiries (contact_name, email, phone, company, message, consent_to_contact, source)
select 'Ana Martín', 'ana.martin@estudioprisma.example', '+34 910 000 322', 'Estudio Prisma',
  'Presupuesto para cuatro estaciones Foundry S Studio y cuatro monitores Loom 27 4K.', true, 'seed'
where not exists (
  select 1 from public.quote_inquiries where email = 'ana.martin@estudioprisma.example' and source = 'seed'
);

-- Fail fast if a reference join above silently skipped a required seed row.
do $seed_integrity$
declare
  v_missing text;
begin
  with required_categories(slug) as (
    values ('ordenadores'), ('componentes'), ('monitores'), ('redes'), ('telefonia'), ('almacenamiento')
  )
  select pg_catalog.string_agg(required.slug, ', ' order by required.slug)
    into v_missing
  from required_categories as required
  left join public.categories as category on category.slug = required.slug
  where category.id is null;
  if v_missing is not null then
    raise exception 'Seed is missing required categories: %', v_missing;
  end if;

  with required_product_categories(product_id, category_slug) as (
    values
      ('pr_fluxbook14', 'ordenadores'),
      ('pr_foundry_s', 'ordenadores'),
      ('pr_loom27', 'monitores'),
      ('pr_linkmesh', 'redes'),
      ('pr_slateair', 'telefonia'),
      ('pr_arcssd', 'almacenamiento'),
      ('pr_nodria_cpu_a5', 'componentes'),
      ('pr_nodria_board_a5', 'componentes'),
      ('pr_nodria_memory_d5', 'componentes'),
      ('pr_nodria_case_atx', 'componentes'),
      ('pr_nodria_psu_650', 'componentes'),
      ('pr_nodria_nvme_1tb', 'almacenamiento')
  )
  select pg_catalog.string_agg(required.product_id || ' -> ' || required.category_slug, ', ' order by required.product_id)
    into v_missing
  from required_product_categories as required
  left join public.products as product on product.id = required.product_id
  left join public.categories as category on category.slug = required.category_slug
  left join public.product_categories as membership
    on membership.product_id = required.product_id and membership.category_id = category.id
  where product.id is null or category.id is null or membership.product_id is null;
  if v_missing is not null then
    raise exception 'Seed is missing required product-category mappings: %', v_missing;
  end if;

  with required_skus(sku) as (
    values
      ('NOD-FB14-PRO'), ('NOD-FS-02'), ('NOD-LM27-4K'), ('NOD-LMX7-PRO'),
      ('NOD-SA11-256'), ('NOD-ARC-2T'), ('NOD-CPU-A5-7600'), ('NOD-MB-A5-ATX'),
      ('NOD-RAM-D5-32'), ('NOD-CASE-ATX'), ('NOD-PSU-650G'), ('NOD-SSD-NVME-1T')
  )
  select pg_catalog.string_agg(required.sku, ', ' order by required.sku)
    into v_missing
  from required_skus as required
  left join public.product_variants as variant on variant.sku = required.sku
  where variant.id is null;
  if v_missing is not null then
    raise exception 'Seed is missing required product variants: %', v_missing;
  end if;

  with required_skus(sku) as (
    values
      ('NOD-FB14-PRO'), ('NOD-FS-02'), ('NOD-LM27-4K'), ('NOD-LMX7-PRO'),
      ('NOD-SA11-256'), ('NOD-ARC-2T'), ('NOD-CPU-A5-7600'), ('NOD-MB-A5-ATX'),
      ('NOD-RAM-D5-32'), ('NOD-CASE-ATX'), ('NOD-PSU-650G'), ('NOD-SSD-NVME-1T')
  )
  select pg_catalog.string_agg(required.sku, ', ' order by required.sku)
    into v_missing
  from required_skus as required
  left join public.product_variants as variant on variant.sku = required.sku
  left join public.warehouses as warehouse on warehouse.code = 'MAD-CENTRAL'
  left join public.inventory as inventory
    on inventory.variant_id = variant.id and inventory.warehouse_id = warehouse.id
  where variant.id is null or warehouse.id is null or inventory.variant_id is null;
  if v_missing is not null then
    raise exception 'Seed is missing required inventory rows or warehouse references: %', v_missing;
  end if;
end;
$seed_integrity$;
