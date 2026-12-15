# Arquitectura inicial de NODRIA

**Estado de este documento:** actualización arquitectónica histórica 2026-10-13. Desde 2026-12-12, Vercel `nodria-academico` es el host canónico en `https://nodria-academico.vercel.app`, conectado al repositorio `JeanPvP2025/digitalizacion-proyecto`. El deployment de Production `dpl_8j3av8XsnmeGaT8upD9QCU7nsW8F` está `READY`; la aplicación y búsqueda pública se comprobaron con HTTP 200. El antiguo proyecto Netlify fue eliminado el 2026-12-12; `https://nodria-academico.netlify.app` muestra “Site not found”. El smoke público no certifica Auth real, Storage, escritura de pedidos, RLS remota ni compatibilidad de las migraciones. Ver `STATUS.md` y `PRODUCTION_RUNBOOK.md`.

## Objetivo y restricciones

NODRIA es una empresa tecnológica ficticia para el mercado inicial de España, en español y EUR, con orientación internacional. El producto reúne B2C, B2B y operaciones internas. Debe priorizar un núcleo de funciones conectadas y verificables, evitando que la interfaz prometa workflows inexistentes.

La implementación usa Next.js 16.5.1, React 19.3, TypeScript 5 y Tailwind CSS 4. Es una aplicación Next.js modular con PostgreSQL/Supabase como destino de persistencia. No se proponen microservicios, colas, cachés o motores de búsqueda externos sin una necesidad medida.

## Catálogo propio y checkout simulado — 2026-10-13

El catálogo contiene 64 modelos de referencia, MPN, precios observados, especificaciones y una foto por ficha. El frontend no muestra un vendedor ni ofrece enlaces de compra externos. `lib/catalog-data/verified-reference-products.json` alimenta el catálogo local y las migraciones poblaron el catálogo conectado. Las imágenes esenciales del catálogo y PC Builder están incluidas en `public/`; el acceso sin Internet se comprobó en el runtime portable aislado, no en una máquina físicamente desconectada. Antes de un uso comercial deben revisarse las licencias de los recursos.

Cada variante publicable lleva `attributes.nodria_store.mode = 'academic_demo'`. `get_public_catalog_availability()` devuelve únicamente disponibilidad agregada del almacén activo `NODRIA-DEMO` para variantes demo activas asociadas a productos publicados o componentes PC Builder autorizados. Desde `20261214100000_restrict_public_inventory_access.sql` la función usa `SECURITY DEFINER`, `search_path = ''`, no recibe parámetros y conserva una proyección fija; `anon` no tiene SELECT sobre filas de inventario y los usuarios autenticados solo leen filas operativas bajo RLS de personal. PC Builder obtiene stock mediante esta RPC, nunca consultando la tabla. Otra función agregada consulta reseñas publicadas. La migración `20261013120000_nodria_storefront_checkout.sql` convierte variantes de catálogo elegibles, crea stock de demostración y quita metadatos de vendedor del runtime. Las cantidades no representan existencias comerciales reales. La migración de restricción se probó solo en PostgreSQL efímero; no está aplicada a Supabase remoto.

## Vista de contexto

```mermaid
flowchart LR
  Customer[Cliente B2C] --> Web[Aplicación Next.js]
  Business[Usuario B2B] --> Web
  Staff[Equipo interno] --> Web
  Web --> Server[Server Components y casos de uso del servidor]
  Server --> Auth[Supabase Auth]
  Server --> DB[(PostgreSQL en Supabase)]
  Server --> Storage[Supabase Storage con acceso controlado]
  DB --> RLS[RLS como límite de acceso a filas]
  Server --> DemoPay[Simulador de pago ficticio]
```

El simulador no es una pasarela externa ni procesa dinero. Checkout autentica en servidor, acepta `variantId`, relee catálogo/stock, valida retries por fingerprint antes de mutar la cesta y persiste por RPC. `resolve_my_demo_payment` aprueba solo un pedido B2C de la cuenta autenticada; PostgreSQL deriva el resultado/evento idempotente y aplica la transición atómica sin una clave privilegiada de servidor. La reserva de stock, el pedido, el pago simulado y la cronología se guardan en la base. La emisión B2B valida tenant/stock y deja el pedido pendiente; owner/admin registra después un anticipo demo idempotente con auditoría, y fulfillment consume reservas solo si está pagado. Procurement conecta recepciones con el ledger. Aprobar una devolución crea el reembolso simulado y unidades `pending_inspection`; estas acciones no generan cargos ni transferencias reales. CSS global usa PostCSS Tailwind; `.module.css` usa el procesamiento nativo de Next/Turbopack.

## Límites de dominio

Los límites son módulos de negocio dentro de la misma aplicación y base relacional; no son servicios desplegados de forma independiente. Los contratos de esquema indicados son conceptuales hasta que las migraciones los definan.

| Dominio | Responsabilidad | Relaciones principales |
|---|---|---|
| Identidad y acceso | Perfil asociado a Auth, direcciones, membresías de organización, roles internos y autorización | Auth, clientes, organizaciones, auditoría |
| Catálogo | Marcas, categorías, productos, variantes y atributos técnicos tipados por categoría | Inventario, precio, búsqueda, contenido |
| Descubrimiento | Búsqueda, filtros, ordenación, comparador y recomendaciones | Catálogo; las consultas deben respetar publicación y disponibilidad |
| Comercio | Carritos, promociones, checkout, intentos de pago demo, pedidos y snapshots históricos | Cliente/organización, catálogo, inventario, envíos, devoluciones |
| Clientes | Perfil, direcciones, wishlist, construcciones guardadas, pedidos y preferencias | Identidad, comercio, soporte, reseñas |
| B2B y CRM | Organizaciones, contactos, leads, oportunidades, actividades, condiciones comerciales, presupuestos y lectura comercial de clientes/pedidos | Identidad/membresías, precios, pedidos, actividad y auditoría |
| Inventario y compras | Almacenes, cantidades físicas/reservadas, movimientos, proveedores, órdenes de compra y recepciones | Catálogo, pedidos, devoluciones y operaciones |
| Fulfillment y operaciones | Preparación, expedición, seguimiento, incidencias, devoluciones y RMA | Pedidos, inventario, soporte y timeline operacional |
| Soporte y reputación | Tickets, mensajes, devoluciones atendidas, reseñas, votos y moderación | Clientes, organizaciones, pedidos, productos |
| Contenido | Guías, blog, autores y páginas corporativas/legales ficticias | Catálogo y SEO; sin autoridad sobre datos transaccionales |
| Analítica y auditoría | Vistas derivadas de registros operativos y eventos de acciones privilegiadas | Todos los dominios; acceso interno según rol |

### Contratos de datos importantes

- El catálogo distingue producto y variante vendible cuando haya opciones de compra. Los atributos técnicos deben tener un conjunto consultable por tipo de producto; JSON puede guardar extensiones, no reemplazar indiscriminadamente las relaciones importantes.
- `categories.parent_id` expone la jerarquía en el catálogo de lectura; `getCatalogData()` conserva `parentId` y los IDs de todas las categorías por producto. El campo `Product.category` mantiene la categoría raíz para los consumidores existentes. Facetas por descendencia usan memberships explícitas. El catálogo no expone filas ni cantidades físicas/reservadas por almacén; la RPC pública devuelve únicamente la cantidad agregada disponible para la variante en el almacén demo.
- Históricamente, el dataset de profundidad insertó 84 productos sintéticos y la expansión añadió 32. Esa estrategia fue supersedida el 2026-10-13 por referencias reales; ver D-035 y `20261013070617_verified_product_reference_catalog.sql`.
- El pedido conserva snapshots de descripción/SKU, precios, descuentos, impuestos y direcciones usados al confirmarse. Cambios posteriores en catálogo no reescriben el historial.
- La disponibilidad se deriva de `physical - reserved`; reservar y liberar stock debe actualizarse de forma atómica con la transición de pedido correspondiente. No se mantiene una copia derivada sin una regla verificable.
- Los importes se almacenan como `NUMERIC` en PostgreSQL, con moneda explícita en contratos que deban poder extenderse a otros mercados. No se usan cálculos monetarios con coma flotante binaria.
- Carrito, checkout y precio mostrado no son autoridad final: el servidor vuelve a leer precios, descuentos y stock al confirmar.
- Analytics consulta datos transaccionales o vistas derivadas definidas explícitamente; no se rellenan KPIs con porcentajes elegidos a mano.
- Las migraciones son la fuente reproducible del esquema. Seed solo con entidades ficticias, con política clara de entornos.

## Organización lógica prevista

La implementación debe conservar los límites anteriores en una sola aplicación. Como guía, los componentes de interfaz viven cerca de sus rutas; la lógica de casos de uso, validación y acceso a datos se mantiene en módulos de dominio del servidor. Los módulos no deben importar internamente detalles de otro dominio de forma circular: intercambian contratos explícitos o usan el caso de uso propietario.

Los grupos de rutas previstos son superficies públicas (storefront/contenido), autenticadas de cliente, portal B2B e internas. Son una organización conceptual; la estructura final debe seguir los patrones de Next.js 16 y las guías instaladas en `node_modules/next/dist/docs/`. Server Components son el punto de partida; los Client Components quedan para interacciones que necesitan estado o APIs del navegador. Mutaciones críticas se validan y autorizan en servidor mediante la primitiva adecuada de Next.js.

Las landings públicas de `/marcas`, `/campanas` y `/categorias` se calculan desde `getCatalogData()` en Server Components. Las páginas por slug no guardan una segunda copia del catálogo: las marcas agrupan nombres publicados; una categoría incluye la categoría y sus descendientes según `parentId` y memberships; las selecciones agrupan categorías activas y productos asociados. Sitemap y metadatos reutilizan esas identidades; con catálogo no disponible las rutas presentan error cerrado y no sustituyen datos locales.

### Carrito autenticado multi-dispositivo

El carrito de un usuario autenticado reside en PostgreSQL (`carts`/`cart_items`) tanto con Supabase conectado como con la edición portable. `GET /api/storefront/cart` obtiene el carrito propio; `POST /api/storefront/cart` valida origen, sesión, cuerpo y límite de peticiones antes de invocar `mutate_my_cart`. La función SQL bloquea la fila del carrito durante cada transacción, valida que el artículo siga permitido y serializa altas/actualizaciones simultáneas. La sesión del navegador solo conserva una caché para pintar la UI; al enfocar la página y periódicamente se refresca desde el servidor. El carrito invitado queda local hasta que el usuario inicia sesión y confirma su importación idempotente.

### Preferencias autenticadas multi-dispositivo

La migración `20261202090000_account_store_preferences.sql` centraliza favoritos, comparación, historial reciente de búsqueda y montajes guardados en `user_store_preferences`, cuya clave primaria es `auth.users.id`. La API `/api/storefront/preferences` acepta operaciones estrictas, limita origen, tamaño y frecuencia y llama RPC autenticadas; la tabla no se expone a escrituras/lecturas directas por roles API. La RPC bloquea la fila por usuario para evitar pérdidas en actualizaciones concurrentes. Los favoritos/comparaciones deben referirse a productos publicados. Una importación inicial de estado invitado es aditiva e idempotente y no reemplaza configuraciones existentes de la cuenta. Las preferencias de invitado siguen en el navegador; sesión de cuenta y marcador local no contienen la fuente de verdad.

La suite portable exacta debe acreditar aislamiento y lectura multi-dispositivo antes de marcar esta migración como verificada. La migración está en el repositorio/paquete; no se ha aplicado a Supabase remoto.

### Archivos privados por cuenta

La migración `20261202130000_account_file_storage.sql` crea `account_files`, con claves por usuario, metadatos de tipo/tamaño/SHA-256 y una de dos ubicaciones: bytes `bytea` en PostgreSQL para LAN/local o una clave determinista en el bucket privado `nodria-private-files` para online. La UI `/mi-cuenta/archivos` y las rutas `/api/account/files` y `/api/account/files/[fileId]` comparten validación, autorización y contrato. Solo se aceptan JPEG, PNG, WebP, PDF, TXT y CSV hasta 5 MiB por archivo; la cuota central es 100 archivos y 100 MiB por cuenta. El servicio local queda incluido en los backups PostgreSQL.

En online, el bucket se crea privado y la lectura/escritura se ejecuta con el cliente de servicio únicamente en el servidor; el navegador usa la sesión de usuario y RPC autenticadas para los metadatos. `SUPABASE_SECRET_KEY` o el nombre heredado `SUPABASE_SERVICE_ROLE_KEY` deben mantenerse como secretos de servidor, nunca como `NEXT_PUBLIC_*`. En portable no existe Storage externo: los bytes viven en la base central. Esta implementación es personal por cuenta; no permite adjuntar archivos a entidades de CRM o compartirlos con una organización. Los tipos permitidos no sustituyen análisis antimalware. El ZIP v24 exacto verificó migración, aislamiento entre dos contextos, operaciones CRUD y respaldo/restauración; la ruta online y su migración remota no se han probado.

No se deben duplicar reglas de negocio en componentes cliente, Server Actions, Route Handlers y SQL. La transacción de base de datos debe proteger invariantes concurrentes —por ejemplo, reserva de stock o idempotencia de checkout— cuando una verificación aislada en aplicación no sea suficiente.

## Seguridad prevista y límites actuales

**La migración define controles y tiene gates locales ejecutados; faltan recorrido conectado y cobertura exhaustiva.** El resultado de `tests/integration/postgres-rls.sql` comprueba escenarios seleccionados contra PostgreSQL local; `docs/SECURITY.md` detalla alcance y riesgos restantes.

1. Supabase Auth será responsable de autenticar. La aplicación resolverá el usuario actual en servidor y vinculará su `auth.uid()` a perfiles y membresías persistidas.
2. El registro alojado usa email y contraseña. Para iniciar sesión inmediatamente y no enviar confirmaciones, el operador debe desactivar `Confirm Email` en Supabase; esta configuración remota sigue pendiente de verificación. La UI no ofrece reenvío ni recuperación por correo; las contraseñas olvidadas requieren intervención administrativa. Las cuentas no prueban propiedad de la dirección declarada. `/auth/callback` conserva validación de destino interno para enlaces heredados.
   En la edición portable, ese procedimiento administrativo se ejecuta en el servidor Windows mediante PowerShell y PostgreSQL por loopback: solicita la contraseña oculta, cambia el hash, revoca sesiones y registra el operador. No existe una ruta de recuperación web en el gateway; los roles API no pueden ejecutar la función ni leer su auditoría. La recuperación online y el self-service portable no se declaran disponibles.
3. RLS limitará lecturas y mutaciones por propietario o membresía de organización. Las políticas deben cubrir cada tabla expuesta, incluida la separación entre usuarios de una organización y usuarios de otra.
4. Los permisos de personal se comprobarán en servidor y en las políticas apropiadas. No se confiará en roles editables desde el cliente ni en ocultar enlaces como control de acceso.
5. Cada mutación valida datos con esquemas y vuelve a comprobar el acceso al objeto solicitado para evitar IDOR. Los privilegios elevados requieren autorización explícita y registro de auditoría.
6. La clave pública/anon, si se usa desde el navegador, no sustituye RLS. Una clave service-role, si se demuestra necesaria, permanece únicamente en entorno servidor y nunca se envía al cliente.
7. El bucket privado no concede acceso directo a roles API. Las operaciones online pasan por una ruta servidor autenticada que usa la clave de servicio solo en backend; portable almacena bytes en PostgreSQL y entrega únicamente archivos cuyo `auth.uid()` sea el propietario.
8. El pago demo no recoge ni almacena datos de tarjetas reales. Los estados aprobados, rechazados o temporales son fixtures de simulación y generan un intento y trazabilidad ficticios.
9. No se suben secretos ni datos personales reales al repositorio o a seeds. Preview, desarrollo y producción usan proyectos/credenciales separados.

Las migraciones habilitan RLS/grants, checkout por variante/fingerprint, movimientos y procurement, pedido B2B formal, fulfillment, reembolso e inspección/disposición RMA y reviews. Auth UI/callback/sesión SSR y guards están integrados. El gate local ejercita GoTrue/PostgREST con JWT reales y 78 probes, además de scripts PostgreSQL para RBAC/RLS e inspección RMA. Las rutas públicas remotas tienen smoke check HTTP, pero no se probó sesión/JWT contra la base alojada. Los `.data/` y fixtures son solo demo local. La matriz CRUD no es exhaustiva; no considerar el entorno como tienda real ni declarar Auth/RLS remotas certificadas.

El CRM dispone de rutas de clientes y pedidos con perfiles, líneas históricas, filtros de estados y cronología. `sales_manager` accede solo mediante RPC SQL de lectura acotada: no se amplían grants directos ni policies RLS sobre `orders`, `order_items`, `payment_transactions` o `order_events`. El SQL vive en `20261013100000_crm_customer_orders_workspace.sql`; se debe aplicar a Supabase antes de desplegar el frontend que consume esos RPCs.

## Configuración local y despliegue previsto

### Desarrollo

Requisitos observados: Node.js compatible con Next.js 16 y Corepack/pnpm 10.32.1. Para arrancar el scaffold:

```powershell
corepack enable
pnpm install --frozen-lockfile
pnpm dev
```

Registro histórico al 2026-12-04: Netlify `nodria-academico` era el host observado y su deploy publicado coincidía con el `HEAD` local de entonces. La migración del 2026-12-12 trasladó el host canónico a Vercel; el deployment y sus límites actuales están descritos al inicio de este documento. No se verificaron flujos autenticados ni compatibilidad de esquema Supabase en la observación histórica y no se modificó producción. `.env.example` documenta `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; la configuración server-side de Storage online sigue pendiente de prueba. La base local portable es independiente de Supabase remoto.

Los nombres públicos configurados son `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Nunca se deben poner valores secretos en variables `NEXT_PUBLIC_*`. No inventar valores ni guardar credenciales reales en Git.

### Entornos de entrega

Vercel sirve Next.js en `https://nodria-academico.vercel.app` y mantiene Supabase como base de datos/Auth. El deployment `READY` y la búsqueda pública se verificaron el 2026-12-12; esto no acredita Auth, RLS ni escrituras de negocio. El proyecto Netlify anterior se eliminó y su dominio responde con la página oficial “Site not found”. La política documentada no requiere SMTP y no ofrece recuperación por correo. Nunca resetear ni reconstruir la base remota para facilitar desarrollo.

Vercel Deploy Previews deben usar datos no productivos y credenciales separadas. Los cambios de schema deben desplegarse en orden controlado antes del código que los consume. En esta fase no se autorizan mutaciones de Supabase Production; el procedimiento concreto de migración y rollback debe seguir las herramientas y migraciones presentes en el repositorio.

## Verificación y calidad

Los scripts declaran `pnpm lint`, `pnpm build`, `pnpm test` y `pnpm test:e2e`; typecheck usa `pnpm exec tsc --noEmit`. Al corte del 2026-10-12 pasan 288 tests Vitest, 39 Node, 19 E2E demo/UX, 4 E2E checkout GoTrue/PostgREST, 6 E2E dominios, suites B2B/customer/roles aisladas, 183 aserciones pgTAP y 78 probes HTTP Auth, además de SQL runtime de RLS/role/auth/support/inventory/procurement/fulfillment/RMA inspection. Los checks ejecutados localmente no sustituyen la verificación del catálogo, Auth o RLS en el proyecto Supabase alojado. Un build o una pantalla renderizada no demuestra integridad funcional ni seguridad.
