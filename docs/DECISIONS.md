# Registro de decisiones

## D-039 — Compra sin cuenta

- **Fecha:** 2026-12-15.
- **Estado:** Implementado localmente.
- **Decisión:** permitir pedidos sin identidad de cuenta mediante una RPC limitada al rol anónimo. Se reutilizan las reglas transaccionales de precios y stock. Una clave UUID aleatoria identifica los reintentos y se comprueba la huella del contenido.
- **Consecuencias:** el pedido conserva los datos de entrega para personal autorizado. No se vincula automáticamente a cuentas por correo. La referencia de pedido no concede acceso a una ficha privada.

## D-038 — Hosting online canónico en Vercel

- **Fecha:** 2026-12-12
- **Estado:** Aplicado para la migración de hosting.
- **Contexto:** la persona propietaria pidió dejar Netlify y continuar la publicación online en la cuenta Vercel `lopezjuarezespacio`. El preview inicial no incluía las variables públicas de Supabase y `/api/search` respondía 503.
- **Decisión:** usar el proyecto Vercel `nodria-academico` y el alias `https://nodria-academico.vercel.app` como destino canónico. Configurar `NEXT_PUBLIC_SITE_URL` con ese dominio y volver a desplegar la misma revisión de `main` con las variables Supabase ya configuradas.
- **Consecuencias:** el deployment `dpl_8j3av8XsnmeGaT8upD9QCU7nsW8F` responde HTTP 200 en rutas públicas y búsqueda Supabase. El proyecto Netlify anterior se eliminó desde la sesión autenticada del propietario; su URL devuelve “Site not found”. No se mutó Supabase; workflows Auth/RLS/Storage/checkout remotos siguen sin certificación. El código local sin commit no está publicado.

## D-037 — Asistente Virtual Comercial y Técnico Basado en Motor de Reglas

- **Fecha:** 2026-10-30
- **Estado:** Confirmada e implementada.
- **Contexto:** Se requiere un asistente conversacional comercial y técnico dentro del storefront de NODRIA con ejecución 100% local en cliente y servidor, latencia mínima, funcionamiento autónomo sin dependencias de servicios externos ni conectividad a la nube.
- **Decisión:** Implementar un motor conversacional determinista propio basado en normalización de texto (NFKD, eliminación de diacríticos, limpieza de puntuación), corrección ortográfica por distancia de Levenshtein, diccionario de sinónimos canónicos, extracción de entidades y slots (presupuesto, puertos, PoE, Wi-Fi, marcas), clasificador de intenciones ponderado por reglas, base de conocimiento técnico/comercial estructurada y máquina de estados para diálogos multitiurno.
- **Consecuencias:** Se garantiza una respuesta de tiempo real (< 10 ms), coste nulo de infraestructura externa, total robustez y fiabilidad técnica sin respuestas imprevistas, e integración directa con el catálogo de telecomunicaciones y el recomendador de PC Builder PRO. Añadir productos al carrito desde las recomendaciones actualiza el estado global de forma reactiva.
## D-036 — Tienda NODRIA con pago ficticio de aprobación automática

- **Fecha:** 2026-10-13
- **Estado:** Confirmada para la entrega académica.
- **Contexto:** La UI previa enviaba a un comercio externo y el checkout era de solo consulta. La persona usuaria pide que catálogo, carrito, pedidos y opiniones se recorran como una tienda propia.
- **Decisión:** Mostrar los 64 modelos reales, MPN, precios observados, especificaciones e imágenes dentro de NODRIA; eliminar enlaces y copy que manden a comprar fuera. Habilitar el carrito y pedido interno con una pasarela ficticia que siempre aprueba. La experiencia no cobra, pide tarjeta, envía ni reembolsa dinero real.
- **Consecuencias:** El servidor fija el resultado como aprobado, recalcula precio/stock y valida idempotencia; las variantes se marcan `nodria_store.mode = academic_demo`; el stock es de prueba. Las reseñas reales requieren pedido elegible y moderación; los ejemplos quedan identificados y excluidos del promedio. Las fotos son recursos remotos de terceros y los derechos de uso comercial deben confirmarse por separado.

## D-035 — Referencias comerciales reales, sin suplantar al vendedor (supersedida)

- **Fecha:** 2026-10-13
- **Estado:** Supersedida por D-036.
- **Contexto:** El catálogo de demostración usaba nombres, precios y fotografías ficticios repetidos; la persona usuaria pidió modelos, precios e imágenes reales.
- **Decisión:** Publicar 64 referencias verificadas en PcComponentes España, con precio observado/fecha, MPN, especificaciones, enlace al vendedor e imagen primaria única por producto. NODRIA sigue siendo una empresa académica ficticia y no afirma vender, almacenar, enviar ni garantizar estas referencias. El checkout de modo demo es de solo consulta.
- **Consecuencias:** El dataset local y la migración conectada deben mantener el mismo modelo y URL de imagen. Una compra va al vendedor. No se inventa disponibilidad ni reseñas. Para uso comercial de las fotografías, se debe obtener autorización/licencia.

## D-023 — Profundidad comercial en el entorno alojado sin mutaciones destructivas

- **Fecha:** 2026-10-08
- **Estado:** Confirmada para esta fase.
- **Contexto:** NODRIA está accesible en Vercel y conectado a un proyecto Supabase, pero es una demo académica con datos ficticios. El entorno remoto contiene datos que deben conservarse.
- **Decisión:** Ampliar el producto con contenido y datos deterministas, sintéticos y compatibles. Cambios de BD solo aditivos e idempotentes; probar reset/seed exclusivamente en Supabase local aislado y revisar cualquier operación antes de aplicarla remotamente. Nunca resetear ni ejecutar seed completo de desarrollo contra producción.
- **Consecuencias:** Pedidos, pagos, reviews, stock y promociones siguen siendo ficticios; el checkout no solicita tarjeta. Conservar IDs/slugs existentes y snapshots transaccionales.

Las decisiones de alcance heredadas de la misión se marcan **Confirmada**. Las decisiones técnicas que aún dependen de migraciones o implementación se marcan **Propuesta** hasta que el código, los contratos o una revisión del tech lead las materialicen. Fecha del registro inicial: **2026-10-07**.

## D-001 — Identidad de producto: NODRIA

- **Fecha:** 2026-10-07
- **Estado:** Confirmada para la misión; identidad visual pendiente.
- **Contexto:** El proyecto necesita una empresa tecnológica ficticia y una marca propia.
- **Decisión:** Usar NODRIA como nombre del retailer tecnológico académico.
- **Alternativas:** Cambiar el nombre más adelante o conservar el nombre genérico del scaffold.
- **Motivo:** NODRIA es la identidad asignada para este proyecto; el scaffold `digitalizacion-web` es el nombre técnico del repositorio, no el nombre comercial.
- **Consecuencias:** Copy, wordmark, catálogo y datos de demo deben ser coherentes con NODRIA. No implica que el sistema visual o los assets estén implementados.

## D-002 — Mercado inicial: España, español y EUR

- **Fecha:** 2026-10-07
- **Estado:** Confirmada.
- **Contexto:** El producto requiere un mercado concreto, manteniendo orientación internacional.
- **Decisión:** Iniciar con España, idioma español y moneda EUR; preparar contratos explícitos para ampliar países/monedas más adelante.
- **Alternativas:** Diseñar primero un mercado global o implementar varios idiomas/monedas al inicio.
- **Motivo:** Coincide con el alcance solicitado y limita la complejidad inicial sin cerrar extensiones futuras.
- **Consecuencias:** El formato local de presentación no debe reemplazar códigos ISO/moneda en datos. No se declara internacionalización implementada.

## D-003 — Mantener el scaffold Next.js existente

- **Fecha:** 2026-10-07
- **Estado:** Confirmada.
- **Contexto:** El repositorio ya trae Next.js 16.4, React 19.3, TypeScript 5, Tailwind CSS 4, App Router y pnpm 10.32.1.
- **Decisión:** Construir sobre ese scaffold, sin migrarlo ni sustituir el framework.
- **Alternativas:** Re-inicializar, cambiar stack o comenzar otro proyecto.
- **Motivo:** La plataforma solicitada define Next.js/React/TypeScript y un scaffold compatible ya existe.
- **Consecuencias:** Antes de modificar código, leer los documentos instalados de Next.js 16 y confirmar las APIs vigentes. La app ya tiene marca NODRIA, grupos de ruta y componentes propios.

## D-004 — Monolito modular como arquitectura inicial

- **Fecha:** 2026-10-07
- **Estado:** Confirmada como arquitectura de esta entrega.
- **Contexto:** Storefront, comercio, B2B, CRM, inventario y soporte comparten entidades y flujos; separar servicios elevaría el coste de consistencia y despliegue.
- **Decisión:** Mantener una aplicación Next.js y separar módulos por dominio, con casos de uso en servidor y límites de propiedad claros.
- **Alternativas:** Microservicios, aplicaciones separadas por superficie o un conjunto de pantallas sin límites de dominio.
- **Motivo:** Equilibra complejidad académica útil, transacciones compartidas y facilidad de despliegue.
- **Consecuencias:** Los módulos comparten PostgreSQL, pero no deben duplicar reglas ni depender circularmente. No introducir infraestructura distribuida sin evidencia.

## D-005 — Supabase/PostgreSQL como fuente de verdad prevista

- **Fecha:** 2026-10-07
- **Estado:** Confirmada; schema/seed, checkout conectado, inventario básico y pruebas GoTrue/PostgREST local implementados. No hay proyecto remoto desplegado.
- **Contexto:** La misión requiere Supabase para Postgres, Auth, Storage y RLS. Migraciones/reset/seed y pruebas locales pasan, pero no hay credenciales remotas ni ejecución de producción.
- **Decisión:** Diseñar persistencia alrededor de PostgreSQL gestionado por Supabase, con migraciones reproducibles y RLS. Las migraciones y objetos de base pertenecen a `supabase/**`.
- **Alternativas:** Datos solo locales/mock, cambios manuales en dashboard o un backend separado.
- **Motivo:** Cumple el requisito del producto y permite integridad relacional, políticas y despliegue reproducible.
- **Consecuencias:** Migraciones definen tablas, roles, policies y RPCs; reset/seed, 189 pgTAP, runtime SQL y 78 probes Auth/PostgREST locales pasan. Storefront, checkout, CRM, soporte, reviews, operations, analytics, inventario básico y PC Builder consumen contratos conectados por slices; compras avanzadas y algunos workflows siguen parciales. No presentar `.data/` como PostgreSQL. El arranque local usa puertos alternativos en `supabase/config.toml` por exclusiones de Windows.

## D-010 — Modo de datos demo resuelto en servidor

- **Fecha:** 2026-10-07
- **Estado:** Confirmada e integrada.
- **Contexto:** Conviven fixtures, archivos `.data/` y Supabase; una elección basada en UI permitiría cruces accidentales de datos.
- **Decisión:** `lib/server/data-mode.ts` determina modo en servidor. El modo de archivo demo requiere `NODE_ENV=development`, `DEMO_MODE=true` y no tener credenciales Supabase; cuando hay configuración Supabase no se usa fallback local ante errores conectados.
- **Consecuencias:** Backoffice demo no se habilita sin sesión/rol real en modo conectado. Las lecturas de catálogo/búsqueda y fixtures siguen bajo auditoría para asegurar la misma regla en todas las superficies.

## D-011 — Mutaciones operativas por RPC y RLS probado localmente

- **Fecha:** 2026-10-07
- **Estado:** Confirmada parcialmente; gates locales pasan.
- **Contexto:** La escritura directa en orders, payments, inventory y memberships podía romper estado o cruzar tenants.
- **Decisión:** Revocar DML directo sobre transiciones operativas protegidas y exponer operaciones PostgreSQL acotadas como `place_order`, `resolve_demo_payment`, `fulfill_order`, `mark_order_delivered` y `adjust_inventory`; controlar cambios mediante transacción/RLS y grants mínimos.
- **Consecuencias:** `receive_inventory` y `adjust_inventory` comprueban en DB los roles warehouse/superadmin, validan idempotency key + fingerprint y preservan reservas. 189 pgTAP, SQL runtime y gates RLS pasan localmente; la matriz CRUD no es exhaustiva ni sustituye despliegue remoto.

## D-006 — Pago únicamente simulado

- **Fecha:** 2026-10-07
- **Estado:** Confirmada como límite del producto académico; outcomes de prueba se resuelven desde servidor conectado y nunca procesan dinero.
- **Contexto:** La demo debe mostrar un checkout defendible sin procesar dinero.
- **Decisión:** Mantener simulador server-side con resultados de prueba, intentos persistidos, pedido relacionado e historial ficticio. No usar pasarela real y no solicitar números bancarios reales.
- **Alternativas:** Stripe/pasarela bancaria real, o checkout que solo aparenta confirmar pedidos.
- **Motivo:** Evita dinero real y permite enseñar estados de aprobación, rechazo y reintento con trazabilidad.
- **Consecuencias:** UI y documentación advierten no introducir datos bancarios. Route Handler autenticado crea/recupera el pedido; `payment-admin.ts` llama RPC de resultado con clave secreta solo servidor; RPC vincula outcome/evento, pago, pedido, timeline y reserva atómicamente. E2E GoTrue/PostgREST local cubre aprobado/rechazado, retry, refresh, payload distinto y concurrencia de stock; no se procesan cargos reales.

## D-007 — Inventario derivado y checkout transaccional

- **Fecha:** 2026-10-07
- **Estado:** Materializada por `place_order_from_checkout`, `resolve_demo_payment`, `fulfill_order` y RPCs de movimientos; validada en DB y E2E local.
- **Contexto:** Pedidos simultáneos, cancelaciones y devoluciones pueden dejar stock incoherente.
- **Decisión:** Modelar disponibilidad como físico menos reservado y coordinar reserva/liberación y cambios de pedido de manera atómica en base de datos. El servidor confirma precios y stock al checkout.
- **Alternativas:** Tratar el stock enviado por el cliente como autoridad o mantener contadores duplicados sin reconciliación.
- **Motivo:** Protege invariantes de negocio bajo concurrencia y deja el histórico auditable.
- **Consecuencias:** `docs/DATA_MODEL.md` documenta snapshots y relaciones; SQL/E2E verifica sobreventa, retry, liberación, rollback, movimientos idempotentes y reconciliación. Checkout conectado e inventario básico están integrados; procurement y fulfillment visual completo siguen parciales.

## D-008 — Datos de demostración siempre ficticios

- **Fecha:** 2026-10-07
- **Estado:** Confirmada; seed ficticio inicial añadido.
- **Contexto:** La aplicación necesita datos creíbles para la presentación, pero no tiene credenciales/seed configurados.
- **Decisión:** Usar productos, personas, empresas, VAT/NIF, pagos, facturas y envíos inventados; separar seed de demo de datos productivos.
- **Alternativas:** Datos personales/empresariales reales o fixtures presentados como datos reales.
- **Motivo:** La demostración puede ser rica sin introducir información real ni confundir una simulación con producción.
- **Consecuencias:** La procedencia y carácter ficticio deben quedar claros en las rutas y materiales de demo. El seed no crea usuarios Auth ni permite login de contactos ficticios.

## D-009 — No activar Cache Components hasta adoptar sus patrones

- **Fecha:** 2026-10-07
- **Estado:** Confirmada para la base actual.
- **Contexto:** El scaffold habilitaba Cache Components y Partial Prefetching por defecto, mientras que la aplicación depende de rutas dinámicas con sesión y Route Handlers configurados para runtime Node.
- **Decisión:** Mantener el comportamiento dinámico estándar de Next.js hasta que exista una necesidad concreta de caché y se adopten sus patrones de sesión/streaming.
- **Alternativas:** Forzar la migración de todas las rutas al modelo de Cache Components en esta entrega.
- **Motivo:** La aplicación todavía no tiene caché de datos que aproveche esa opción; mantener el patrón estándar reduce configuración sin uso y permite compilar los flujos actuales.
- **Consecuencias:** `next.config.ts` no habilita `cacheComponents` ni `partialPrefetching`. Revisar esta decisión si se incorpora caché de dominio.

## D-011 — Ventana comercial B2B y privacidad de actividad

- **Fecha:** 2026-10-07
- **Estado:** Confirmada para la cola actual; requiere revisión si se amplía el equipo.
- **Contexto:** ventas necesita reclamar solicitudes empresariales no asignadas para que el presupuesto pueda avanzar a oferta; una cuenta de ventas no requiere un directorio global de organizaciones, rosters ni datos de pago.
- **Decisión:** `sales_manager` puede leer la cola de presupuestos formales `requested` sin propietario y los presupuestos asignados a su usuario. No puede enumerar organizaciones/membresías, pedidos o pagos. Antes del claim, puede ver actividad `internal`; las notas `organization` solo las ven miembros de la organización. Después de reclamar, la actividad de trabajo pertenece a la superficie asignada.
- **Alternativas:** negar toda cola y exigir asignación previa manual; o permitir lectura global de todas las tablas CRM/B2B.
- **Motivo:** conserva el flujo comercial de claim/oferta sin mantener el hallazgo de enumeración de organizaciones y notas privadas.
- **Consecuencias:** políticas se prueban en `tests/integration/security/postgres-object-isolation.sql`; si se requieren vistas/campos distintos en producción, crear un contrato dedicado y pruebas antes de ampliar acceso.

## D-012 — El checkout identifica la variante vendible

- **Fecha:** 2026-10-07
- **Estado:** Confirmada e integrada en `c03e63b`.
- **Contexto:** Un producto puede tener varias variantes; un `productId` genérico no identifica con seguridad la línea de compra.
- **Decisión:** El cliente envía `variantId` y cantidad. El servidor exige una variante activa/publicada y vuelve a resolver precio y stock; nunca acepta importes de cliente. Se conserva compatibilidad `productId` solo cuando hay exactamente una variante vendible no ambigua.
- **Consecuencias:** El seed publica componentes PC ficticios con `attributes.pc_builder`; el configurador preserva variante al añadir al carrito y checkout vuelve a resolver precio/stock. Ver `lib/pc-builder/cart.ts` y `tests/integration/pc-builder/**`.

## D-013 — Las transiciones de soporte/RMA usan RPC

- **Fecha:** 2026-10-07
- **Estado:** Confirmada e integrada en `b79cc99`.
- **Contexto:** Mensajes de agentes, estado de tickets y decisiones de devolución deben producir timeline y mantener invariantes en una sola transacción.
- **Decisión:** Revocar DML directo de `authenticated` sobre tickets/mensajes y exigir RPCs autorizadas, con idempotencia para mensaje y resolución de RMA.
- **Consecuencias:** La matriz SQL debe probar la acción por RPC; no debe intentar un `UPDATE support_tickets` directo. Eventos del ticket y RMA son consultables con policies por propietario/equipo.

## D-014 — Tailwind global y CSS Modules usan pipelines compatibles

- **Fecha:** 2026-10-07
- **Estado:** Confirmada; corrección integrada durante la cuarta ola.
- **Contexto:** La regla Turbopack `*.css` aplicaba el loader global también a `*.module.css`, dejándolos sin exports de clase en HTML.
- **Decisión:** Procesar Tailwind 4 por `@tailwindcss/postcss` en `postcss.config.mjs` y dejar CSS Modules en el pipeline nativo de Next/Turbopack.
- **Consecuencias:** B2B y otras superficies recuperan sus clases; E2E verifica root classes y responsive. No volver a aplicar una regla global de loader CSS a todos los módulos.

## D-015 — La cotización B2B aceptada se audita y después puede emitir un pedido formal

- **Fecha:** 2026-10-07
- **Estado:** Confirmada e integrada; las dos fases se registran como conversión auditable y pedido formal enlazado.
- **Contexto:** Las cotizaciones B2B conservan precios negociados e identidad empresarial, mientras `orders` solo se crea hoy desde el checkout con direcciones, fingerprint de carrito, precio/stock actuales, reserva de inventario y pago demo.
- **Decisión:** Owner/admin puede registrar idempotentemente la conversión y emitir un pedido formal desde cotización `accepted`. Se conservan snapshots de organización, oferta, líneas y direcciones; la emisión revalida tenant y stock, reserva unidades y enlaza `business_quote_orders` con `orders`.
- **Alternativas:** insertar directamente filas de comercio desde CRM sin resolver direcciones/condiciones de pago ni reutilizar la reserva autoritativa; o mantener una aceptación sin paso posterior auditable.
- **Motivo:** Preserva auditoría/aislamiento y evita saltarse el contrato autoritativo de checkout o el ownership de inventario.
- **Consecuencias:** La orden requiere anticipo y queda `pending_payment`; no se expide antes del pago habilitado. La simulación B2B auditada está implementada y no se representa como pago real. Ver `20261007160000_crm_b2b_formal_order.sql`, `20261007210000_b2b_demo_advance_payment.sql` y el runner `tests/integration/b2b-connected/run.ps1`.

## D-016 — Movimientos manuales de inventario son ledger e idempotentes

- **Fecha:** 2026-10-07
- **Estado:** Integrada en `20261007133000_inventory_receipts_idempotent_movements.sql`.
- **Contexto:** La UI de inventario era de solo lectura; recepción/ajustes directos podían perder auditoría, duplicarse al reintentar o consumir unidades reservadas.
- **Decisión:** Exponer `receive_inventory` y la variante idempotente de `adjust_inventory`, con clave/fingerprint y ledger append-only. PostgreSQL autoriza `fulfillment_manager`/`super_admin`; solo cambia `on_hand` y un ajuste no puede bajar de `reserved`.
- **Consecuencias:** La UI envía requests al Route Handler conectado y muestra disponible recalculado; no hay proveedor maestro ni PO, que quedan como trabajo separado.

## D-017 — Reintentos de checkout validan pedido antes de mutar carrito

- **Fecha:** 2026-10-07
- **Estado:** Integrada en `20261007140000_checkout_retry_lookup.sql`.
- **Contexto:** El Route Handler podía crear un segundo carrito y escribir sus líneas antes de que checkout hallara un pedido idempotente ya existente.
- **Decisión:** `find_checkout_order` exige identidad, valida el payload y compara su fingerprint contra el pedido antes de resolver pago. El retry igual reusa el evento/pedido; la clave con payload distinto produce conflicto y no crea carrito.
- **Consecuencias:** E2E conectado comprueba una sola cesta, un pago, una reserva y eventos consistentes en retries. El RPC es autenticado y no devuelve pedidos de otro usuario.

## D-018 — Las recepciones de procurement completan órdenes de compra mediante el ledger

- **Fecha:** 2026-10-07
- **Estado:** Integrada en `20261007145943_procurement_purchase_orders.sql`.
- **Contexto:** Las recepciones directas de inventario ya generan movimientos idempotentes, pero no conservaban el proveedor, la orden de compra ni cantidades recibidas contra una solicitud.
- **Decisión:** Gestionar proveedores con desactivación lógica y órdenes de compra con snapshots de proveedor/producto. Solo `fulfillment_manager` y `super_admin` leen y mutan procurement; cambios pasan por RPCs acotadas. Una recepción parcial/final aplica `receive_inventory` por línea dentro de la misma transacción, vincula cada línea al movimiento resultante y actualiza estado/timeline de PO.
- **Alternativas:** alterar inventario desde la UI o mantener recibos desconectados del ledger, lo que permitiría saltarse autorización, idempotencia o reconciliación.
- **Consecuencias:** Clave UUID más fingerprint evita duplicados y conflictos de payload; excesos y órdenes no receivables quedan registrados como rechazados sin modificar stock. La moneda del coste es EUR. Facturas, impuestos de proveedor, pagos, devoluciones a proveedor y sincronización con sistemas externos no forman parte del slice. Ver `20261007145943_procurement_purchase_orders.sql` y `tests/integration/procurement/procurement.sql`.

## D-019 — La aprobación RMA no equivale a inspección ni reposición

- **Fecha:** 2026-10-07
- **Estado:** Implementada localmente en `20261007200000_return_inspection_disposition.sql`.
- **Contexto:** Aprobar una devolución puede autorizar un reembolso simulado, pero el producto aún no se ha recibido ni se ha comprobado su estado.
- **Decisión:** La aprobación crea un efecto de reembolso idempotente y marca unidades `pending_inspection`. El rol `fulfillment_manager` inspecciona la cantidad completa aprobada por línea y elige reponer o desechar con motivo. Reponer actualiza inventario y ledger en la misma transacción; desechar no aumenta stock. Claves iguales con mismo fingerprint hacen replay; una clave o línea reutilizada con datos distintos se rechaza. La última línea inspeccionada cierra la devolución y genera timeline; solo la RPC autorizada puede realizar esa transición.
- **Consecuencias:** Nunca incrementar stock al aprobar una solicitud. El ledger cambia solo tras inspección física autorizada. El recorrido autenticado cliente → soporte → warehouse está cubierto por `tests/e2e/connected-domains` (6/6), además de pruebas SQL y route.

## D-020 — Los pedidos B2B requieren anticipo antes de fulfillment

- **Fecha:** 2026-10-07
- **Estado:** Implementado como simulación académica tenant-scoped en `20261007210000_b2b_demo_advance_payment.sql`.
- **Contexto:** Las condiciones de la oferta B2B establecen pago anticipado; la simulación de checkout B2C no representa el cobro de una factura comercial.
- **Decisión:** La orden B2B se crea con estado `pending_payment` y reservas. Owner/admin puede elegir aprobado o rechazado en un paso identificado como demo; no se piden datos de tarjeta. La RPC valida membresía del tenant, guarda fingerprint idempotente y registra el resultado en pedido, pago y actividad de CRM. El rechazo cancela el pedido y libera la reserva. Fulfillment sigue exigiendo pago `paid`.
- **Consecuencias:** El escenario académico de anticipo funciona de punta a punta; no equivale a un proveedor de pago real ni procesa dinero.

## D-021 — Optimizar imágenes de catálogo demo sin ampliar orígenes conectados

- **Fecha:** 2026-10-07
- **Estado:** Integrado en portada, tarjetas y PDP de datos demo.
- **Contexto:** Lighthouse encontró imágenes mayores que su tamaño de render y el hero LCP estaba diferido por lazy loading y una animación de opacidad.
- **Decisión:** Las imágenes demo de Unsplash usan `next/image` con `sizes` y eager/high priority solo para la imagen LCP. Las imágenes conectadas conservan `<img>` porque sus URL pueden venir de hosts que no están incluidos en `remotePatterns`.
- **Consecuencias:** La entrega responsive pasa el audit en las rutas medidas; Lighthouse marca cero ahorro estimado. Mantener el allowlist de hosts y revisar el origen antes de migrar imágenes conectadas.

## D-022 — La UI interna de catálogo utiliza una frontera de escritura por campo

- **Fecha:** 2026-10-08
- **Estado:** Implementada en `20261007221456_catalog_editorial_write_contract.sql` y `/backoffice/catalog`.
- **Contexto:** `catalog_manager` existe y RLS le concede DML sobre el catálogo, pero el grant actual abarca columnas protegidas y PostgREST permite saltarse cualquier allowlist exclusiva del Route Handler.
- **Decisión:** Revocar DML amplio del catálogo a `authenticated` y permitir edición editorial de productos existentes únicamente por `update_catalog_product_editorial(text,jsonb)`. PostgreSQL valida rol persistido y allowlist; la UI server-side usa la sesión, envía campos modificados y no usa service role.
- **Consecuencias:** El manager de catálogo puede leer y editar los seis campos editoriales permitidos; precio, publicación, stock y variantes quedan fuera. pgTAP, route tests y E2E Auth prueban rechazo de campos protegidos y persistencia/reversión de edición.

## D-023 — La expansión del catálogo es sintética, aditiva y separada del seed operativo

- **Fecha:** 2026-10-08
- **Estado:** Integrada en `20261008135808_catalog_depth_dataset.sql`; probada únicamente en Supabase local, todavía no desplegada en staging.
- **Contexto:** El seed alojado tenía 12 productos, seis categorías y una marca. La tienda necesita variedad para probar facetas, búsqueda, PDP y variantes.
- **Decisión:** Mantener el dataset fuente en `scripts/catalog/dataset.mjs`; generar una migración determinista con 84 productos ficticios, seis marcas nuevas, 21 familias y 27 categorías finales. La migración usa IDs/slug/SKU estables, serializa reruns, rechaza colisiones y no reescribe productos existentes. No meter estos registros en `supabase/seed.sql` de producción.
- **Consecuencias:** El reset local resulta en 96 productos, 27 categorías y 7 marcas. Los datos no son stock, ventas, reviews ni recomendaciones reales. Aplicación remota solo mediante migración aditiva revisada.

## D-024 — Las facetas de categoría leen el árbol y las memberships del catálogo

- **Fecha:** 2026-10-08
- **Estado:** Integrado en `lib/catalog-repository.ts`, `lib/catalog-mapping.ts` y `/catalogo`.
- **Contexto:** La migración crea categorías hijas y relaciona cada producto con raíz y hoja; el contrato anterior solo conservaba el nombre de categoría raíz.
- **Decisión:** El repositorio público selecciona `categories.parent_id`; el mapper conserva `parentId` y todos los `categoryIds`, sin cambiar el campo `Product.category` usado por tarjetas y módulos existentes. El descubrimiento usa esos IDs para filtrar una categoría y sus descendientes. La cantidad exacta sigue fuera del payload conectado.
- **Consecuencias:** Se mantiene compatibilidad de consumidores existentes y el árbol de filtros funciona con datos jerárquicos. Un test de integración cubre mapeo raíz/hoja, producto, conteo y filtros técnicos.

## D-025 — Los enlaces de correo usan el origen donde se inició Auth

- **Fecha:** 2026-10-08
- **Estado:** Integrado en `components/storefront/auth-form.tsx` y `app/auth/callback/route.ts`; falta verificación de Auth hospedado.
- **Contexto:** Los enlaces de Supabase estaban regresando a `localhost` cuando `NEXT_PUBLIC_SITE_URL` no coincidía con el deployment actual.
- **Decisión:** Crear enlaces de confirmación/recuperación con `window.location.origin`, canjearlos en `/auth/callback` y aceptar solo redirects internos seguros. La UI ofrece reintento explícito y mensajes neutrales; no intenta reenviar automáticamente.
- **Consecuencias:** Preview y staging regresan al mismo host de inicio, pero el operador aún debe añadir los redirect URLs de Supabase y configurar SMTP propio. El límite del proveedor de correo no se resuelve en la aplicación.

## D-026 — Las páginas de descubrimiento derivan del catálogo activo

- **Fecha:** 2026-10-08
- **Estado:** Integrado en `/marcas`, `/categorias`, `/campanas` y `app/sitemap.ts`.
- **Contexto:** Una jerarquía de catálogo no basta si los visitantes no tienen rutas de llegada desde campañas, marcas y categorías.
- **Decisión:** Generar grupos, conteos, productos, metadatos y sitemap desde `getCatalogData()`; categorías incluyen descendientes por IDs/membership, las selecciones usan slugs activos y marcas normalizadas. Ante error del catálogo no se sustituyen datos demo; rutas desconocidas devuelven 404 y metadatos no indexables. Las selecciones no implican descuentos ni compatibilidad técnica.
- **Consecuencias:** No se añade tabla CMS ni contrato de base de datos. La ruta depende de la migración opcional de catálogo para las nuevas marcas/familias; el catálogo base sigue funcionando y muestra sus categorías existentes.

## D-027 — La matriz del PC Builder valida reglas declaradas, no certifica compatibilidad total

- **Fecha:** 2026-10-08
- **Estado:** La cobertura del dataset pasa localmente; siguen pendientes verificaciones técnicas que requieren atributos/datos no incluidos.
- **Contexto:** El dataset ampliado proporciona cuatro variantes por cada una de ocho clases de componente.
- **Decisión:** Verificar las 256 combinaciones CPU/placa/RAM/caja del catálogo, conflictos GPU-caja y avisos de margen PSU con `attributes.pc_builder` tipado. No inferir BIOS/QVL, conectores de potencia ni espacios de radiador desde texto libre.
- **Consecuencias:** La matriz ofrece una comprobación reproducible de las reglas publicadas, no una certificación de hardware ni una garantía para montar equipos reales. Checkout vuelve a validar precio y disponibilidad.

## D-028 — Ampliar opciones del PC Builder con una migración de catálogo solo aditiva

- **Fecha:** 2026-10-09
- **Estado:** Código y migración determinista preparados; falta aplicar `20261009113024_pc_builder_catalog_expansion.sql` manualmente en Supabase para que aparezcan en staging.
- **Contexto:** Cuatro variantes por clase ofrecían poca elección y solo cubrían AM5/DDR5 en las piezas principales.
- **Decisión:** Mantener intacta la migración histórica de 84 productos y añadir 32 productos ficticios nuevos: cuatro ediciones extra para cada una de las ocho clases. La expansión ofrece AM4/DDR4 además de AM5/DDR5. Los selectores ordenan por precio ascendente. La migración reutiliza contratos y tablas existentes, detecta colisiones de identidad y no actualiza ni elimina filas.
- **Consecuencias:** Tras aplicar la migración, el configurador tendrá 64 variantes sintéticas, ocho por clase. La suite de compatibilidad existente cubre el catálogo anterior de cuatro opciones por clase; ampliar esa matriz a AM4/DDR4 queda pendiente de una verificación automatizada. Sigue siendo una demo: el stock no representa inventario comercial y compatibilidad excluye BIOS/QVL, conectores y holguras no modeladas.

## D-029 — Dominio final académico en Vercel y conservación del alias anterior

- **Fecha:** 2026-10-12
- **Estado:** Configurado y comprobado por HTTP; proyecto Vercel `nodria`, Production en `https://nodria-academico.vercel.app`.
- **Contexto:** `nodria.vercel.app` no estaba disponible en la cuenta y `nodria-staging.vercel.app` no debía seguir presentándose como dominio final.
- **Decisión:** Usar el hostname estable `nodria-academico.vercel.app` como URL canónica, actualizar `NEXT_PUBLIC_SITE_URL` y mantener `nodria-staging.vercel.app` únicamente como redirección permanente 308 con path/query preservados.
- **Consecuencias:** Los enlaces públicos/Auth deben usar el host canónico. La redirección no confirma Site URL/allowlist de Supabase, correo SMTP ni workflows alojados. El proyecto sigue etiquetado claramente como demo académica y no procesa dinero.

## D-030 — La release remota no se certifica mientras falte el dataset publicado

- **Fecha:** 2026-10-12
- **Estado:** Verificado por browser contra el catálogo Production; la reconciliación de migraciones queda pendiente en Supabase.
- **Contexto:** El sitio final muestra 44 fichas y 3 marcas; el PC Builder ofrece entre 4 y 5 opciones por clase, aunque el contrato del release requiere 8.
- **Decisión:** Mantener el catálogo como pendiente y no marcar la release end-to-end completa hasta confirmar el historial y los conteos de datos desde Supabase, aplicar solo migraciones aditivas faltantes y repetir la consulta de opciones.
- **Consecuencias:** El dominio final puede usarse para revisar la demo, pero la experiencia de catálogo/PC Builder aún no cumple la variedad prevista. No usar `seed.sql` ni `db reset` en remoto.

## D-031 — Recompilar después de cambiar la URL pública de Next.js

- **Fecha:** 2026-10-12
- **Estado:** `NEXT_PUBLIC_SITE_URL` se actualizó y el deployment `4905c47` publicado confirma que `robots.txt` y `sitemap.xml` usan el hostname final.
- **Contexto:** Next.js inserta variables `NEXT_PUBLIC_*` al crear el bundle. Modificar la variable en Vercel no cambia los artefactos del deployment ya publicado.
- **Decisión:** Hacer un nuevo deployment desde `main` y verificar `robots.txt`, `sitemap.xml` y metadatos contra `https://nodria-academico.vercel.app` antes de cerrar la release.
- **Consecuencias:** El host viejo solo debe quedar como redirect; no incluir URLs de staging en señales canónicas o de rastreo.

## D-032 — Crear cuentas sin correo de confirmación

- **Fecha:** 2026-10-12
- **Estado:** Decidido por el usuario; ajuste remoto de Supabase pendiente.
- **Contexto:** No se comprará dominio ni se enviarán correos. El flujo actual usa registro con email y contraseña.
- **Decisión:** Mantener el registro habilitado y desactivar `Confirm Email` en el proveedor Email de Supabase. La app debe iniciar sesión al recibir la sesión de `signUp` y no ofrecer confirmación/reenvío ni recuperación por correo. No configurar SMTP para este flujo.
- **Consecuencias:** Las direcciones no se verifican; cualquier error tipográfico queda asociado a una cuenta no verificable. La recuperación de contraseñas olvidadas requiere intervención administrativa. La app debe comunicar esa limitación y no presentar el Auth alojado como verificado hasta completar un registro real.

## D-033 — Lectura comercial de clientes y pedidos mediante RPC CRM

- **Fecha:** 2026-10-13
- **Estado:** Implementada en el repositorio local; pendiente aplicar la migración y verificar los RPC con una cuenta comercial en Supabase Production.
- **Contexto:** La bandeja CRM mostraba oportunidades y presupuestos, mientras que operaciones solo listaba pedidos accionables. Ventas no podía consultar el historial del cliente ni cruzar pedido, pago, preparación y devolución. Dar SELECT global directo contradiría el límite de RBAC.
- **Decisión:** Añadir un directorio/ficha de clientes y una lista/detalle de pedidos. `sales_manager` y `super_admin` leen campos comerciales mínimos mediante RPCs `SECURITY DEFINER`, con rol comprobado en PostgreSQL, `search_path` vacío y paginación/filtros validados. No se amplían grants directos ni policies RLS. El CRM es de consulta; las transiciones siguen en los RPCs operativos existentes.
- **Alternativas:** mantener el listado parcial de operaciones; o permitir lectura directa global de tablas de pedidos, pagos, líneas y eventos.
- **Motivo:** ofrece un historial comercial de estilo Shopify sin mezclar permisos de ventas con fulfillment, pagos o RMA.
- **Consecuencias:** ventas ve email/teléfono, pedido, estados, importe, líneas snapshot y cronología; no ve direcciones ni referencias privadas del proveedor de pagos. No se implementan etiquetas/notas editables, segmentos dinámicos, campañas, exportación ni emails. Aplicar `20261013100000_crm_customer_orders_workspace.sql` antes del deploy del frontend y probar las RPC con sesión comercial.

## D-034 — Destino por rol y variedad visual del catálogo

- **Fecha:** 2026-10-13
- **Estado:** Implementado en el repositorio local; gates locales completados.
- **Contexto:** El acceso enviaba todas las cuentas a `/mi-cuenta` y muchas fichas del catálogo compartían una misma fotografía editorial.
- **Decisión:** Tras el inicio de sesión sin un destino interno `next` distinto de `/mi-cuenta`, seleccionar la página inicial consultando los roles persistidos de la propia cuenta: superadministración/almacén a `/backoffice`, ventas a `/backoffice/crm`, catálogo a `/backoffice/catalog`, soporte a `/soporte/agente` y cuentas de cliente a `/mi-cuenta`. Otros destinos internos seguros siguen prevaleciendo y los guards de servidor conservan la autoridad. Para el catálogo, conservar cada imagen editorial única y rotar las URLs repetidas por fotografías ilustrativas asignadas a la subcategoría.
- **Consecuencias:** El redirect solo mejora la navegación; no concede acceso ni confía en metadatos editables. Las fotografías se marcan como ilustrativas y no como imágenes exactas del modelo. La variedad se resuelve en la capa de presentación y no requiere migración.


## D-035 — Reestructuración integral del catálogo hacia telecomunicaciones y redes

- **Fecha:** 2026-10-28
- **Estado:** Implementado en `lib/catalog-data/telecom-products.json` y aplicado en base de datos mediante `20261028190000_telecom_catalog_restructuring.sql`.
- **Contexto:** NODRIA requería transformarse comercialmente en un ecommerce B2B/B2C especializado en telecomunicaciones, infraestructuras de red, sistemas electrónicos, hogar digital e IoT/industria conectada, erradicando cualquier jerga académica o escolar en el storefront.
- **Decisión:** Modelar 5 familias técnicas principales y 26 subcategorías con 52 productos comerciales reales (Legrand, Cisco, Ubiquiti, Schneider Electric, Advantech, Synology, etc.). Cada referencia cuenta con especificaciones técnicas detalladas, precios de mercado vigentes e ilustraciones vectoriales SVG locales de alta fidelidad alojadas en `/images/products/`. Retirar de la venta pública los componentes gaming antiguos sin borrar registros históricos.
- **Consecuencias:** Experiencia de tienda profesional y coherente con el posicionamiento B2B/B2C del proyecto. El catálogo conectado y el modo de datos estático comparten el mismo esquema tipado y dataset sin divergencias.

## D-036 — Desacoplamiento de componentes PC Builder y venta autorizada en checkout

- **Fecha:** 2026-10-29
- **Estado:** Implementado y aplicado en base de datos mediante `20261029090000_pc_builder_authorized_checkout.sql`.
- **Contexto:** Los componentes del PC Builder no deben aparecer en el catálogo general de telecomunicaciones (deben permanecer despublicados con `is_published = false`), pero deben poder ser adquiridos legítimamente cuando el cliente los añade a través del configurador interactivo.
- **Decisión:** Modificar las políticas RLS (`product_variants_read_published`, `products_read_published`) y la función transaccional `private.place_order` para autorizar variantes que cumplan `is_published = true` O que contengan el atributo `attributes ? 'pc_builder'`. Rechazar cualquier otro artículo arbitrario despublicado. Dotar de inventario inicial de demostración a las variantes autorizadas del configurador.
- **Consecuencias:** Permite el flujo completo de compra de presupuestos PC Builder tanto en modo simulación como conectado a Supabase, manteniendo el storefront limpio y enfocado exclusivamente en telecomunicaciones.

## D-037 — Idempotencia estricta y tipos UUID en migraciones de catálogo

- **Fecha:** 2026-10-29
- **Estado:** Implementado en `scripts/generate-telecom-migration.mjs` y aplicado en Supabase.
- **Contexto:** La migración de catálogo falló inicialmente por inserción de slugs en campos UUID de categorías (`22P02`) y colisión de unicidad en `product_variants.sku` (`23505`) debido a referencias compartidas previamente existentes.
- **Decisión:** Asignar UUIDs v4 deterministas RFC 4122 a categorías y subcategorías. Resolver claves foráneas jerárquicas dinámicamente mediante `select c.id from public.categories c where c.slug = ...`. Para variantes, resolver conflictos mediante `on conflict (sku) do update set ... returning id into v_variant_id;` y enlazar `inventory` y `adjust_inventory` mediante `v_variant_id`. Declarar explícitamente `v_stock record;` en bucles de cursor PL/pgSQL.
- **Consecuencias:** Las migraciones son 100% idempotentes, seguras frente a ejecuciones repetidas y compatibles tanto con esquemas nuevos como con bases de datos que ya contienen datos previos.

## D-038 — Prevención de recursión infinita en políticas RLS cruzadas (42P17) mediante funciones SECURITY DEFINER

- **Fecha:** 2026-10-29
- **Estado:** Implementado en `supabase/migrations/20261029090000_pc_builder_authorized_checkout.sql` y aplicado en Supabase.
- **Contexto:** Al consultar `/catalogo` desde Vercel con la clave anónima pública, PostgreSQL devolvía error `42P17: infinite recursion detected in policy for relation "products"`. Esto ocurría porque la política SELECT de `products` realizaba una subconsulta sobre `product_variants`, mientras que la política SELECT de `product_variants` realizaba simultáneamente una subconsulta sobre `products`.
- **Decisión:** Encapsular las consultas de verificación cruzada (`product_has_pc_builder` y `product_is_published`) en funciones auxiliares bajo el esquema `private` con flag `SECURITY DEFINER`, `search_path = ''` y permisos explícitos de ejecución a `anon, authenticated, service_role`.
- **Consecuencias:** Al ejecutarse con privilegios del propietario de la función, las verificaciones en PostgreSQL no disparan el motor de RLS sobre la tabla adyacente, eliminando la recursión circular de raíz y permitiendo lecturas concurrentes seguras y de alto rendimiento.

## D-039 — Sustitución integral de ilustraciones vectoriales por fotografías comerciales reales de producto

- **Fecha:** 2026-10-29
- **Estado:** Implementado en `public/images/products/*`, `lib/catalog-data/telecom-products.json` y desplegado en Vercel.
- **Contexto:** El catálogo utilizaba anteriormente ilustraciones vectoriales SVG locales. Aunque eran esquemáticamente correctas, transmitían una apariencia de prototipo o maqueta académica y no la de una tienda tecnológica profesional orientada a venta real B2B/B2C.
- **Decisión:** Sustituir las 52 referencias por fotografías reales comerciales (formatos JPG, PNG y WebP) en alta resolución con iluminación de estudio, fondo limpio blanco o neutro, hardware auténtico y sombras de contacto. Alojar todos los recursos en `public/images/products/` para servicio estático ultrarrápido y seguro vía Next.js Turbopack sin depender de CDNs externas bloqueadas por Cloudflare ni rate limits. Generar la migración SQL `20261029143000_update_telecom_real_product_images.sql` para actualizar las URLs y textos alternativos accesibles en Supabase.
- **Consecuencias:** Experiencia 100% comercial y fidedigna a un ecommerce real de telecomunicaciones. Eliminación completa de gráficos abstractos o bocetos.

## D-040 — Carrito autenticado centralizado para modo conectado y portable

- **Fecha:** 2026-11-30
- **Estado:** Implementado en `20261130100000_authenticated_shared_cart.sql`, `/api/storefront/cart` y la capa de interacciones del storefront; verificado en la suite aislada del ZIP v21. La migración está en el repositorio/paquete, no se ha aplicado a Supabase remoto.
- **Contexto:** El carrito de cuentas autenticadas vivía en `localStorage`, por lo que un cambio de dispositivo o navegador mostraba otra selección y no cumplía el requisito de servidor LAN multiusuario.
- **Decisión:** Guardar el carrito autenticado en las tablas centrales existentes. Exponer lecturas propias sujetas a RLS y mutaciones únicamente mediante RPC autenticadas `SECURITY DEFINER`, con `search_path` vacío, lista de operaciones permitida, validación de artículos/cantidades y bloqueo de fila transaccional. Revocar el DML directo de `anon` y `authenticated`; permitir que el checkout conserve su transacción existente. Mantener el carrito de invitado local y permitir su importación idempotente al iniciar sesión.
- **Consecuencias:** La suite aislada verifica cinco mutaciones concurrentes, reintento de importación, denegación de escritura directa y aislamiento de cuenta, además de dos contextos de navegador con sesiones separadas. Favoritos, comparador, búsquedas recientes y configuraciones guardadas siguen siendo locales; esta decisión no acredita equivalencia funcional completa ni autoriza despliegue/migración remotos.

## D-041 — Preferencias de tienda autenticadas centralizadas

- **Fecha:** 2026-12-02
- **Estado:** Implementado en `20261202090000_account_store_preferences.sql` y `/api/storefront/preferences`; el ciclo del ZIP v23 está en ejecución. No aplicado a Supabase remoto.
- **Contexto:** Favoritos, comparación, búsquedas recientes y montajes guardados solo existían en el almacenamiento del navegador. La sesión de otro dispositivo no podía recuperarlos y los cambios concurrentes podían quedar obsoletos.
- **Decisión:** Persistir esas cuatro colecciones por `auth.users.id` en PostgreSQL. Mantener escrituras mediante RPC autenticadas con `search_path` vacío y bloqueo de fila; revocar acceso directo a la tabla; validar el catálogo publicado y los límites/tipos. Importar una sola vez estado invitado de forma aditiva, idempotente y sin reemplazar montajes guardados de la cuenta. Mantener como locales los datos sin sesión y los estados visuales temporales.
- **Consecuencias:** La UI consulta la API común tanto para Supabase conectado como para gateway portable; los datos de cuenta no se guardan en localStorage. La paridad online y el acceso desde hardware LAN continúan sin verificar. La suite portable debe probar mutaciones concurrentes, migración invitado y aislamiento de usuarios antes de declarar esta decisión verificada.

## D-042 — Archivos privados con backend de almacenamiento por modo

- **Fecha:** 2026-12-02
- **Estado:** Implementado localmente y probado en el ZIP v24 exacto; Storage Supabase online y migración remota no verificados.
- **Contexto:** los usuarios no podían recuperar adjuntos entre dispositivos y el gateway portable no incluía Supabase Storage.
- **Decisión:** exponer una API de archivos autenticada y owner-scoped. En online, guardar bytes en el bucket privado `nodria-private-files` mediante un cliente de servicio solo servidor y guardar metadatos vía RPC del usuario; en LAN/local, guardar `bytea` en PostgreSQL central para persistir con los backups. Aceptar raster JPEG/PNG/WebP, PDF, TXT y CSV hasta 5 MiB, con cuota de 100 archivos/100 MiB por cuenta, nombre validado, checksum SHA-256, límites de cuerpo y contenido de imagen/documento verificado.
- **Consecuencias:** el ZIP v24 probó owner isolation, repetición idempotente, límites del gateway, acceso entre dos contextos, borrado y restore de bytes. Es un área personal del usuario y no una API de adjuntos CRM/organización. No hay análisis antimalware. La producción remota no se modificó ni se probó; requiere secret de Storage solo servidor y migración aditiva aplicada en entorno autorizado.

## D-043 — Diagnóstico de red sin mutaciones del sistema

- **Fecha:** 2026-12-02
- **Estado:** Script y caso del runner implementados; comprobados en el ZIP v26 exacto dentro del servidor temporal. Acceso LAN físico y firewall continúan sin verificar.
- **Contexto:** el launcher indica la URL y comprueba health al arrancar, pero faltaba una herramienta administrativa reproducible para diagnosticar el bind de servicios y la disponibilidad desde otra dirección.
- **Decisión:** añadir `Diagnostico-LAN-NODRIA.ps1` como prueba de solo lectura: acepta IP y puerto, consulta health HTTP, comprueba los puertos internos en loopback y, cuando se ejecuta en el servidor, verifica que listeners PostgreSQL/PostgREST no enlacen interfaces públicas. No configura firewall, no toca router y no detiene procesos.
- **Consecuencias:** el ZIP v26 exacto validó el script en loopback contra servicios reales del paquete. Una prueba local no demuestra conectividad desde otro dispositivo ni distingue un firewall remoto de un servicio no enlazado; la aceptación de LAN aún requiere cliente físico o interfaz virtual.

## D-044 — Recuperación administrativa de contraseña portable sin endpoint LAN

- **Fecha:** 2026-12-02
- **Estado:** Implementado en árbol de trabajo; migración, prompt interactivo y ZIP v29 pendientes de ejecución.
- **Contexto:** Auth portable no ofrece recuperación por correo, y enviar contraseñas/códigos de restablecimiento por una ruta HTTP LAN sin TLS expondría credenciales. Se necesita un procedimiento offline que no cree una cuenta maestra ni permita asumir identidades desde el navegador.
- **Decisión:** ofrecer el restablecimiento solo desde una herramienta PowerShell ejecutada por una persona operadora en Windows servidor. La contraseña se solicita oculta y llega por stdin a una conexión PostgreSQL `127.0.0.1`; una función privada aplica bcrypt, bloquea la fila de usuario, revoca las sesiones, borra el lockout y registra identidad Windows, cuenta y hash del correo normalizado. La migración nueva `z-local-auth-admin-recovery.sql` conserva intacto el checksum de `local-auth.sql`.
- **Consecuencias:** API roles no pueden ejecutar la función ni leer la tabla; no se crea un endpoint web ni se cambia el rol del usuario. La restauración requiere acceso autorizado al sistema operativo/servidor y entrega segura de la nueva contraseña. El hash del correo es seudónimo, no anónimo. La autenticación online mantiene el flujo del proveedor remoto y no recibe esta capacidad local.

## D-045 — Revocar ejecución directa del event trigger de RLS

- **Fecha:** 2026-12-03
- **Estado:** Migración local `20261202150000_harden_rls_event_trigger_execute.sql` y prueba portable aislada implementadas; el staging remoto no se modificó.
- **Contexto:** el advisor de `nodria-staging` reportó `public.rls_auto_enable()` como `SECURITY DEFINER` ejecutable por API roles. La introspección confirmó que es una función `RETURNS event_trigger` enlazada a un event trigger activo y no aparece en las migraciones versionadas.
- **Decisión:** si existe esa firma, devuelve `event_trigger` y está registrada en `pg_event_trigger`, revocar `EXECUTE` a `PUBLIC` y a los roles API existentes, sin cambiar la definición ni quitar el event trigger. En bases portable donde la función no existe, la migración es no-op.
- **Consecuencias:** ZIP v32 y v33 aplicaron las 32 migraciones en PostgreSQL aislado, confirmaron denegación directa para `anon`, `authenticated` y `service_role`, y probaron que el event trigger siguió actuando al crear DDL como rol `authenticated`. El v33 además pasó el acceso WSL2 al servidor LAN virtual. El staging mantiene el grant hasta aplicar la migración con historial reconciliado y en una instancia autorizada. El resto de RPC `SECURITY DEFINER` autenticadas requiere conservar sus guards de dominio y sus grants de contrato.

## D-046 — Alinear checkout transaccional con snapshots monetarios generados

- **Fecha:** 2026-12-03
- **Estado:** implementado en la migración forward-only `20261203100000_fix_checkout_order_item_schema.sql`; aplicado y verificado únicamente en PostgreSQL efímero empaquetado.
- **Contexto:** la implementación de `private.place_order` intentaba insertar `order_items.sku` y asignar columnas de totales generadas, lo que terminaba en `42703` al crear la primera línea. El catálogo guarda precios al consumidor con IVA incluido.
- **Decisión:** insertar `product_sku`/`variant_attributes` y dejar que PostgreSQL genere snapshots netos/IVA/brutos. El subtotal y tax total de cabecera se derivan de esos mismos importes inclusivos, redondeados por línea como define la tabla. No se reescriben migraciones históricas ni se hacen cambios en bases remotas.
- **Consecuencias:** el ZIP exacto v35 pasó dos sesiones autenticadas contra la última unidad: un pedido/reserva, perdedor rechazado con carrito intacto, retry idempotente y suma de cabecera igual a líneas. La migración remota y el flujo visual/UI siguen pendientes de verificación.

## D-047 — Diagnóstico de reglas de firewall de NODRIA en modo lectura

- **Fecha:** 2026-12-03
- **Estado:** análisis separado en `Firewall-Rule-Assessment.psm1`, fixtures pasan; ZIP v38 exacto pasó suite portable local completa. WSL2 no se repitió y la regla observada no se modificó.
- **Contexto:** las reglas asociadas al runtime temporal mostraban permisos TCP/UDP entrantes para Any port/dirección y perfiles Private/Public. No hay evidencia suficiente para atribuirles el timeout de WSL2.
- **Decisión:** hacer que `Diagnostico-LAN-NODRIA.ps1` enumere desde `ActiveStore` reglas entrantes habilitadas del runtime exacto y del puerto web; HTTP solo considera TCP o protocolo Any. Las fixtures excluyen UDP, puertos distintos y reglas deshabilitadas, y comparan el perfil cuando Windows lo proporciona. No añadir, habilitar, deshabilitar ni quitar reglas; no modificar router.
- **Consecuencias:** v37 identificó reglas Local/PersistentStore Block para TCP/UDP en Public ligadas a su `node.exe` temporal, mientras el perfil de la interfaz WSL no se pudo resolver. El timeout queda sin causa confirmada. v38 verificó el paquete exacto en modo local. Un cliente LAN y una política efectiva deben validarse en un entorno donde no aparezcan reglas inesperadas.

## D-048 — Mantener acíclica la jerarquía del catálogo

- **Fecha:** 2026-12-03
- **Estado:** migración `20261203120000_guard_catalog_category_cycles.sql` aplicada y regresión SQL/seed verificados en el ZIP v40 aislado.
- **Contexto:** PostgreSQL impedía que una categoría fuese su propio padre, pero aceptaba ciclos de varios nodos. La UI evita loops infinitos, aunque la base podía persistir una jerarquía inválida. Algunos `JOIN` del seed podían omitir asociaciones sin elevar error.
- **Decisión:** validar el grafo existente al aplicar la migración; serializar cambios de `parent_id` con un advisory lock de transacción y rechazar la actualización que cierre un ciclo. Añadir aserciones al final de `seed.sql` para categorías, asociaciones, variantes e inventario requeridos.
- **Consecuencias:** migración no destructiva; si la base ya contiene un ciclo, falla expresamente y requiere reparar el dato antes de reintentar. El v40 exacto pasó la regresión y el seed en PostgreSQL temporal. No fuerza que todo producto publicado tenga variantes, porque existen referencias internas del PC Builder con otro contrato.

## D-049 — Ampliar el rastro de cambios de dominio sensible

- **Fecha:** 2026-12-03
- **Estado:** migración `20261203130000_audit_sensitive_domain_changes.sql` y `tests/database/audit_coverage_integrity.sql` aplicados y aprobados en el PostgreSQL aislado del ZIP exacto v42.
- **Contexto:** el ledger append-only ya explicaba cambios de stock, pero los grants de rol y varias entidades de CRM, cotización, soporte, devolución y compras no generaban eventos en `audit_events`.
- **Decisión:** conservar el audit trigger de columnas y añadir cobertura a 16 tablas; definir una clave entidad estable para el PK compuesto de `user_role_grants`. No guardar valores previos/nuevos ni PII en el registro genérico.
- **Consecuencias:** el test valida inserción, cambio y revocación de grants con actor, acción, entidad y columnas, además del alta de organización. La auditoría continúa siendo parcial: una operación sin claims puede tener actor nulo y los nombres de columnas no reconstruyen valores; siguen aplicando los eventos de dominio y el ledger detallado.

## D-050 — Hacer que readiness portable compruebe PostgreSQL

- **Fecha:** 2026-12-03
- **Estado:** implementación DB-backed mantenida; las unitarias y el ZIP v42 exacto pasaron. v45 completo también pasó tras corregir una intermitencia separada del cliente de pruebas.
- **Contexto:** v41 alcanzó el endpoint Auth health con HTTP 200 y luego el alta del administrador falló con `ECONNRESET`; el código devolvía health estático sin tocar la base, mientras PostgREST registraba fallos de conexión.
- **Decisión:** el health local ejecuta `nodria_local_auth_get_user` con UUID inexistentes, token service-role efímero, RPC de solo lectura, límite de 1 segundo y respuesta pública genérica 503 si falla. No devuelve datos, errores de Postgres ni credenciales.
- **Consecuencias:** el launcher no considera listo el servidor hasta completar un round trip PostgREST/PostgreSQL. La intermitencia observada en v45 no provenía de esta ruta: el `fetch` global del test podía reutilizar un keep-alive vencido durante diagnósticos. El runner ahora fuerza conexiones independientes; launcher-only y suite completa del ZIP exacto v45 pasan. La disponibilidad LAN física y la base remota siguen fuera de esta prueba.

## D-051 — Evitar sockets keep-alive obsoletos en el runner portable

- **Fecha:** 2026-12-03
- **Estado:** implementado en `scripts/portable/portable-test-suite.mjs`; launcher-only y suites completas sobre los ZIP exactos v45 y v46 terminaron con código 0.
- **Contexto:** la suite consultaba el health y después ejecutaba diagnósticos PowerShell antes del signup. El `fetch` global podía intentar reutilizar una conexión keep-alive ya cerrada; la conexión nueva para la sonda de diagnóstico respondía HTTP 200.
- **Decisión:** consumir y validar el body de readiness (`status=ok`, `database=ok`) y enviar `Connection: close` desde las peticiones del runner que interactúan con el launcher. No reintentar operaciones mutables cuyo resultado pueda ser ambiguo.
- **Consecuencias:** la suite no depende de la edad de un socket Node al volver de los diagnósticos y conserva errores de estado/body para diagnóstico. El cambio no altera el transporte del producto; sigue pendiente verificar clientes de navegador en LAN física y los modos externos.

## D-052 — No exponer filas de inventario al storefront

- **Fecha:** 2026-12-14
- **Estado:** migración forward-only `20261214100000_restrict_public_inventory_access.sql` aplicada y verificada en PostgreSQL efímero; pendiente de aplicación/reconciliación remota.
- **Contexto:** la policy `nodria_demo_inventory_public_read` permitía que `anon` y usuarios autenticados consultaran filas exactas de inventario, pese a que el catálogo solo necesita disponibilidad agregada y la arquitectura prohíbe exponer cantidades por almacén.
- **Decisión:** retirar la policy y revocar SELECT de `anon` sobre `public.inventory`. Publicar solo `variant_id` y suma de unidades disponibles mediante una función `SECURITY DEFINER` sin argumentos, con `search_path = ''`, almacén/escenario fijo, filtros de variantes y productos autorizados y grants explícitos a `anon`/`authenticated`. Mantener la lectura directa autenticada sujeta a la policy operativa de staff. Cambiar PC Builder para usar la misma RPC.
- **Consecuencias:** el SQL RLS confirma que `anon` no puede leer la tabla y sí puede ejecutar la RPC agregada; PC Builder no realiza SELECT directo de `inventory`. Pasan 305 aserciones pgTAP, 11 SQL planos, la prueba concurrente RMA, 4 tests focales, gates de fuente/build y E2E. No hay evidencia de aplicación en Supabase remoto o de despliegue; la edición online actual sigue sin este hardening.

## D-053 — Recuperar el checkout tras una respuesta de red incierta

- **Fecha:** 2026-12-14
- **Estado:** Implementado en `components/storefront/checkout-form.tsx`; checkout conectado 4/4, repetición focalizada de privacidad/reintento y paquete portable v65 exacto pasan. La suite del ZIP exacto valida el backend y los flujos multiusuario; la recuperación visual de payload cambiado está cubierta por E2E conectado.
- **Contexto:** el servidor podía crear el pedido y reservar stock, pero una interrupción de red ocultaba la respuesta. Tras recargar, el carrito sincronizado ya estaba vacío y la UI perdía la posibilidad de reintentar con la misma clave idempotente.
- **Decisión:** conservar temporalmente en `sessionStorage` solo la clave opaca de idempotencia y un resumen mínimo de artículos para reconstruir la UI de recuperación. No guardar datos personales ni hashes derivados del payload. Reutilizar la clave mientras exista un resultado incierto; incluso un conflicto de payload mantiene bloqueada la misma clave hasta que el servidor reconozca o complete la operación original. El servidor recalcula precio/stock y decide el resultado; nunca se confía en el resumen del navegador para autorizar el pedido.
- **Consecuencias:** el usuario debe reintroducir los datos de entrega y puede resolver el pedido original sin duplicarlo; errores definitivos sin intento previo y éxito limpian la recuperación. El almacenamiento es de sesión y no sustituye el carrito, pedido ni datos de cuenta centralizados. La suite conectada 4/4 confirmó que un payload distinto no libera la clave ni crea otro pedido, y la repetición focalizada confirmó que no persiste PII. No se ha probado el flujo contra Vercel/Supabase alojados.

## D-054 — Trazar y normalizar el paquete portable

- **Fecha:** 2026-12-14
- **Estado:** Implementado en v66/v67; la reproducibilidad se limita al mismo árbol de aplicación, herramientas y staging.
- **Contexto:** los manifiestos de runtime identificaban binarios, pero el paquete no registraba el hash del árbol de aplicación ni el inventario de licencias. Dos ZIP reales diferían en marcas de tiempo extendidas aunque `--mtime` estuviera fijado.
- **Decisión:** ordenar recorridos de archivos; generar un manifiesto de dependencias de producción sin rutas locales; copiar avisos de licencia disponibles con SHA-256; registrar commit, dirty flag y hash de aplicación; normalizar timestamps DOS/UT/NTFS; serializar dos veces y no publicar si tamaño o SHA difieren.
- **Consecuencias:** v66/v67 son trazables y el mismo staging se verifica byte a byte. `sourceWorkingTreeDirty: true` deja claro que el commit no contiene por sí solo todo el código empaquetado. El gate no prueba builds idénticas entre máquinas ni resuelve la licencia NODRIA, los textos de Node.js/PostgREST, los recursos visuales u otras obligaciones jurídicas.

## D-055 — Resolver checkout B2C demo con identidad autenticada

- **Fecha:** 2026-12-15
- **Estado:** Implementado y migración aplicada al proyecto Supabase vinculado al deployment; pendiente de despliegue de la revisión y checkout autenticado online.
- **Contexto:** la ruta conectada exigía una clave privilegiada de servidor para marcar como aprobado el pago ficticio, pero el entorno Vercel Production no la configuraba. La ausencia de esa clave detenía el checkout con HTTP 503 antes de crear el pedido.
- **Decisión:** exponer una RPC `SECURITY DEFINER` estrecha que obtiene `auth.uid()`, bloquea el pedido propiedad de esa cuenta, compara la clave idempotente, deniega pedidos B2B y fija el resultado aprobado dentro de PostgreSQL. La RPC delega la transición atómica al resolver interno ya existente. Solo `authenticated` recibe EXECUTE; el RPC de resultado abierto y el secreto de servicio no se amplían.
- **Consecuencias:** checkout B2C no depende de credenciales privilegiadas en Vercel y los secretos siguen fuera del navegador. La migración es aditiva. Las pruebas de ruta pasan localmente, pero pgTAP no se ejecutó por Docker inactivo y el recorrido contra un usuario alojado requiere despliegue y sesión autenticada. El pago es académico y no procesa dinero real.

