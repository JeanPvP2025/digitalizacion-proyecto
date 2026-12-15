# Estado del proyecto

## Compra como invitado y acceso desde checkout — 2026-12-15

- Implementados acceso, registro y compra como invitado desde el checkout. Las cuentas conservan el pedido en su historial. Los invitados reciben una referencia y su pedido es visible para ventas en CRM.
- La migración `20261215164120_guest_checkout.sql` se aplicó al proyecto conectado y su versión coincide con el historial remoto. Vercel publicó `fbb9aff` en producción, deployment `dpl_GDcbFBwzByScxeudQ4KWohvADqAN`.
- En el sitio público se verificaron las opciones de invitado, acceso y registro desde un navegador móvil. La comprobación no creó pedidos ni cuentas reales.
- Verificados 392 casos Vitest, 36 Node, TypeScript, ESLint de archivos afectados y la migración con PostgreSQL aislado. La prueba SQL cubre repetición, rechazo de cambios y visibilidad del CRM. Falta validar el flujo completo contra Supabase Auth en un entorno conectado.

## Compra, pedidos y experiencia móvil — 2026-12-15

- Implementados el detalle de pedido del cliente, enlaces desde confirmación e historial y una presentación móvil de los pedidos de CRM. La vista del cliente exige propiedad del pedido.
- La navegación móvil incluye un menú accesible, controles táctiles y mejoras de lectura en catálogo, carrito y formularios.
- El deployment de Vercel comprobado sirve `ba54868`. La revisión actual permanece local y aún no está publicada.
- Vitest 390/390, Node 36/36 y Playwright demo 22/22. Se comprobaron diez rutas del deployment público a 390 px, con acceso redirigido para las áreas privadas.
- Tras añadir el estado de guardado del carrito, los dos recorridos de compra afectados pasaron dos repeticiones cada uno.
- La prueba conectada de cliente y ventas está preparada en `tests/e2e/checkout-connected`. Su ejecución local se bloqueó al no estar disponible el motor Linux de Docker Desktop.

## Corrección de checkout online — 2026-12-15

- **Causa confirmada:** el deployment online servía una revisión que devolvía 503 antes de crear el pedido si faltaba `SUPABASE_SECRET_KEY`/`SUPABASE_SERVICE_ROLE_KEY`. Vercel Production no tiene esa credencial. La comprobación impedía el checkout aunque el usuario estuviera autenticado.
- **Corrección local:** el checkout conectado usa la sesión autenticada y la nueva RPC `public.resolve_my_demo_payment`, que solo permite aprobar el pago ficticio de un pedido B2C propio con la misma clave idempotente. El navegador no elige el resultado ni envía una clave privilegiada. Se retiró el cliente de pago admin que solo usaba este flujo.
- **Base remota:** la migración `20261215120000_authenticated_customer_demo_payment.sql` se aplicó al proyecto Supabase vinculado al deployment. Una consulta de permisos confirmó `search_path` vacío, ejecución concedida a `authenticated` y denegada a `anon`/`service_role`. No se consultaron ni alteraron filas de pedidos.
- **Pruebas locales:** test focalizado checkout 21/21; suite Vitest/Node completa (390 Vitest y 36 Node); TypeScript, ESLint y build Next.js 16.5.1 (42 rutas) pasan; `pnpm audit --prod --registry=https://registry.npmjs.org` sin avisos conocidos. El SQL test pgTAP contiene 50 aserciones, incluido rechazo de clave idempotente ajena. No pudo ejecutarse localmente porque Docker Desktop no tenía activo el engine.
- **Pendiente para darlo por resuelto online:** publicar la revisión y completar checkout autenticado real de demo sin datos de tarjeta. Hasta entonces, el código corregido aún no está sirviéndose en producción y el flujo alojado no se considera verificado.

## Candidato Windows verificado — 15 de diciembre de 2026

La revisión `a198c0f` superó los [gates de calidad](https://github.com/JeanPvP2025/digitalizacion-proyecto/actions/runs/49540760771) y la [suite Windows del ZIP exacto](https://github.com/JeanPvP2025/digitalizacion-proyecto/actions/runs/49540761543). Se verificaron instalación, arranque y parada como LocalService, restauración, persistencia y flujos autenticados locales. El ZIP de esa ejecución mide 195.432.187 bytes y su SHA-256 es `656f463a658f5cb5be7218eb2a8b982231d0a663c5189f4106132966f09c7307`.

El servicio requiere una carpeta local de ámbito de máquina, como `C:\ProgramData\NODRIA`. La preview de Vercel está lista y la búsqueda pública respondió desde Supabase. Producción conserva la versión anterior. Faltan la reconciliación y prueba de migraciones remotas con backup restaurable, la credencial privada de servidor y los flujos conectados autenticados. La LAN física y el aislamiento de Internet a nivel del sistema siguen pendientes. No se declara preparado para producción.

## Candidato de diciembre de 2026

La calidad y la seguridad del runner Windows pasaron en `8a94965`. La compilación y el empaquetado Windows llegaron a la suite exacta, que falló porque Chromium no estaba instalado. El workflow instala ahora Chromium antes de esa suite. La preview de Vercel respondió 200 en cinco rutas a 390, 768 y 1440 píxeles, sin desbordamiento ni errores de página. Se detectaron ocho fotos externas del configurador que ya tenían copia local. Catálogo, configurador y carrito resuelven esas fotos a sus archivos incluidos. La base conectada aún carece de las tablas nuevas y no se ha modificado. La nueva revisión requiere CI y preview propios.

## v78: suite local aprobada; WSL2 bloqueado — 2026-12-14

- Primer CI del PR: calidad y portable fallaron en `pnpm install --frozen-lockfile` con “expected a single document ... but found more”, aunque el lockfile comprometido contiene un solo documento. El mensaje coincide con el defecto reportado para `pnpm/action-setup@v6`; la alteración intermedia del archivo aún no quedó capturada en logs. Se fijó la release firmada v5.0.0 y se añadió verificación de versión y checksum antes/después del setup. En la repetición, TypeScript encontró `PageProps` no generado antes de `tsc`; ambos workflows ahora ejecutan `next typegen` primero. El build portable falló después en el `install --offline` del workspace temporal al no resolver un tarball disponible en el store del checkout. El builder ahora fija ese store explícitamente; la compilación aislada completa terminó localmente con código 0 (395 paquetes, build standalone, 42 rutas), al igual que `next typegen` y `tsc`. El CI de la revisión actual aún está pendiente.
- TypeScript, ESLint, `pnpm test` (52/52 archivos Vitest, 389/389 casos y 35/35 pruebas Node), `pnpm audit` completo, `pnpm build` Next.js 16.5.1 (42 rutas), Playwright demo (19/19), parseo PowerShell (13 scripts), sintaxis Node (19 scripts), fixture firewall y `git diff --check` pasaron en esta revisión. Playwright volvió a mostrar `caret-color: transparent` en el formulario B2B; no se encontró esa regla en el código de ejecución y su origen sigue sin atribuirse. Git avisó sobre conversiones LF/CRLF en archivos preexistentes.
- ZIP exacto v78: 195.235.511 bytes; SHA-256 `13eb822dd94baab40a0b6a9855485d6b52a4d801aecd7e6a100dad97dda53753`. Las pruebas locales exactas pasaron DB/RLS/Auth/RBAC, estado compartido, checkout concurrente, persistencia, backup/restauración y lifecycle. La ejecución WSL2 terminó con código 1 por timeout HTTPS al descargar `/` (`curl 28`); ActiveStore confirmó una regla `Block` TCP local para el Caddy de esa extracción. Informe exacto: `dist/NODRIA-Portable-LAN-20261214-v78-VERIFICATION.md` y `docs/portable/VERIFICATION-v78.md`.
- ZIP v77 anterior (195.233.277 bytes; SHA-256 `eb263ecc70bacf31130346c3fa57bfd5fba0f7ae0a0ddf5112956b45a66c1326`) sí pasó el flujo WSL2 virtual: HTTPS, storefront/asset, alta/autenticación de administrador y rechazo cross-origin. WSL2 no equivale a LAN física. No se modificó ninguna regla firewall.
- La lectura de solo lectura de `ActiveStore` mostró reglas `Block` TCP/UDP vinculadas al Caddy extraído, cualquier puerto/origen y perfiles `Private, Public`; el perfil de la interfaz WSL no se pudo resolver. No se modificó el firewall. El configurador portable ahora detecta conflictos TCP `Block` antes de crear un `Allow`, conserva las reglas existentes y el manual indica revisión administrativa explícita.
- El runner v74 fue interrumpido después de 39 minutos sin progreso observable. El informe `docs/portable/VERIFICATION-v74.md` conserva ese resultado incompleto y su causa: parseo regional de marcas ISO-8601 en `Stop-NODRIA.ps1`; el fix fue verificado en v75.
- La ejecución v77 informó una regla `Allow` TCP de Caddy más amplia; la ejecución v78 confirmó además un `Block` TCP coincidente para la ruta exacta extraída. No se modificaron firewall/router, Vercel/Supabase ni bases remotas. El ZIP v78 incluye el informe v77; su reporte v78 acompaña el ZIP como archivo detached. Auth/Storage online, schema remoto, CI Windows SCM, LAN física, red sin Internet, cargas y flujos conectados siguen pendientes; no listo para producción.

## Incidente de pruebas portable v71–v73 — 2026-12-14

- v71–v73 se conservaron. Cada paquete exacto reveló y dejó evidencia de una aserción frágil distinta en la misma ruta de diagnóstico; v74 incluye los registros de fallo y la corrección del runner.
- La v73 sí verificó restauración de bytes/hash, retención de datos anteriores, reinicio/parada y HTTPS local con CA/hostname válidos; su aserción WSL falló antes de probar el cliente Ubuntu. No se alteró firewall/router.

## Repaquete exacto v70 — 2026-12-14

- ZIP exacto: 176.826.528 bytes; SHA-256 `6dc1be7d44ded25b2621dba7123035119082acc14769904e7b9183e3ed28832e`; informe detached y sidecar en `dist/`.
- Suite completa del ZIP exacto pasó en Windows aislado y WSL2: 36 migraciones, RLS en 43 tablas, Auth/roles, estado compartido/aislamiento, checkout concurrente e idempotente, persistencia, backup/restore y lifecycle. WSL2 llegó a `172.30.64.1:53763`; servicios DB solo loopback.
- El cliente virtual v69 expiró dos veces; v70 pasó sin cambios de firewall/red. Es evidencia variable en el mismo host, no aceptación física.
- La aplicación empaquetada no cambió respecto a v66; se reutilizó el hash del árbol. Gates generales no se reejecutaron. Worktree con 147 cambios, sin commit/push/deploy; Vercel sigue en revisión anterior. No listo para producción.

## Repaquete exacto v69 — 2026-12-14

- ZIP exacto `dist/NODRIA-Portable-LAN-20261214-v69.zip`: 176.822.762 bytes; SHA-256 `e40f2d50d07f4c5e4855ec14362d29fe5cb8d5b699eb6d2fa796bfa4de269ecb`.
- Suite local del ZIP exacto pasó. Las dos ejecuciones WSL2 fallaron en la conexión TCP al host; no se atribuye sin evidencia concluyente a firewall/HNS/WSL. v68 sí tuvo un smoke virtual WSL2 correcto; no prueba conexión física ni vuelve estable el resultado v69.
- El ZIP conserva los informes v66-v68, cierra enlaces internos del Markdown y no modifica la app (mismo hash del árbol). El informe detached v69 y sidecar describen los dos resultados.
- El árbol Git sigue sucio (147 entradas reportadas), no hay commit/push/deploy y Vercel continúa en la revisión anterior. No preparado para producción; consultar `RELEASE_READINESS.md`.

## Repaquete exacto v68 — 2026-12-14

- ZIP exacto `dist/NODRIA-Portable-LAN-20261214-v68.zip`: 176.819.490 bytes; SHA-256 `80731dbeefa0be09676473ca2f62a4b6c7e02c4e814a8d7501d77279689c9973`; informe y sidecar junto al artefacto.
- Suite de extracción exacta pasó con código 0. Incluyó 36 migraciones, RLS en 43 tablas, Auth/roles, datos compartidos y aislamiento, checkout de última unidad concurrente/idempotente, persistencia, backup/restore, lifecycle y conexión cliente WSL2 por interfaz virtual.
- v68 repara rutas de informes internos y no cambia el hash de la aplicación. TypeScript, ESLint, Vitest/Node, build online y audit no se reejecutaron en este ciclo documental.
- Estado general: no preparado para producción; permanecen pendientes las validaciones remotas, HTTPS/offline, Windows limpio/CI, LAN física, servicio/actualización, carga, paridad completa y licenciamiento detallados en `RELEASE_READINESS.md`.

## Repaquete exacto v67 — 2026-12-14

- El ZIP v67 exacto mide 176.813.428 bytes, SHA-256 `9ece0c1df357b7c8b1ccd3367714635445eda3be5f424bc1de40fe6d6191e514`; sidecar y reporte detached están en `dist/`.
- Es un repaquete documental del mismo árbol de aplicación probado en v66 (`939921b74d271a4ab02de792fa9c82e88f69df4451dfdb9c5a277d396f50c57c`). La suite del ZIP exacto volvió a pasar (código 0) en Windows aislado y cliente Ubuntu WSL2 por IP `172.30.64.1:60979`.
- El v67 conserva la documentación de límites y el informe v66 dentro del ZIP. No cambia la aplicación, no se desplegó, no hubo escrituras remotas y no se tocó firewall/router.
- Estado general: no preparado para producción por bloqueos de validación remota, HTTPS/offline, Windows limpio/servicio/actualización, aceptación LAN física, carga y licenciamiento.

## Entrega portable trazable v66 — 2026-12-14

- Build `.next-portable-v66`: Next.js 16.5.1, TypeScript y 42 rutas; workspace aislado sin `.env`.
- ZIP exacto `dist/NODRIA-Portable-LAN-20261214-v66.zip`: 176.809.134 bytes; SHA-256 `0ddef05c0b165645a990b2c3a0740b9a2e6cb362d7cc705b56001aafbfaed4a0`. La suite extrajo y probó ese archivo exacto en Windows y mediante cliente Ubuntu WSL2 (`172.30.66.211` → `172.30.64.1:59065`); código 0 en ambas comprobaciones del recorrido integrado.
- El empaquetador registra commit `b44de1c`, dirty=true, hash del árbol de aplicación, 80 dependencias de producción y avisos de licencia localizados. Comprobó que dos serializaciones del mismo staging producen idéntico tamaño/SHA. Los manifiestos no incluyen rutas locales.
- Gates repetidos: 52/52 archivos y 389/389 Vitest + 34/34 Node; TypeScript, ESLint y audit de producción con código 0. No se modificaron producción, Supabase/Vercel, firewall ni router.
- No está listo para producción: siguen pendientes licencia y notices completos, Auth/RLS/Storage online, compatibilidad del esquema remoto, HTTPS LAN, Windows limpio/servicio/actualización, offline real con egress bloqueado, cliente físico y carga 1/5/10/25/50.

## Revalidación de checkout y entrega portable — 2026-12-14

- La entrega documental v65 usa la build de aplicación `.next-portable-v64` ya verificada; su ZIP exacto pasó suite local y WSL2. Tamaño 176.664.572 bytes; SHA-256 `f78d589adea5fb5804d13023a0e68c1b5cf1a0966b7909e41708ff70b187e67f`. No cambia el runtime ni el código de aplicación frente a v64.
- Checkout: añadida recuperación tras resultado incierto con clave idempotente reutilizable y un resumen de artículos en `sessionStorage`; no se persisten datos personales ni hashes derivados. La regresión conectada verifica conflicto con datos distintos, conservación de clave y un solo pedido al reintentar.
- Gates repetidos sobre el árbol actual: instalación frozen; TypeScript y ESLint pasan; 52 archivos/389 Vitest + 28 Node; E2E demo 19/19; build web 42 rutas; audit completo de dependencias sin advisories conocidos.
- Suites en bases Supabase efímeras: dominios conectados 6/6, checkout conectado 4/4, B2B formal 1/1, roles 1/1 y cliente/B2B 1/1. Ninguna apuntó a la DB compartida o remota; los proyectos temporales se limpiaron.
- ZIP v64 exacto probado localmente y con cliente Ubuntu WSL2: 176.663.832 bytes; SHA-256 `9a915b6c22f1530bfca944ed7cead80ef52774e27b1761b42eabe599625199c9`. Ambas suites terminaron con código 0. v63 queda como referencia histórica anterior a la mejora de recuperación de checkout.
- El smoke WSL2 recorrió storefront, un asset local y Auth health a través de `172.30.64.1:57815`; PostgreSQL/PostgREST quedaron en loopback. La suite exacta validó 36 migraciones, 43 tablas RLS, Auth/roles/lockout, archivos/preferencias/carrito compartidos, aislamiento, checkout concurrente/idempotente, persistencia, backup/restore y ciclo Windows. Informe: `dist/NODRIA-Portable-LAN-20261214-v64-VERIFICATION.md`.
- Smoke GET online: seis rutas públicas HTTP 200; `/api/search?q=pc` devolvió Supabase y 4 resultados. Es el deployment anterior (`b44de1c`), sin validación autenticada y sin cambios remotos.
- No está preparado para producción: siguen pendientes esquema/migraciones/Auth/RLS/Storage online, HTTPS local, Internet bloqueado, Windows limpio/servicio, cliente físico y carga. La aceptación física se mantiene explícitamente pendiente.

## Verificación complementaria de seguridad y flujos SQL — 2026-12-14

- Hallazgo corregido en `20261214100000_restrict_public_inventory_access.sql`: una policy de `public.inventory` permitía a `anon` leer `on_hand`/`reserved` por fila. Se retiró esa policy y el grant anónimo; el storefront usa ahora solo la RPC agregada y el acceso de personal autenticado conserva su RLS. El configurador dejó de consultar la tabla directa.
- PostgreSQL efímero `nodria-qa-fad25ede`: reset limpio, 36 migraciones y seed. DB lint de `public,private`: sin errores de esquema; CLI avisó que dos opciones `auth.email.*.enable_signup` están obsoletas.
- pgTAP: 8 archivos/305 aserciones aprobados. SQL plano: 11/11 aprobados, incluidos RLS, escalada de roles, inventario, procurement, RBAC, aislamiento de objetos y RMA. Prueba RMA concurrente: dos conexiones PostgreSQL reales vía `dblink`; una aprobación y un replay idempotente, sin duplicar reembolso/timeline; fixtures eliminados.
- Gates de fuente: TypeScript, ESLint, `pnpm test` (52 archivos/388 Vitest y 28 Node), `pnpm build` (Next.js 16.5.1, 42 rutas), `pnpm test:e2e` (19/19, 4,5 min) y `pnpm audit --prod` (sin vulnerabilidades conocidas) terminaron con código 0. Persisten warnings `NO_COLOR`/`FORCE_COLOR` y el mismatch de hidratación `caret-color: transparent`, sin origen atribuido.
- El cambio y sus pruebas permanecen en el árbol local sin commit/push. No se aplicó la migración a Supabase remoto, no se desplegó Vercel y no se escribieron datos alojados. ZIP v60 (`dist/NODRIA-Portable-LAN-20261214-v60.zip`) y repaquete documental v61 pasaron `pnpm portable:test` sobre su extracción exacta. La suite v61 aplicó las 36 migraciones, comprobó RLS en 43 tablas, recursos/assets, Auth/roles, preferencias y archivos compartidos, checkout concurrente, persistencia, backup/restauración y lifecycle Windows. v61 pesa 176.659.032 bytes; SHA-256 `ccdce496fa6116068f0640f4b394cfcec98040e1a11c6cdf3ca7cee5d24c6518`. Informe detached: `dist/NODRIA-Portable-LAN-20261214-v61-VERIFICATION.md`.
- Se actualizó `docs/FUNCTIONAL_PARITY_MATRIX.md` con evidencia v61 y SQL aislado, usando solo los seis estados permitidos; el registro de v21 en `docs/LAN_MODE_EXECUTION.md` quedó marcado explícitamente como histórico. El sidecar SHA-256 del ZIP se generó y coincide con el artefacto.
- El ZIP v62 es un repaquete documental desde la build de aplicación probada v60/v61; el resultado y SHA-256 del ZIP v62 exacto se registran en el informe de verificación que acompaña al artefacto.
- Esto no cierra aceptación de producción: Auth/RLS/Storage online, compatibilidad del esquema remoto, LAN física, offline con Internet bloqueado, HTTPS local, Windows limpio/servicio y carga de 1/5/10/25/50 usuarios siguen pendientes.

## Ejecución complementaria de verificación — 2026-12-12

- Gates actuales: instalación congelada, TypeScript, ESLint, 52 archivos/388 pruebas Vitest + 28 pruebas Node y auditoría npm oficial pasan. Build portable Next.js 16.5.1 generó 42 rutas. El ZIP v55 es la referencia de la suite portable previa; el artefacto versionado de esta entrega y su prueba exacta se identifican junto con su SHA-256 en el registro final.
- Vercel sigue sirviendo el commit `b44de1c632a3bd15688e87a9fe49ed850d3afe8c`; la verificación pública GET devolvió 200 en `/`, `/catalogo` y `/api/search?q=pc` (4 resultados desde Supabase). Los cambios locales no se desplegaron.
- Supabase remoto no tiene historial de migraciones registrado. La inspección de esquema encontró que faltan `user_store_preferences` y `account_files`; no se aplicó SQL nuevo ni se escribieron filas. Reconciliar esquema/backup antes de publicar código que use esas tablas.
- Se conserva la modificación ACL previa a `public.rls_auto_enable()` que revoca EXECUTE directo a roles API sin retirar el trigger. No se hizo otra modificación remota en esta ejecución.
- Security Advisor remoto: cero críticos; permanece el aviso de protección de contraseñas filtradas desactivada, disponible solo desde plan Pro según la documentación de Supabase. Se revisó el origen de los 13 avisos de RPC `SECURITY DEFINER`; las funciones consultadas mantienen `search_path` vacío y las guardas internas documentadas en [RELEASE_READINESS.md](RELEASE_READINESS.md). No se revocaron RPC de negocio sin una prueba completa de autorización.
- Los runners de límites Auth/RLS, checkout conectado, dominios conectados y bootstrap de roles rechazan el checkout normal y exigen una copia bajo `%TEMP%` con `project_id` QA único; sus fixtures derivan el contenedor de ese id. La guarda unitaria pasó 3/3 y los cuatro scripts rechazaron el checkout actual antes de llamar a Docker/API. La batería conectada no se ejecutó por falta de Docker.
- El SQL de concurrencia RMA ya no borra filas preexistentes con IDs de fixture fijos: comprueba colisiones y exige la variable de seguridad `NODRIA_TEST_SANDBOX=on`. La SQL no se ejecutó, por falta de PostgreSQL aislado.
- El ZIP local no certifica Windows limpio, conexión desde dispositivo físico, Internet bloqueado, HTTPS local, pruebas autenticadas online, carga 1/5/10/25/50 ni todos los flujos B2B/CRM. NODRIA aún no está listo para producción.

## Hosting Vercel verificado — 2026-12-12

- El proyecto de Vercel `nodria-academico` (`prj_9jVCdgXgPYwHvgKDBRGQeojt6nld`) está en la cuenta `lopezjuarezespacio`, equipo `prueba`, enlazado a `JeanPvP2025/digitalizacion-proyecto`; alias canónico: `https://nodria-academico.vercel.app`.
- Se corrigió `NEXT_PUBLIC_SITE_URL` de producción al alias canónico y se volvió a desplegar la misma revisión de `main`: `dpl_8j3av8XsnmeGaT8upD9QCU7nsW8F`, commit `b44de1c632a3bd15688e87a9fe49ed850d3afe8c`, estado `READY`, destino `production`. La búsqueda dejó de devolver 503 al reconstruir con las variables Supabase presentes.
- Verificación pública de solo lectura el 2026-12-12: `/`, `/catalogo`, `/acceso`, `/configurador`, `/checkout`, `/empresas`, `/api/search?q=pc`, `/robots.txt` y `/sitemap.xml` respondieron HTTP 200. Search devolvió `source=supabase`, `total=4`; las páginas mostraron el título NODRIA esperado. No se crearon cuentas, pedidos ni datos.
- El sitio `nodria-academico` de Netlify se eliminó desde la sesión autenticada del propietario el 2026-12-12. La lista de proyectos del equipo ya no lo muestra y `https://nodria-academico.netlify.app` responde con la página oficial “Site not found”. No quedan archivos de configuración de Netlify en el repositorio.
- No se modificó Supabase ni se aplicó SQL. Esto acredita despliegue, rutas públicas y consulta pública de catálogo en Vercel; **no** acredita login real, roles, RLS, checkout autenticado, Storage ni compatibilidad completa del esquema online.
- La revisión local continúa sin commit ni push. El código publicado es el commit `b44de1c`; las modificaciones locales de la edición portable no están incluidas en Vercel. Se mantiene la decisión de no enviar código que requiera migraciones no verificadas en la base remota.

## Paquete portable v52 — 2026-12-12

- ZIP exacto canónico: `dist/NODRIA-Portable-LAN-20261212-v52.zip`, 178.920.695 bytes, SHA-256 `67dd0eb8b9681548ee2409717b2be628ad09ada80e5851ac45bd12fe7b58bb11`.
- Se regeneró desde `.next-portable-v49` para incluir el registro actualizado de Netlify retirado y el test report de v51; aplicación, build y runtimes son los mismos que la v51. No hubo cambios de código posteriores al build v49. El empaquetador verificó hashes/procedencia de Node.js 24.22.3, PostgreSQL 16.16 y PostgREST 16.6.
- `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261212-v52.zip` terminó con código 0 sobre una extracción temporal nueva del ZIP exacto. Aplicó las 35 migraciones en PostgreSQL efímero; comprobó RLS en 43 tablas, auth/sesiones/aislamiento, datos compartidos, checkout concurrente e idempotente, persistencia, backup/restauración y lifecycle Windows.
- Las pruebas exactas de v51 y v52 pasan. Ambas suites no certifican Windows limpio, dispositivo físico en LAN, bloqueo de Internet, HTTPS local ni flujos autenticados en Vercel.

## Paquete portable anterior v51 — registro histórico — 2026-12-12

- ZIP exacto: `dist/NODRIA-Portable-LAN-20261212-v51.zip`, 178.919.980 bytes, SHA-256 `cd2a6f7372fd059287ccec3a6b8be283afc03b1cf6b2b7f64d98f35c6fb0076b`.
- Se generó desde el build portable aislado `.next-portable-v49`; no hubo cambios de código después de ese build, solo cierre de hosting y documentación. El empaquetador verificó hashes y procedencia de Node.js 24.22.3, PostgreSQL 16.16 y PostgREST 16.6.
- `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261212-v51.zip` terminó con código 0 sobre una extracción temporal nueva del ZIP exacto. Aplicó las 35 migraciones en PostgreSQL efímero; comprobó RLS en 43 tablas, auth/sesiones/aislamiento, datos compartidos, checkout concurrente e idempotente, persistencia, backup/restauración y lifecycle Windows.
- La verificación exacta del ZIP no certifica Windows limpio, dispositivo físico en LAN, bloqueo de Internet, HTTPS local ni flujos autenticados en Vercel.

## Paquete portable anterior v50 — registro histórico — 2026-12-12

- ZIP exacto: `dist/NODRIA-Portable-LAN-20261212-v50.zip`, 178.919.009 bytes, SHA-256 `edd46d97b4e7612e5430f638b36afb4beb82739cc63890761523067f4db96284`.
- Se reutilizó el build portable aislado `.next-portable-v49` porque desde ese build solo se editaron documentos de hosting; el empaquetador volvió a validar la procedencia y hashes de Node.js 24.22.3, PostgreSQL 16.16 y PostgREST 16.6.
- `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261212-v50.zip` terminó con código 0 sobre una extracción temporal nueva del ZIP exacto. Aplicó las 35 migraciones en PostgreSQL efímero, comprobó RLS en 43 tablas, Auth/RBAC/sesiones y aislamiento, archivos/preferencias/carrito entre dos contextos, checkout concurrente e idempotente, persistencia, backup/restore y launch/restart/stop Windows.
- La suite representa clientes LAN en el mismo host aislado; **no** es evidencia de otro dispositivo físico, Windows limpio, Internet bloqueado, HTTPS local ni pruebas autenticadas en Vercel.

## Inicio de migración de hosting (registro histórico del estado previo a la migración) — 2026-12-12

- Vercel project `nodria-academico`, owner account `lopezjuarezespacio`, team `prueba` (`team_wNCHJ9eFFPGUOttkiS0NlKF1`), linked to `JeanPvP2025/digitalizacion-proyecto`; project id `prj_9jVCdgXgPYwHvgKDBRGQeojt6nld`.
- A protected preview build from `main` is running as deployment `dpl_3e9ioTqLprzPE9xBVraY5ufFoe83`, commit `b44de1c632a3bd15688e87a9fe49ed850d3afe8c`. Vercel env contains Supabase URL/publishable key and `DEMO_MODE=false`; no privileged Supabase secret was copied.
- Netlify remains the public host. Vercel SSO protection is enabled; its preview is not an unauthenticated public acceptance test. Do not remove protection or change public aliases until the preview is verified and the public-access approach is agreed.
- No production database writes were made. The connected Supabase project remains `nodria-staging`; catalog searches on Netlify returned 503. Vercel migration is not complete until API/search and authenticated paths work without production schema mutations.

## Verificación de entrega v49 — 2026-12-12

- `pnpm test`: 51 archivos y 385 casos Vitest aprobados; 28 pruebas Node aprobadas. `pnpm lint`, `pnpm exec tsc --noEmit --incremental false` y `pnpm audit --prod --audit-level moderate --registry=https://registry.npmjs.org/` terminaron con código 0; npm no reportó vulnerabilidades conocidas. Persisten warnings `MODULE_TYPELESS_PACKAGE_JSON` en `lib/quotes/submit.ts` y `lib/commerce/cart.ts`.
- Build portable v49 compiló con Next.js 16.4.6, TypeScript y 42 rutas. ZIP `dist/NODRIA-Portable-LAN-20261212-v49.zip`: 178.917.256 bytes, SHA-256 `410755216ab74c4079497c0ab242318848b9af4c5139a76536c63ce279c945b7`. La suite ejecutada sobre el ZIP exacto, recién extraído, pasó 35 migraciones, 43 tablas RLS, auth/aislamiento, estado compartido, checkout concurrente/idempotente, persistencia, backup/restauración y lifecycle Windows.
- Smoke de solo lectura sobre Netlify el 2026-12-12: `/`, `/catalogo`, `/acceso` y `/configurador` devolvieron HTTP 200; `/api/search?q=pc` devolvió HTTP 503 con error genérico de catálogo. Los logs de borde confirman invocación del handler de Next y 503, sin stack trace disponible.
- La URL configurada en Netlify apunta al proyecto Supabase `ypnhdxpejcbcyjiosrhf` (`nodria-staging`). Las herramientas de administración listan 0 migraciones; consulta SQL de solo lectura encontró 242 productos, 57 categorías, 242 variantes, 2 almacenes, 306 filas de inventario y los dos RPC públicos. Aún no se ha aislado qué consulta falla bajo la clave publicable. No se mutó Supabase.
- **Estado al generar v49:** el 503 bloqueaba publicación porque su causa no estaba aislada. El 2026-12-12 se corrigió la configuración del deployment Vercel y la búsqueda pública pasó a HTTP 200; el estado actual y sus límites se registran en «Hosting Vercel verificado». La restricción de no mutar Supabase remoto sigue vigente y las migraciones locales nuevas no están certificadas contra ese esquema.

## Hosting observado antes de la migración — registro histórico 2026-12-12

- Netlify site `nodria-academico`, production branch `main`, URL `https://nodria-academico.netlify.app`. Netlify reports production deploy `6b0ae074b9564677105bbd8d` as `ready`, published from commit `b44de1c632a3bd15688e87a9fe49ed850d3afe8c`; local `HEAD` matches that commit.
- Finding the correct hosting project resolves the earlier Vercel access blocker. A Ready deploy does not verify authenticated workflows, Supabase schema compatibility, Storage, or business writes. No production database changes were made.
- At that time, the working tree contained uncommitted modifications; the later portable v50 is recorded above. The online-host facts below are the migration baseline, not the current canonical host.
- Remaining release gates: authenticated online and remote-schema verification, physical LAN/offline/HTTPS/clean-Windows acceptance, and review/publication of the local dirty source. Production SQL remains out of scope.

## Build online aislado y v47 exacto — 2026-12-03

- **Build online:** `pnpm build` terminó con código 0 en la copia E2E aislada, con `NODRIA_PORTABLE_RUNTIME` ausente, `DEMO_MODE=true`, URL/clave pública de Supabase vacías y telemetría desactivada. Next.js 16.4.6 compiló, TypeScript pasó y se generaron 42 rutas. No se cargó `.env`.
- **Límite del build:** confirma compilación de Next en configuración no portable; no prueba Auth conectado, callbacks reales, Storage remoto, variables del deployment ni integración con Supabase/Vercel. El sitio público sigue en HTTP 404 y el proyecto Vercel correcto no es visible.
- **ZIP v47:** `dist/NODRIA-Portable-LAN-20261203-v47.zip`, 178.915.892 bytes; SHA-256 `f1eff65c7ad05c9264c17d21add7ff15e7310b69a18375b8bd5d85a408ca271e`. Es un repaquete documental del build portable v46; v21–v46 se conservaron.
- **Suite exacta v47:** `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261203-v47.zip` terminó con código 0 en extracción temporal nueva: 35 migraciones, 43 tablas RLS, Auth/aislamiento, estado compartido, checkout concurrente, seed, persistencia, backup/restauración y lifecycle Windows.
- **Estado global:** ambos builds locales pasan; el modo online autenticado y los criterios LAN físico/offline/HTTPS/Windows limpio siguen sin verificar. No declarar producción.

## Build y paquete portable v46 verificados — 2026-12-03

- **Build aislado actual:** `NODRIA_PORTABLE_BUILD_DIR=.next-portable-v46 pnpm portable:build` instaló 394 paquetes desde la caché offline; Next.js 16.4.6 compiló, TypeScript pasó y se generaron 42 rutas. El build excluyó archivos `.env` y no modificó `.next` ni el `tsconfig.json` del repositorio.
- **ZIP v46:** `dist/NODRIA-Portable-LAN-20261203-v46.zip`, 178.914.929 bytes; SHA-256 `d9309dca2aed1d30f2e06939076bb80d0f1d49cc2de8060d28511085f0a15ab3`. Se generó con un nombre nuevo; v21–v45 permanecen intactos.
- **Suite sobre el ZIP v46 exacto:** `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261203-v46.zip` terminó con código 0 tras extraer el archivo a un sandbox efímero. Pasaron 35 migraciones, 43 tablas RLS, auditoría de dominio, seed, Auth/RBAC, datos compartidos entre sesiones, aislamiento, checkout concurrente e idempotente, persistencia, backup/checksum, restauración, reinicio y parada.
- **Alcance de esta evidencia:** prueba extracción y servicios locales en Windows del equipo de desarrollo. No valida Windows limpio, cliente LAN físico, Internet bloqueado, HTTPS local, Vercel o Supabase remoto ni todos los flujos B2B/CRM/procurement/RMA. No declarar producción.

## Verificación portable v45 y corrección del runner — 2026-12-03

- **Paquete de referencia:** `dist/NODRIA-Portable-LAN-20261203-v45.zip`, 178.912.992 bytes; SHA-256 `b2a900c7f1a2282be8195137b043883610ddad883d25216550f80686f880c6db`. No se modificó ni sobrescribió.
- **Fallo inicial:** la suite exacta llegó al alta del primer administrador y el cliente Node recibió `ECONNRESET`; una conexión nueva consultada inmediatamente después obtuvo health HTTP 200. Los logs de Next/PostgREST no mostraron excepción y PostgreSQL permaneció disponible.
- **Causa del test intermitente:** el runner usaba el pool keep-alive global de `fetch`; entre la consulta de salud y el POST, los diagnósticos PowerShell pueden tardar más que el tiempo de keep-alive del servidor. El siguiente POST reutilizaba el socket ocioso ya cerrado. Se comprobó con reproducciones sobre v45 y desapareció al usar conexiones HTTP independientes.
- **Corrección:** `scripts/portable/portable-test-suite.mjs` ahora consume y valida el JSON DB-backed de salud, envía `Connection: close` en las solicitudes de lifecycle y conserva el último estado/cuerpo acotado si no llega a healthy. No se modificó el gateway ni el flujo de signup.
- **Evidencia:** `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261203-v45.zip --launcher-only` terminó con código 0: alta del administrador, backup/checksum, restauración, persistencia, reinicio y detención. La suite completa del mismo ZIP terminó también con código 0: 35 migraciones, 43 tablas con RLS, Auth/aislamiento, estado compartido, checkout concurrente, seed, persistencia, backup/restauración y lifecycle.
- **Gates de fuente tras el cambio:** `pnpm lint`, `pnpm exec tsc --noEmit`, `node --check scripts/portable/portable-test-suite.mjs` y `git diff --check` finalizaron con código 0. Un primer `pnpm test` ejecutado simultáneamente con lint/tipos tuvo un único timeout de 10 s en `tests/unit/checkout.test.ts`; el test focalizado pasó y la repetición serial terminó con 51 archivos/385 Vitest y 28 pruebas Node aprobadas. Persisten los dos warnings Node `MODULE_TYPELESS_PACKAGE_JSON` ya documentados.
- **Sandboxes de fallo:** las carpetas temporales de las reproducciones se conservaron para inspección, como exige el runner. No se usaron para pruebas posteriores ni se alteraron.
- **Estado global:** esto cierra la intermitencia del runner portable en la extracción local ensayada; no acredita LAN física, ejecución con Internet bloqueado, Windows limpio, HTTPS, el despliegue online ni las suites pgTAP bloqueadas por Docker. No declarar producción.

## Revalidación de integridad DI-01–DI-11 — 2026-12-03

- **Baseline:** el informe de integridad del 7 de octubre estaba obsoleto. `docs/DATA_INTEGRITY_REVIEW.md` ahora distingue defectos corregidos, límites de demo y suites SQL que aún no se han vuelto a ejecutar.
- **Catálogo:** `20261203120000_guard_catalog_category_cycles.sql` serializa cambios del árbol con un advisory lock, rechaza ciclos de varias categorías y bloquea la migración si encuentra ciclos preexistentes. El seed falla con referencias requeridas ausentes en vez de omitirlas silenciosamente.
- **Causa raíz del fallo v41:** el endpoint `/auth/v1/health` devolvía HTTP 200 estático y el launcher lo aceptaba como readiness aunque PostgREST/DB no pudieran ejecutar signup. Se sustituyó por una RPC de lectura acotada (`nodria_local_auth_get_user`) y respuesta 503 ante error; el SQL y detalles internos no se exponen.
- **v42 exacto:** `dist/NODRIA-Portable-LAN-20261203-v42.zip`, 178.910.771 bytes, SHA-256 `0d504a4af8e5cc97777d5e0da9c7240b8f42f98763103496f4c878384d7b6635`. `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261203-v42.zip` terminó con código 0: 35 migraciones, pruebas SQL de ciclos/auditoría, seed actual, Auth y aislamiento multiusuario, estado compartido entre sesiones, checkout concurrente, persistencia, backup/restauración y ciclo Windows.
- **v43 documental:** `dist/NODRIA-Portable-LAN-20261203-v43.zip`, 178.911.915 bytes, SHA-256 `74f6ebc4db8dba07e28a6b774cd3602c186143088029cbb6d1c1da616dc73b7f`. Incluye los informes y la matriz actualizados tras v42; la suite exacta volvió a pasar con código 0. No hubo cambios de aplicación entre la build de v42 y este repaquete documental.
- **Auditoría de cambios sensibles:** `tests/database/audit_coverage_integrity.sql` pasó en el PostgreSQL aislado de v42; comprueba actor, operación, entidad, columnas modificadas y triggers de las tablas cubiertas. La auditoría sigue siendo parcial: no guarda valores y el actor puede quedar nulo si faltan claims.
- **Gates del árbol fuente:** `pnpm test` pasó 51 archivos/385 casos Vitest y 28 pruebas Node; `pnpm lint`, `pnpm exec tsc --noEmit`, `node --check` de los cuatro scripts portable, `git diff --check` y `pnpm audit --registry=https://registry.npmjs.org` finalizaron con código 0. El audit oficial no encontró vulnerabilidades conocidas. Persisten los dos warnings Node `MODULE_TYPELESS_PACKAGE_JSON` de `lib/quotes/submit.ts` y `lib/commerce/cart.ts`.
- **E2E demo:** `pnpm test:e2e` pasó 19/19 en una copia temporal sin `.env`, `.next`, `.data` ni symlinks, con Supabase público vacío y `DEMO_MODE=true`. El test responsive de rutas tardó 1,9 min; no es una medición de carga. Apareció un mismatch de hidratación con `caret-color: transparent` en el formulario B2B. `rg` no encontró ese estilo en app/components/lib/public/scripts/tests; el origen del estilo en runtime no está confirmado, así que permanece pendiente y no se cambió CSS para silenciarlo.
- **Pendiente:** los archivos pgTAP de B2B, reservas/devoluciones y RLS aún no se ejecutan como conjunto. DI-07 permanece parcial porque `audit_events` registra columnas, no valores, y operaciones sin claims pueden no atribuir un actor humano.
- **Límites externos:** no se tocó Supabase/Vercel ni se hizo deploy. La URL online sigue con 404; no se verificó un cliente LAN físico ni Internet aislado. No declarar producción.

## Seguimiento LAN y diagnóstico del firewall — 2026-12-03

- **Compilación portable aislada:** `pnpm portable:build` terminó con código 0 en `.next-portable-v37`, instalando las 394 dependencias desde la caché local, sin leer archivos `.env`; Next.js 16.4.6 compiló, TypeScript pasó y se generaron 42 rutas.
- **ZIP v37 exacto:** `dist/NODRIA-Portable-LAN-20261203-v37.zip`, 178.903.146 bytes, SHA-256 `b121cc657952c329387e8de65f746feee7041a687b8dbe5e4b35facad1b04d73`. Las fixtures de firewall y la suite completa local pasaron: 33 migraciones, 43 tablas RLS, Auth/RBAC, carrito/preferencias/archivos entre sesiones, recovery offline, checkout de última unidad, persistencia, backup/restauración y ciclo de launcher. Un `ECONNRESET` inicial al registrar el administrador no se reprodujo en el ciclo focalizado ni en la repetición completa.
- **WSL2 no pasó:** al final de la suite v37, Ubuntu `172.30.66.211` agotó 15 s al solicitar `http://172.30.64.1:56882/` (curl status 000). El listener local y los pasos del launcher habían pasado.
- **Hallazgo de firewall:** la lectura del `ActiveStore` asoció al `node.exe` de esa extracción una regla local persistida `Block` TCP y otra UDP, perfil `Public`, cualquier puerto/origen. El adaptador WSL tenía `172.30.64.1`, pero `Get-NetConnectionProfile` no devolvió categoría para esa interfaz; por tanto la coincidencia del perfil y la causalidad del timeout siguen sin confirmarse. No se ejecutó el configurador ni un comando para crear, modificar o eliminar reglas; su origen exacto es desconocido. Las reglas observadas permanecen y no se repetirán probes LAN que puedan generar nuevas reglas del sistema.
- **Corrección del diagnóstico:** `Diagnostico-LAN-NODRIA.ps1` usa el mismo `ActiveStore` para reglas y filtros, compara únicamente reglas entrantes habilitadas aplicables a TCP (incluido protocolo Any) y al puerto web, excluye UDP/puertos ajenos/deshabilitadas, y distingue coincidencia de perfil confirmada, descartada o desconocida. Las fixtures cubren esas combinaciones. No se configura el firewall.
- **ZIP v38 exacto:** `dist/NODRIA-Portable-LAN-20261203-v38.zip`, 178.905.763 bytes, SHA-256 `78b5dcb175f725f895b21a6d8b421c0ba1b74218df9e2fe6a58ee2e54d982c09`. La suite exacta terminó con código 0 sobre extracción aislada: 33 migraciones, 43 tablas RLS, Auth/RBAC, recursos, estado entre sesiones, archivos, recovery offline, checkout concurrente, persistencia, backup/restauración y lifecycle de Windows. WSL2 no se repitió.
- **Gates del árbol:** `pnpm test` (50 archivos/383 Vitest + 28 Node), `pnpm lint`, `pnpm exec tsc --noEmit`, parser/fixtures PowerShell, `node --check` y `git diff --check` pasaron. Node mantiene dos warnings `MODULE_TYPELESS_PACKAGE_JSON` en `lib/quotes/submit.ts` y `lib/commerce/cart.ts`.
- **Paquete actual v39:** `dist/NODRIA-Portable-LAN-20261203-v39.zip`, 178.906.434 bytes, SHA-256 `f7b355496ccce65d901ccd54dbec919452af4dd9e875828f73ce0a71e86e1870`. La suite sobre el ZIP extraído exacto terminó con código 0; WSL2 se omitió deliberadamente. Es una actualización documental de v38 y conserva la misma app standalone/runtime.
- **Estado:** el diagnóstico de reglas está corregido y v38 funciona en modo local con la suite portable. La LAN real/perfil efectivo sigue sin verificar debido a la regla persistida y a la falta de categoría de red; online continúa bloqueado por acceso al proyecto Vercel y staging Supabase aislado. No declarar producción.

## Continuación y corrección de checkout — 2026-12-03

- **Hallazgo confirmado:** la RPC `private.place_order` de migraciones anteriores insertaba nombres de columna que no existen en `public.order_items` (`sku`) e intentaba escribir snapshots calculados. En el contrato actual las columnas son `product_sku` y `variant_attributes`; `line_subtotal`, `tax_amount` y `line_total` son generadas. El checkout SQL fallaba al crear su primer pedido.
- **Corrección forward-only:** `supabase/migrations/20261203100000_fix_checkout_order_item_schema.sql` reemplaza la función con los campos reales, conserva autenticación, tenant, lock/idempotencia y reserva transaccional, y calcula el neto/IVA desde precios que ya incluyen IVA. Las migraciones históricas no se reescribieron ni se aplicó nada al staging remoto.
- **ZIP v35 exacto:** `dist/NODRIA-Portable-LAN-20261203-v35.zip`, 178.898.214 bytes, SHA-256 `f85cd84dddecf9846fe339609e8610c68bc884a1a8234d79efcd49787403c2e3`. La suite del archivo extraído terminó con código 0: 33 migraciones, checkout concurrente de la última unidad, rechazo del perdedor sin perder su carrito, retry idempotente, consistencia de snapshots IVA/totales, persistencia, backup/restauración y ciclo de servicios.
- **LAN WSL2 en v35:** dos ejecuciones exactas pasaron las pruebas locales y de negocio, pero falló el `curl` desde WSL2 (HTTP status 000) hacia NODRIA en `172.30.64.1`. Una prueba HTTP temporal separada sí fue accesible por la misma interfaz y puerto de prueba; no se atribuye aún la causa del fallo específico de NODRIA. La prueba anterior v33 no invalida este resultado posterior.
- **Firewall del equipo de prueba:** se observaron reglas persistentes del `node.exe` extraído que permiten entrada TCP/UDP desde cualquier dirección y puerto en perfiles Privado/Público. No se modificaron reglas, firewall ni router. Se amplía el diagnóstico LAN local para señalar reglas amplias sin modificarlas; el cambio aún requiere validación en ZIP nuevo.
- **Gates de esta revisión:** instalación congelada correcta; `pnpm test` (50 archivos/383 Vitest + 28 Node), TypeScript, ESLint, build estándar Next (42/42 páginas estáticas), `node --check` de scripts y `git diff --check` pasaron. `pnpm audit` contra el espejo configurado no pudo ejecutarse porque no implementa el endpoint; contra `https://registry.npmjs.org/` no reportó vulnerabilidades conocidas.
- **Estado:** el arreglo de checkout está verificado en el backend portable aislado, no equivale a certificar toda la UI/negocio. Online sigue bloqueado por el proyecto Vercel inaccesible y el staging Supabase con datos/sin ledger. LAN física, offline real, HTTPS y Windows limpio siguen sin comprobarse; no declarar producción.

## Auditoría externa de solo lectura y endurecimiento SQL — 2026-12-03

- **Online/Vercel:** `https://nodria-academico.vercel.app/` respondió HTTP 404. Las cuentas Vercel conectadas no muestran un proyecto NODRIA asociado al repo/dominio, por lo que no se pudieron inspeccionar settings, variables, build logs ni despliegues. No se desplegó ni se modificó producción.
- **Supabase staging:** se encontró `nodria-staging` (PostgreSQL 17.11, estado activo), pero no es una base limpia: 41 tablas públicas, 3 usuarios, 3 perfiles y 2 pedidos. No existe `supabase_migrations.schema_migrations`; tampoco están `user_store_preferences` ni `account_files`. No se aplicaron migraciones ni se usó para pruebas.
- **Advisors remotos (consulta 2026-12-02 22:42 UTC):** una función `SECURITY DEFINER` visible para `anon` (`public.rls_auto_enable()`), 14 para `authenticated`, protección de contraseñas filtradas desactivada; 8 grupos de políticas permisivas, 43 claves foráneas sin índice y 30 índices sin uso observado. Dos tablas `private` tienen RLS sin policies. Los hallazgos de índice requieren métricas/consulta antes de retirar índices; los grants de RPC se contrastaron con el SQL local.
- **Revisión de RPC:** las 13 funciones de dominio afectadas por el aviso `authenticated` comprueban `auth.uid()`/rol en el cuerpo o delegan en `private.apply_inventory_movement`, que exige usuario y rol `fulfillment_manager`/`super_admin`. No se observó un bypass en el SQL local; la ausencia de ledger impide demostrar que el staging ejecuta esas mismas definiciones.
- **Hardening local:** `20261202150000_harden_rls_event_trigger_execute.sql` revoca `EXECUTE` a `PUBLIC` y roles API solo cuando `public.rls_auto_enable()` es una función `event_trigger` registrada. Conserva el event trigger. No se aplicó al staging.
- **ZIP exacto v32:** `dist/NODRIA-Portable-LAN-20261202-v32.zip`, 178.891.942 bytes, SHA-256 `7a82021156180244bf7e3e7f71dd7dce8db18159ca1284255ba9573e0fe25704`. `pnpm portable:test -- --package ...v32.zip` terminó con código 0 tras extraer el ZIP en sandbox aislado: 32 migraciones, 43 tablas públicas con RLS, permisos API del event trigger, funcionamiento del trigger tras revocación, Auth/gateway, datos entre sesiones, persistencia, backup/restauración y launch/stop.
- **ZIP exacto v33:** `dist/NODRIA-Portable-LAN-20261203-v33.zip`, 178.894.587 bytes, SHA-256 `16035f3cc935b865a60c6fe6584fc6523d8fcd6bbe830873ac7d65b40c9d7795`. La suite exacta terminó con código 0, incluyendo 32 migraciones, ACL de event trigger, 43 tablas RLS, Auth/datos entre sesiones, backup/restauración, launch/stop y cliente virtual WSL2 `172.30.66.211` → `172.30.64.1`; DB/PostgREST solo en loopback.
- **Sigue bloqueado:** validar/deploy online requiere la cuenta/proyecto Vercel correcto; probar la migración remota requiere reconciliar primero el historial y crear un staging limpio/aislado. El staging actual contiene datos y no se tocó.

## Continuación de auditoría e implementación — 2026-12-02

- 🚧 **Estado general:** siguen siendo requisitos online, servidor LAN multiusuario y local individual; el proyecto no está certificado para producción ni para paridad completa entre esos modos.
- ✅ **Cambio en curso:** favoritos, comparador, búsquedas recientes y montajes PC Builder de usuarios autenticados pasan a PostgreSQL por cuenta. El navegador mantiene solamente preferencias de invitado y las importa de forma aditiva, con validación de productos publicados, al iniciar sesión. `sessionStorage` conserva claves efímeras de idempotencia de formularios, no datos de cuenta.
- ✅ **Límite de escritura:** `/api/storefront/preferences` valida origen, cuerpo JSON de hasta 64 KiB, esquema y rate limit; operaciones autenticadas llaman RPC. La tabla no concede acceso directo a roles API, RLS está habilitado y las mutaciones bloquean la fila del usuario.
- ✅ **Evidencia histórica:** la suite del ZIP v23 terminó con código 0 para el estado que incluía carrito y preferencias centralizados. No valida los cambios de Storage ni el lockfile actual. v21, v22 y v23 permanecen sin sobrescribir.
- ✅ **Storage portable:** el ZIP exacto v24 pasó 31 migraciones en PostgreSQL temporal y pruebas de subida/listado/borrado, SHA-256, reintento, aislamiento entre cuentas, límite del gateway, sincronización entre dos contextos autenticados y restauración de bytes desde backup.
- ✅ **Gates locales actuales:** `pnpm test` (50 archivos Vitest/383 pruebas y 28 pruebas Node), TypeScript, ESLint, `pnpm audit` y parseo de scripts pasaron. El runner portable corrigió dos defectos de test: uso de una sesión admin revocada tras rotar refresh token y asignación repetida de puertos efímeros.
- ✅ **Diagnóstico LAN:** el ZIP v27 exacto pasó HTTP health 200, assets y auth health por IP; PostgreSQL/PostgREST respondieron en loopback y sus listeners quedaron restringidos a loopback. Un cliente Ubuntu WSL2 (`172.30.66.211`) llegó a la app enlazada a la interfaz virtual Windows `172.30.64.1`; esto prueba una ruta de red virtual, no un dispositivo físico ni el firewall de una red empresarial.
- ⚠️ **Límites abiertos:** Storage remoto, migración online y clave de servicio no se verificaron. Los archivos son personales y no hay análisis antimalware. También siguen pendientes recuperación offline, HTTPS local, servicio Windows y concurrencia/cargas de inventario y pedidos.
- ✅ **ZIP exacto v27:** `dist/NODRIA-Portable-LAN-20261202-v27.zip` (178.894.488 bytes; SHA-256 `524ad0f278ec80b6e233ef0b7407eb248eb7bba7b129517572137080927967d0`) se extrajo en un directorio temporal nuevo; la suite portable terminó con código 0, también con cliente Ubuntu WSL2 a través de una interfaz virtual. Comprobó migraciones, Auth/gateway, carrito/preferencias/archivos entre sesiones, aislamiento, persistencia, backup/checksum, restauración conservando la base previa, reinicio y parada de los servicios registrados. v21–v27 siguen preservados.
- ✅ **ZIP exacto v28:** `dist/NODRIA-Portable-LAN-20261202-v28.zip` (178.895.750 bytes; SHA-256 `fa41b631b07294fb621afdb876337c1c0327aebe2cfb8c72bc8f3310809b22fb`) se extrajo en un directorio temporal nuevo y terminó `pnpm portable:test` con código 0. v21–v28 se conservan.
- ✅ **ZIP exacto v29:** `dist/NODRIA-Portable-LAN-20261202-v29.zip` se extrae en un directorio temporal aislado y pasa la suite portable con código 0. Comprueba las 31 migraciones de proyecto, RLS en 43 tablas, gateway/Auth, recursos estáticos, cuentas aisladas, carrito/preferencias/archivos, recuperación, backup/restauración, persistencia y ciclo seguro del launcher. El cliente Ubuntu WSL2 `172.30.66.211` obtuvo portada, asset local y Auth health HTTP 200 desde `172.30.64.1`; la primera repetición del probe había expirado y la siguiente pasó. Los servicios de datos permanecieron limitados a loopback.
- ✅ **Recuperación offline verificada:** la suite aislada comprobó cambio de hash, revocación de sesiones, contraseña anterior rechazada, contraseña nueva aceptada, conservación de roles, auditoría y falta de permisos API. En una extracción temporal Windows, la consola interactiva completó un reset; PostgreSQL mostró 0 sesiones activas de 1 y el gateway respondió 400 a la contraseña previa y 200 a la nueva. `local-auth.sql` conserva su SHA-256 anterior.
- ✅ **Corrección de checkout:** `FormData` se captura antes de esperar la sincronización asíncrona del carrito. v29 permanece intacto; v30 incluye la corrección. La suite E2E pasó 19/19 en copia aislada; Vitest/Node, TypeScript, ESLint y build también pasaron.
- ✅ **ZIP exacto v30:** `dist/NODRIA-Portable-LAN-20261202-v30.zip`, 178.888.954 bytes; SHA-256 `0e30968d807959a357688d99077fd905a606719c09fb9ca61a8a73aac09149ef`. La extracción aislada y `portable:test` finalizaron con código 0, incluyendo el cliente virtual WSL2 desde `172.30.66.211` a la IP LAN `172.30.64.1`.
- ✅ **ZIP exacto v31:** `dist/NODRIA-Portable-LAN-20261202-v31.zip`, 178.889.893 bytes; SHA-256 `25ca1f77c3965efc18bf22790d63ea51c7d64884a56fb2155454f9b6aee4c4a8`. La app usa el mismo build que v30 y los documentos/matriz se actualizaron. Una primera ejecución tuvo timeout en una espera de UI del segundo contexto; se registró y mejoró el diagnóstico del runner. Dos repeticiones exactas, una con el runner instrumentado, pasaron con código 0.
- ⚠️ **Warning de hidratación:** E2E lo mostró una vez para `caret-color`; el HTML crudo del servidor y una repetición aislada del flujo B2B no lo reprodujeron. El origen permanece sin atribuir y no se modifica CSS para ocultarlo.
- ⚠️ **Entornos externos:** el online desplegado y las migraciones remotas no se han vuelto a verificar ni modificar. La prueba WSL acredita acceso desde una máquina virtual en la red NAT de WSL, no desde un equipo físico, firewall empresarial, Windows limpio o una red sin Internet.

No declarar `Done` ni preparación para producción hasta verificar los flujos y modos restantes. La matriz de paridad de `docs/FUNCTIONAL_PARITY_MATRIX.md` debe usar solo los estados definidos por el encargo y mantener estas limitaciones explícitas.

# Iteración LAN multiusuario y portable — 2026-11-30

- 🚧 **Alcance en curso:** el objetivo incluye modos online, servidor LAN multiusuario y equipo individual offline. La implementación portable ya aporta Next standalone, PostgreSQL central, gateway Auth/REST local, instalación inicial y scripts Windows de inicio, parada, backup/restauración.
- ✅ **Evidencia parcial:** el ZIP `NODRIA-Portable-LAN-20261130-v21.zip` pasó la suite portable aislada sobre 29 migraciones. La suite de aplicación pasó 355 Vitest + 28 Node, TypeScript y ESLint; la auditoría npm no encontró avisos conocidos. La suite portable verificó dos contextos de navegador y carrito autenticado compartido, además de cinco incrementos concurrentes en la base aislada.
- ✅ **Seguridad portable comprobada:** las 41 tablas públicas aplican RLS y los roles `anon`, `authenticated` y `service_role` no tienen acceso directo a `auth.users`. El gateway deja pasar tokens `service_role` solo a cinco RPC de checkout/expedición en POST JSON; las demás rutas privilegiadas se rechazan.
- ✅ **Recursos offline comprobados:** el ZIP contiene las 52 imágenes del catálogo de telecomunicaciones y 64 imágenes JPEG locales del PC Builder.
- 🚧 **No certificado:** no hay prueba en Windows limpio, desde un dispositivo LAN físico, con Internet desconectado, carga/concurrencia de stock-pedidos, Storage compartido, TLS ni servicio Windows. Favoritos, comparador, búsquedas recientes y configuraciones guardadas siguen por dispositivo. Los runners SQL/RLS conectados no se ejecutaron para evitar mutar la base Supabase local existente.
- ⚠️ **Online:** la URL `https://nodria-academico.vercel.app/` devolvió 404 y el proyecto no aparece en las cuentas Vercel conectadas; no se pudo verificar el despliegue actual. No se modificó producción.
- ⚠️ **Paridad pendiente:** el carrito autenticado ya se centraliza; favoritos, comparador y configuraciones guardadas siguen en almacenamiento del navegador. Recuperación por correo, pagos y proveedores externos no tienen sustituto offline equivalente verificado. Catálogo y operaciones de demo usan datos ficticios.
- 📦 **ZIP verificado:** 178.771.534 bytes (170,49 MiB), SHA-256 `b986196b0c6f8dcf73df0121e9d2e454682fbfd8f6f328286f40e0d4289b348f`. Incluye Node.js 24.22.3 con SHA-256 oficial y firma Authenticode verificados, PostgreSQL 16.16 y PostgREST 16.6. Informe y límites: `docs/LAN_MODE_EXECUTION.md` y `docs/PORTABLE_EDITION.md`.

## Iteración: Asistente Virtual NODRIA Basado en Motor de Reglas — 2026-10-30

- ✅ **Asistente Virtual Determinista Implementado:** Motor conversacional propio en lib/chatbot/ con arquitectura modular, árboles de decisión, normalización léxica y evaluación estricta en local.
- ✅ **Pipeline Lingüístico:** Normalización de texto (NFKD, limpieza diacrítica), corrección de erratas por Levenshtein, diccionarios de sinónimos técnicos y extracción estructurada de slots (presupuesto, puertos, PoE, Wi-Fi, marcas).
- ✅ **Integración con Catálogo y PC Builder:** Recomendaciones basadas en los 52 productos oficiales de telecomunicaciones y asesoría técnica de PC Builder PRO (sockets, compatibilidad de RAM, cálculo de fuente de alimentación con margen del 20%).
- ✅ **Interacción de Comercio:** Tarjetas interactivas de producto con fotografía real, especificaciones clave, enlace interno y botón de añadir al carrito que actualiza en tiempo real el badge del carrito en el storefront.
- ✅ **Comparador Técnico:** Tablas comparativas estructuradas para contrastar 2 o 3 productos con veredicto técnico justificado.
- ✅ **Widget Front-end:** Componente flotante accesible (WCAG, navegación por teclado, responsive móvil/escritorio) montado globalmente en pp/(store)/layout.tsx.
- ✅ **Endpoint Seguro:** POST /api/chatbot con rate-limiting (30 req/min por IP), validación Zod y protección contra sobrecarga.
- ✅ **Verificación Integral:** 342 pruebas Vitest superadas (incluyendo 35 pruebas unitarias/integración de chatbot), 19 pruebas Playwright E2E superadas, ESLint limpio y Next.js build de producción validada.
## Iteración actual: Catálogo de Telecomunicaciones y Storefront B2B/B2C en Producción — 2026-10-29

- ✅ **Despliegue en Producción Vercel:** Commit 7c397d6 desplegado en https://nodria-academico.vercel.app/.
- ✅ **Base de Datos Supabase Conectada:**
  - Migración 20261028190000_telecom_catalog_schema_and_seed.sql aplicada con éxito: 5 familias técnicas, 26 subcategorías y 52 productos comerciales reales de telecomunicaciones.
  - Migración 20261029090000_pc_builder_authorized_checkout.sql y corrección RLS aplicada con éxito (Success. No rows returned).
  - Resuelto el error 42P17 (recursión infinita RLS) mediante funciones SECURITY DEFINER en esquema private.
- ✅ **Verificación HTTP en Vivo:**
  - https://nodria-academico.vercel.app/catalogo responde HTTP 200 con 52 referencias activas y disponibilidad en tiempo real.
  - RPC remota get_public_catalog_availability() responde HTTP 200 con disponibilidad para los 52 productos.
  - Consulta PostgREST directa a products?is_published=eq.true responde HTTP 200 con las 52 referencias de telecomunicaciones.
- ✅ **Fotografías Reales de Producto:** Se reemplazaron todas las ilustraciones vectoriales SVG por 52 fotografías comerciales reales (.jpg, .png, .webp) con tomas de estudio profesionales sobre fondo blanco/neutro en public/images/products/. Desplegadas y respondiendo HTTP 200 en Vercel.
- ✅ **PC Builder:** Montajes configurados conservan la capacidad de compra en checkout (attributes.pc_builder) sin invadir el catálogo general de telecomunicaciones.
- ✅ **Gates Locales:** TypeScript estricto, ESLint, 332 tests unitarios/integración superados y build de producción validada.

## Iteración previa: tienda propia con checkout simulado — 2026-10-13

- ✅ La persona propietaria informó que `20261013120000_nodria_storefront_checkout.sql` terminó en Supabase SQL Editor con `Success. No rows returned`.
- ✅ Los commits `4e30e52` (tienda) y `3cbc5f5` (documentación/gates) se publicaron en `origin/main`. El sitio de producción sirve la interfaz actualizada.
- ✅ Smoke HTTP de producción: `/`, `/catalogo`, `/configurador`, `/checkout` y una ficha de producto devuelven 200. Las páginas revisadas no incluyen enlaces externos de compra ni el aviso antiguo al vendedor.
- ✅ Gates locales: instalación congelada, TypeScript, ESLint, 293 Vitest + 26 Node, E2E 18/18, build y `git diff --check`.
- 🚧 Falta completar una compra con una cuenta ficticia en el entorno alojado y verificar el pedido, pago demo, reserva/stock y timeline persistidos. El conector de solo lectura a Supabase no tiene permiso en esta sesión, así que no pude confirmar directamente los grants, RLS o las filas creadas por la migración.
- ⚠️ No se ejecutaron reset/pgTAP/DB lint: Docker Desktop no tiene activo el motor local.
- ⚠️ Modelos, precios observados y fotografías corresponden a referencias reales; stock, pedidos, pagos y envíos son ficticios. Las licencias de fotografías remotas deben confirmarse antes de cualquier uso comercial. El pago demo no cobra, pide tarjeta ni envía productos.
- ⚠️ Playwright imprime una advertencia de hidratación por `caret-color: transparent` en inputs; las 18 pruebas pasan.

## Corte previo de catálogo de consulta (histórico)

Actualización de catálogo **2026-10-13**. La migración está aplicada en Supabase Production; el operador confirmó 64 modelos, 64 fotos únicas y ocho productos en cada una de las ocho clases. El commit `8ea5b78` está en `main` y Vercel informó `success`; `/`, `/catalogo` y `/configurador` responden HTTP 200. Esto valida el catálogo y su despliegue, no todos los flujos autenticados de la aplicación.

El catálogo local ahora contiene **64 referencias reales** de PcComponentes España: modelos y números de fabricante exactos, precio consultado el 13/10/2026, ficha de vendedor y foto comercial individual. Hay 8 productos por cada una de las 8 clases del PC Builder. Las 64 imágenes devolvieron `200 image/jpeg` y sus 64 cuerpos tienen hashes distintos.

- ✅ **Modelos, precios y fotos:** dataset local sin productos sintéticos visibles; cada precio tiene vendedor y fecha, cada producto enlaza a su propia ficha, y no se muestran reseñas ni stock inventados.
- ✅ **Límite comercial:** NODRIA no es PcComponentes ni otro vendedor. El catálogo y el configurador son de consulta; el modo demo no ofrece carrito de compra, cobro, envío ni devoluciones.
- ✅ **Supabase remoto:** migración aplicada y conteos verificados por el operador en SQL Editor: 64 modelos, 64 imágenes distintas y 8 por cada clase del configurador.
- ✅ **Vercel:** commit `8ea5b78` desplegado; Vercel informó `success`. Smoke HTTP: `/`, `/catalogo` y `/configurador` responden 200; catálogo y configurador muestran 64 referencias.
- 🚧 **Entrega global:** listo como demo académica de catálogo/configurador. No certificar como comercio electrónico operativo: compra/cobro/envío están deliberadamente desactivados y no se hizo una prueba remota autenticada de todos los roles, Auth y RLS.
- ⚠️ **Uso de fotografías:** se enlazan las imágenes del catálogo público de PcComponentes. Un uso comercial de NODRIA requeriría permiso/licencia del titular; el proyecto sigue siendo una demo académica.

### Catálogo verificado y checkout de solo consulta — 2026-10-13

- ✅ El storefront local, búsqueda, fichas de producto, favoritos, comparación y PC Builder leen las mismas referencias exactas.
- ✅ Las tarjetas y fichas usan la foto única de la ficha del vendedor. Las 64 respuestas fueron JPEG válidos con contenido distinto. La fecha del precio se muestra como observación, no como precio vigente garantizado.
- ✅ En modo demo, `/checkout` explica que la compra se realiza directamente con el vendedor y no solicita datos, simula pagos ni crea pedidos.
- ✅ `pnpm install --frozen-lockfile`, TypeScript, ESLint, `pnpm test` (289 Vitest + 26 Node), `pnpm test:e2e` (17/17), `pnpm build` y `git diff --check` pasan localmente. La build generó 40 páginas estáticas; las fotos se verificaron por HTTP y el E2E comprobó el uso de `next/image`.
- ⚠️ Playwright sigue mostrando el aviso de hidratación `caret-color: transparent` en campos; no aparece en el código del proyecto y no afecta al resultado de las pruebas. Windows también informa del cambio esperado de finales LF/CRLF.

## Histórico de salida inicial — 2026-10-09

Las notas de despliegue y PC Builder a continuación describen el estado de esa fecha; quedan supersedidas por la revisión actual de 2026-10-12.

### Actualización PC Builder — 2026-10-09

- 🚧 El dataset ampliado conserva las 32 piezas originales y añade 32 piezas, con ocho variantes en cada una de las ocho clases.
- ✅ El nuevo catálogo incluye opciones sintéticas AM4/DDR4 y AM5/DDR5; las tarjetas de elección se ordenan por precio ascendente.
- ✅ La nueva migración es determinista, aditiva, detecta colisiones y no cambia tablas, RLS, permisos ni filas existentes.
- ⏳ Ejecutar `supabase/migrations/20261009113024_pc_builder_catalog_expansion.sql` en el Supabase de staging. Hasta entonces la interfaz seguirá mostrando únicamente las opciones que ya estén publicadas.

### Estado de salida a producción — verificación 2026-10-08

- ✅ `pnpm install --frozen-lockfile`, TypeScript, ESLint, `pnpm test` (288 Vitest + 39 Node), `pnpm test:e2e` (19/19), `pnpm build` (38 páginas estáticas generadas) y `git diff --check` pasan localmente.
- ✅ Los diez commits locales se publicaron en `origin/main`; Vercel registró `4ed17f3` como Production success. Las rutas nuevas pasaron el smoke check HTTP.
- ⚠️ Datos alojados: `/marcas` solo lista NODRIA; verificar el dataset con SQL. No ejecutar `seed.sql` ni `db reset` en el proyecto remoto.
- ⚠️ Auth alojado: falta probar confirmación, inicio y recuperación con SMTP y redirect allowlist verificados. No se enviaron correos de prueba desde esta sesión.
- ⚠️ El deployment se sirve en `nodria-staging.vercel.app`; no hay dominio propio configurado. No se certificó compra, correo ni RLS en el entorno remoto.

## Hallazgos de auditoría inicial (histórico, antes de la ola A)

- ✅ En la auditoría original la portada, `/catalogo`, `/acceso`, `/configurador` y `/empresas` respondieron HTTP 200; disponibilidad no equivale a comportamiento autenticado.
- ⚠️ Auth está bloqueando pruebas de usuarios: se reportan `email rate limit exceeded`, `Invalid login credentials` y error al canjear el enlace. El SMTP integrado de Supabase limita el envío y no es adecuado para uso público; verificar URL Configuration, callback y SMTP.
- ⚠️ `/catalogo` muestra 12 resultados; `supabase/seed.sql` define 12 productos y seis categorías amplias. Las doce fichas usan `NODRIA` como marca. Es insuficiente para que búsqueda/filtros/comparación transmitan sensación de tienda.
- ⚠️ La portada obtiene destacados de fixtures locales (`demoProducts`) incluso cuando el catálogo principal es conectado; alinear merchandising con la fuente activa.
- ⏳ `/blog`, `/guias`, `/marcas`, `/campanas` y `/categorias/ordenadores` respondieron 404. No hay ecosistema editorial o páginas de marca/campaña; `/servicios` requiere auditoría de profundidad.
- ⚠️ La PDP tiene contenido base y especificaciones, pero carece de galería editorial, guías/FAQ conectadas, alternativas estructuradas y merchandising por producto.
- ✅ La identidad y las transacciones permanecen explícitamente ficticias; conservar avisos de simulación y no solicitar datos de tarjeta.

## Séptima ola — integración de profundidad comercial

- ✅ **Catálogo conectado:** migración aditiva determinista añade 84 productos ficticios, 6 marcas y categorías jerárquicas; la expansión PC añade 32 componentes. Tras aplicar ambas migraciones, el reset/seed local contiene 128 productos publicados, 27 categorías, 7 marcas y 128 variantes EUR activas. El usuario informa haber ejecutado SQL en Supabase; esta sesión no verificó el conteo remoto.
- ✅ **Descubrimiento:** filtros, conteos, categorías anidadas, marcas, precio, características técnicas, ordenación y URL persistente. Disponibilidad exacta solo se filtra en demo local; en Supabase se confirma durante checkout.
- ✅ **Portada:** selección de destacados, categorías y campaña desde la fuente de catálogo activa; ante error no sustituye catálogo conectado por fixtures.
- ✅ **PDP:** galería, especificaciones agrupadas, alternativas, guías enlazadas y compra por variante publicada. El servidor vuelve a validar precio/stock al checkout; añadir al carrito no reserva unidades.
- ✅ **Búsqueda:** ranking de nombre/SKU/marca/especificaciones, sinónimos y recuperación para cero resultados. El endpoint usa solo el catálogo activo.
- ✅ **Editorial:** `/blog`, `/blog/[slug]`, `/guias` y `/guias/[slug]` sirven seis artículos ficticios con enlaces al catálogo activo, metadatos y sitemap.
- ✅ **Auth UX/callback:** callback usa el origen actual y redirect local seguro; mensajes de error son accionables y el reenvío no es automático. Esto no elimina el límite del proveedor SMTP ni verifica Auth alojado.
- ⚠️ **Operación remota pendiente:** revisar y aplicar manualmente la migración `20261008135808_catalog_depth_dataset.sql` solo en el proyecto de staging tras respaldo/revisión; luego verificar filas y rutas en Vercel. No usar `db reset` ni `seed.sql` remoto.
- ⚠️ **Integración externa pendiente:** para estabilizar altas/recuperación, configurar Site URL/redirect allowlist de Supabase y SMTP propio; validar con una cuenta de prueba en `nodria-staging.vercel.app`.

## Estado funcional

- ✅ **Checkout B2C conectado:** sesión Auth real, variante/precio/stock validados en servidor, pedido y líneas con snapshots, pago demo simulado, reservas transaccionales, rechazo/retry y control de idempotencia. 4/4 pruebas browser conectadas pasan.
- 🚧 **Catálogo, búsqueda, carrito y PC Builder comprable:** el configurador añade variantes publicadas al carrito; el checkout vuelve a validar datos de negocio. La base local tiene ocho opciones por clase, pero Production solo muestra 4–5 y 44 fichas/3 marcas. El carrito y el checkout se cubren contra Supabase aislado; la variedad final alojada aún no.
- ✅ **Reviews:** elegibilidad por línea entregada, moderación protegida, lectura pública solo de publicadas y acceso desde PDP.
- ✅ **CRM/B2B hasta pago demo:** cotización aceptada emite pedido formal tenant-scoped con snapshots/reserva; owner/admin simula anticipo aprobado o rechazado. Aprobado guarda pago, pedido, actividad CRM y eventos idempotentes; rechazado cancela y libera reserva. No se recogen datos de tarjeta ni se procesa dinero real.
- 🚧 **CRM comercial de clientes y pedidos:** se añadieron localmente directorio/ficha de cliente, historial y filtros de pedido/pago/preparación/devolución, detalle con artículos snapshot, importes y timeline. Cuatro RPCs limitadas están en `20261013100000_crm_customer_orders_workspace.sql`; typecheck, ESLint y 23 aserciones pgTAP pasan en Supabase local. Falta aplicar la migración en Production y validar las vistas con sesiones sales/customer/support antes de desplegar. No amplía mutaciones ni RLS directo.
- ✅ **Inventario y procurement básico:** ledger idempotente de movimientos, proveedores, órdenes de compra, recepciones parciales/finales vinculadas al movimiento y control de sobre-recepción.
- ✅ **Fulfillment:** pedido pagado pasa por picking, packing y expedición con timeline y consumo de reserva. La secuencia y autorización están cubiertas en PostgreSQL.
- ✅ **Support/RMA local:** ticket, conversación, revisión/reembolso demo, inspección de almacén y disposición por línea funcionan. Reponer incrementa `on_hand` una sola vez mediante ledger; desechar no incrementa stock; al inspeccionar todas las líneas la devolución se cierra con evento de timeline. El recorrido browser conectado cliente → soporte → almacén queda cubierto.
- ✅ **Analytics del alcance publicado:** pedidos, ventas brutas aprobadas, aprobación de pago, inventario disponible y conversión de solicitudes CRM tienen fórmula, fuente, periodo de 30 días Europe/Madrid, límites y fixtures puros/SQL/E2E; el dashboard falla cerrado ante discrepancias. Ventas netas, margen, visitas y conversión específica de cotizaciones B2B no se presentan como KPIs todavía.
- ✅ **Demo Mode local:** modo de archivos limitado a desarrollo y sin Auth; Supabase configurado siempre gana y falla cerrado. La guía cubre reset local y organización ficticia; `scripts/demo/assign-staff-roles.ps1` asigna en loopback grants de los cinco roles internos a cuentas Auth locales ya creadas, sin crear ni almacenar contraseñas. Se ejecutó y verificó que escribe exactamente un grant por rol; `db reset --local` los elimina.
- ✅ **Seguridad/Auth local:** aislamiento, escalada, permisos sensibles y boundaries HTTP verificados con matriz documentada, suites SQL y 78 probes autenticados; esto no certifica un entorno remoto ni prueba CRUD exhaustivo por cada campo/endpoint. `manager` y `marketing` no son roles persistidos y no reciben permisos implícitos.
- 🚧 **Experiencia y presentación:** storefront medido en Lighthouse local: portada móvil 92 y catálogo desktop 100. El dominio público, robots y sitemap ya usan el host final; las rutas comprobadas no presentan overflow a 390 px y no hay errores JavaScript. No se ha medido contraste/lector de pantalla exhaustivo en backoffice ni CrUX/INP de campo.

## Sexta ola integrada

Se inspeccionaron commits y diffs reales de las cinco conversaciones/worktrees; el cambio de QA que aún estaba sin commit y los ajustes de prueba de integración se rescataron. Commits integrados en la rama actual:

- `4e7d1e6` — proveedores, órdenes de compra y recepciones vinculadas.
- `8946f7e` — etapas de fulfillment conectado.
- `68c6dfa` — pedido formal desde presupuesto B2B aceptado.
- `25c074d` — suite B2B conectada en Supabase aislado.
- `2f4599c` — efectos de negocio al aprobar RMA.
- `2f17bd2` — QA conectado de dominios y analytics.

La prueba E2E transversal verifica permisos de emisión B2B sin crear pedidos residuales; el flujo real de pedido B2B se cubre en el runner aislado de ese dominio. Se corrigieron conteos absolutos de filas de seed en el test de aislamiento RLS. El reset de Supabase local limpió fixtures residuales y reaplicó las 15 migraciones y seed.

## Gates de integración

| Check | Resultado |
|---|---|
| `pnpm install --frozen-lockfile` | ✅ validado en el cierre coordinador |
| `pnpm exec tsc --noEmit` | ✅ |
| `pnpm lint` | ✅ |
| `pnpm test` | ✅ 288 Vitest + 18 Node |
| `pnpm test:e2e` | ✅ Suite base 17/17 y 2 E2E nuevos de editorial/PDP 2/2 |
| `pwsh -File tests/e2e/connected-domains/run.ps1` | ✅ 6/6 y teardown limpio; incluye cliente → aprobación soporte → inspección warehouse |
| `pwsh -File tests/e2e/checkout-connected/run.ps1` | ✅ 4/4; aprobado, rechazado, refresh/retry, payload distinto y concurrencia |
| `pwsh -File tests/e2e/ux-audit/run-roles.ps1` | ✅ 1/1; edición real de catálogo y denegaciones por rol |
| `pwsh -File tests/e2e/ux-audit/run-customer-b2b.ps1` | ✅ 1/1; customer + owner/admin/buyer/viewer, tenant y responsive |
| `pwsh -File tests/integration/b2b-connected/run.ps1` | ✅ 1/1; anticipo aprobado/rechazado, tenant, replay y fulfillment |
| `pnpm build` | ✅ producción; 39 páginas/rutas compiladas |
| `pnpm dlx supabase@latest db reset --local --yes` | ✅ 19 migraciones y seed aplicados en local; la primera ejecución detectó y permitió corregir una ambigüedad SQL de `parent_id` |
| `pnpm dlx supabase@latest test db --local tests/database` | ✅ 183 aserciones pgTAP |
| SQL runtime RLS/RBAC/Auth/support/inventory/procurement | ✅ scripts aplicados con fixtures transaccionales |
| `pnpm dlx supabase@latest db lint --local --schema public,private --level error --fail-on error` | ✅ sin errores de esquema |
| `tests/integration/support-flow/return-inspection.sql` | ✅ PostgreSQL local; autorización, cantidades, idempotencia, ledger, desecho, cierre/timeline |
| `tests/integration/support-flow/inspection-route.test.ts` | ✅ 4/4 |
| `pwsh -File tests/integration/auth-boundaries/run-local.ps1` | ✅ 78 probes HTTP autenticados; cero fallos |
| `node scripts/catalog/generate.mjs --check` | ✅ migración determinista |
| Catálogo local tras reset y expansión PC Builder | ✅ 128 productos publicados, 27 categorías, 7 marcas, 128 variantes EUR activas |
| `git diff --check` | ✅ sin errores; Git advierte conversión LF/CRLF de Windows |

## Séptima ola — cierre de RMA y anticipo B2B

El Tech Lead implementó el siguiente slice después de verificar el backlog real: página protegida de cola de devoluciones, inspección por línea y almacén activo, motivo obligatorio, repetición idempotente, rechazo de payload distinto, ledger de reposición, desecho sin cambio de stock y cierre/timeline al completar todas las líneas. Roles de soporte/cliente no pueden inspeccionar; el RPC y las tablas privadas aplican controles en PostgreSQL además del route guard.

Verificación del slice: reset local aplicó 17 migraciones y seed; `tests/integration/support-flow/return-inspection.sql` pasó en PostgreSQL (autorización, cantidades, reposición/desecho, idempotencia incluso tras cerrar, conflicto de clave, timeline y stock). La route suite tiene 4 pruebas.

El mismo cierre de backlog incorporó anticipo B2B demo en una migración posterior: tenant owner/admin puede registrar resultado aprobado/rechazado, con idempotencia y registro de CRM. El runner aislado verifica permiso denegado a buyer, replay, payload diferente y liberación de reserva ante rechazo.

Warnings no bloqueantes conocidos: Node reporta `MODULE_TYPELESS_PACKAGE_JSON` en dos pruebas de módulos `.ts`; Playwright/Windows muestra conflicto `NO_COLOR`/`FORCE_COLOR`. El antiguo warning de estilo de caret en inputs no se ha atribuido al árbol React y requiere confirmar en navegador limpio.

## Backlog priorizado

### P0

- ⏳ **Auth Supabase alojado:** fijar Site URL y Redirect URLs en `https://nodria-academico.vercel.app`, configurar SMTP verificado y probar alta, enlace, inicio y recuperación con una cuenta ficticia. Esta sesión no tiene acceso a la organización Supabase correcta.
- ✅ Smoke público: rutas base responden HTTP 200 y no se observaron errores JavaScript/overflow en el navegador de producción. Esto no sustituye pruebas de sesión, RLS ni escritura.
- ⚠️ NODRIA no es un comercio real: checkout/pagos/envíos, clientes, productos y opiniones son ficticios; mantener el aviso en UI y no aceptar tarjetas/datos reales.

### P1

- ⚠️ **Dataset alojado incompleto:** el público muestra 44 fichas/3 marcas y el configurador 4–5 opciones por clase, frente a 8. Consultar historial y conteos; aplicar solo las migraciones aditivas que falten y repetir el walkthrough.
- ✅ Crear páginas conectadas de marcas, selecciones temáticas y categorías (`/marcas`, `/campanas`, `/categorias` y sus rutas por slug); el sitemap y los enlaces de portada/pie se derivan del catálogo activo. Cubierto por el gate de storefront; no hay fallback de fixtures ante error conectado.
- 🚧 Recorrer en producción una PDP, PC Builder y checkout conectado aprobado/rechazado con una cuenta y datos ficticios tras corregir el catálogo. Las suites aisladas locales pasan, pero no generan pedidos remotos.
- ⏳ Revisar `/servicios` y añadir historial operativo/CRM sintético repetible sin aparentar transacciones reales ni sobrescribir datos existentes.
- ✅ Matriz de permisos por rol y dominio documentada en `RBAC_MATRIX.md`, con 78 probes HTTP autenticados, pruebas SQL por dominios críticos y E2E de roles; no equivale a CRUD exhaustivo por columna ni prueba cada Server Action.
- ✅ **Escritura segura de catálogo:** migration revoca DML amplio y `update_catalog_product_editorial` aplica allowlist/rol en PostgreSQL. API de sesión, route/unit tests y E2E que edita y restaura un producto seed. Ver `docs/CATALOG_MANAGER_UI.md`.
- 🚧 **CRM de pedidos en Production:** el CRM está implementado y su prueba pgTAP pasa en local; requiere migración `20261013100000_crm_customer_orders_workspace.sql`, verificación de roles en Supabase alojado y posterior deployment. No publicar el frontend antes de que existan los RPC.

### P2

- ⏳ **CRM tipo Shopify, siguiente alcance:** etiquetas/notas editables, segmentos dinámicos, valor de vida calculado con política explícita de reembolsos, y acciones comerciales aún no existen. No simularlos como completos.

- [x] Medir Lighthouse local en portada móvil y catálogo desktop; corregir contraste, nombres accesibles, objetivos táctiles e imágenes responsive. Evidencia detallada en `docs/PERFORMANCE_AUDIT.md` y `.seo-cache/`.
- [ ] Repetir CWV de laboratorio en el dominio final y obtener datos de campo cuando haya tráfico; no hay datos CrUX/INP actuales.
- [x] Ampliar el barrido E2E anónimo a 27 rutas, teclado, nombres de controles, enlaces/destinos y overflow en desktop, móvil (390 px) y tablet (768 px); detalle en `docs/UX_FINAL_AUDIT.md`.
- [x] Walkthrough responsive autenticado de roles internos en Supabase local efímero: support, sales, fulfillment, catalog (denegación documentada) y superadmin; evidencia en `docs/UX_FINAL_AUDIT.md`.
- [x] Recorrido Auth visual con sesión de cliente y membresías buyer/viewer/owner/admin, tenant ajeno y viewports 390/768/1280; sin mutaciones CRUD. Ver `docs/UX_CUSTOMER_B2B_AUDIT.md`.
- [x] Shell y navegación interna de `/soporte/agente` con saltos de teclado/estados y viewports 390/768/1280. Ver `docs/UX_STAFF_SHELL.md`.
- [ ] Medir contraste y revisar lector de pantalla de todas las superficies backoffice con tooling dedicado; E2E de nombre/foco/overflow no sustituye esa auditoría.
- [ ] Añadir historial sintético variado para CRM/operaciones de forma segura y repetible, sin crear eventos que parezcan transacciones reales ni sobrescribir datos existentes.
- ✅ URL de producción actualizada antes de la reconstrucción `4905c47`; `robots.txt` y las 74 URLs del sitemap ya usan solo el dominio final.
- [ ] Identificar el origen del estilo `caret-color: transparent` que Playwright registra en la hidratación y resolver warnings de entorno sin alterar semántica del producto.

### P3

- [ ] CMS/blog, monedas/mercados adicionales, facturas/impuestos/pagos de proveedor y sistemas externos quedan fuera de los slices funcionales actuales; ampliar solo si la misión académica los exige.

## Criterio de cierre

Una feature solo es ✅ cuando su contrato, autorización servidor/DB, persistencia, estados de error/vacío, UX y recorrido principal están integrados y verificados. Un límite de demo debe expresarse en la UI y documentación. Los gates locales no certifican un entorno remoto.

## Cierre de rendimiento/accesibilidad local — 2026-10-07

- TypeScript, lint, build (38 rutas), pruebas (179 Vitest + 18 Node) y E2E demo/UX (17/17) pasan después de los cambios de storefront.
- Portada móvil Lighthouse 92 / accesibilidad 100; catálogo desktop 100 / accesibilidad 100. Contraste, nombres accesibles, objetivos táctiles y optimización de imágenes pasan en las rutas medidas.
- Métricas completas y límites de laboratorio en `docs/PERFORMANCE_AUDIT.md`; se ignoran los datos crudos en `.seo-cache/`.
- No se ha aplicado despliegue ni se afirma certificación de producción.

## Auditoría UX final local — 2026-10-07; integración verificada 2026-10-08

- Suite demo/UX: 17/17; el barrido de `tests/e2e/ux-audit/ux-audit.spec.ts` ahora incluye 27 rutas, Desktop Chrome 1280 × 720, móvil 390 × 844 y tablet 768 × 1024, sin overflow horizontal de página ni controles visibles sin nombre en las rutas inspeccionadas.
- Teclado, búsqueda/sugerencias, errores B2B, foco al primer campo inválido, estado de checkout vacío y navegación interna pasan. TypeScript y lint pasan.
- El backoffice se recorrió en estado anónimo y con cinco roles internos en un Supabase local efímero; no se mutaron los contenedores compartidos. Roles internos cubiertos a 1280/390/768 px. Cliente y membresías B2B siguen pendientes.
- Se corrigió el callejón sin salida de moderación: `/backoffice/reviews` ofrece “Volver a operaciones” en estados de contenido, no disponible, error y permiso denegado; el E2E prueba su navegación por teclado.
- La bandeja `/soporte/agente` conserva cabecera/pie del storefront y carece de navegación entre herramientas internas; queda como riesgo UX P2 para un shell de equipo.
- No se repitió Lighthouse: sus valores y alcance siguen en `docs/PERFORMANCE_AUDIT.md`. No se midió contraste del backoffice ni se validó producción.
- Playwright volvió a mostrar `style="caret-color: transparent"` en la hidratación y warnings `NO_COLOR`/`FORCE_COLOR`; no se atribuyen a la aplicación ni se modificó CSS global.
- Informe completo: `docs/UX_FINAL_AUDIT.md`.

### Revalidación de integración — 2026-10-08

- `pnpm install --frozen-lockfile`, `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm test` (179 Vitest + 18 Node), `pnpm test:e2e` (17/17), `pnpm build` (38 rutas) y `pwsh -File tests/e2e/ux-audit/run-roles.ps1` (1/1 en Supabase efímero) pasan sobre la integración.
- La suite Auth vuelve a mostrar `The destination stream errored while writing data` durante navegación; el test terminó aprobado y el runner detuvo su proyecto Supabase aislado. El origen del mensaje sigue sin atribuirse.
- `git diff --check` pasa tras quitar espacios finales del nuevo informe. Warnings restantes de Node `MODULE_TYPELESS_PACKAGE_JSON` y Playwright `NO_COLOR`/`FORCE_COLOR` no afectan los resultados.

## Integración de UX y catálogo — 2026-10-08

- Cerrada la ola 8: shell de soporte, recorrido visual customer/B2B autenticado, frontera SQL de catálogo y UI de catálogo están integrados. La migración real usa `update_catalog_product_editorial`, no el nombre provisional `update_catalog_product` que aparecía en el tablero anterior.
- El gate demo inicialmente descubrió por error el spec customer/B2B, que requiere un proyecto Supabase aislado. `playwright.config.ts` ahora excluye ese spec, igual que excluye checkout conectado, dominios y roles; el runner dedicado sigue siendo el único responsable de la suite. La ejecución completa del gate se repite tras el cambio.
- Riesgos locales restantes: auditoría dedicada de contraste/lector de pantalla del backoffice, warning de hidratación del caret sin origen atribuido y UX/product polish no bloqueante. No son autorización para etiquetar esas áreas como auditadas.
- Bloqueos fuera del repo: el proyecto Supabase staging y deployment Vercel existen según el operador, pero no se confirmó un request de runtime exitoso después de configurar variables, ni el flujo Auth/SMTP. CWV/CrUX de campo siguen sin medirse.

## Landings comerciales y matriz PC Builder — cierre local 2026-10-08

- ✅ `/marcas` y `/marcas/[slug]`, `/categorias` y `/categorias/[slug]`, `/campanas` y `/campanas/[slug]` leen el catálogo activo. Categorías incluyen descendientes mediante `parentId` y `categoryIds`; selecciones y grupos no persisten conteos duplicados. Catálogo conectado fallido no recibe fallback de fixtures.
- ✅ La portada apunta las categorías a sus landings y la campaña a una selección activa; el pie enlaza marcas/categorías/selecciones. Canonical/robots respetan el dominio público configurado; el sitemap incluye los slugs activos y páginas de producto.
- ✅ Dataset PC Builder: ocho variantes por cada una de ocho clases en el conjunto expandido; 784 combinaciones CPU/placa/RAM/caja compatibles con las reglas declaradas, prueba de GPU que excede caja y advertencia de margen de fuente. La migración delta espera aplicación manual en Supabase.
- ✅ Gates de esta ronda: TypeScript, ESLint, `pnpm test` (288 Vitest + 39 Node), `pnpm build`, Playwright 19/19 y `git diff --check`. Las rutas nuevas pasan verificación de headings, nombres de controles/enlaces y overflow desktop/móvil/tablet.
- Commit funcional local: `c5e2025 feat(storefront): add catalog landings and PC matrix`.
- ⚠️ Warnings Playwright preexistentes/de entorno: `caret-color: transparent` inyectado durante hidratación y `NO_COLOR` junto con `FORCE_COLOR`; no bloquearon los E2E ni se atribuyeron a estilos del producto.
- ⏳ No se aplicó ninguna migración ni se modificó el proyecto Supabase remoto durante esta ronda. Falta verificar estado remoto, probar Auth alojado con allowlist/SMTP y repetir el walkthrough con el catálogo remoto poblado.

## Mejora del PC Builder — 2026-10-09

- ✅ El configurador ahora guía la selección por categoría, muestra el progreso de las cinco piezas esenciales y separa las ampliaciones opcionales.
- ✅ Las variantes disponibles se presentan como opciones comparables; el resumen muestra selecciones y permite volver a editarlas. Guardados locales, mensajes de compatibilidad y bloqueo de compra siguen conectados al comportamiento existente.
- ✅ Validación local: TypeScript, ESLint sobre `components/storefront/pc-builder.tsx` y `git diff --check`.
- ⚠️ La vista previa local se comprobó en modo demo, que deliberadamente no ofrece piezas ficticias. La revisión visual de tarjetas con variantes reales requiere que el catálogo conectado esté disponible y poblado; no se modificaron migraciones ni Supabase remoto.
- ✅ Publicado desde `e91a165` en Vercel Production; el deployment figura `success` y `https://nodria-staging.vercel.app/configurador` respondió HTTP 200 con el nuevo flujo.


## Reestructuración de Catálogo Telecomunicaciones y PC Builder Autorizado — 2026-10-29

- ✅ **Catálogo B2B/B2C de Telecomunicaciones**: Implementadas 5 categorías principales y 26 subcategorías con 52 referencias comerciales reales (Legrand, Ubiquiti, Cisco, Schneider Electric, Advantech, Synology, etc.). Cada ficha contiene modelo exacto, especificaciones industriales completas, precios de mercado vigentes e imágenes vectoriales técnicas dedicadas en formato SVG (`/images/products/*.svg`), erradicando cualquier jerga escolar del storefront público.
- ✅ **Desacoplamiento y Compra de PC Builder**: Las variantes del configurador PC Builder permanecen despublicadas del catálogo general (`is_published = false`), pero cuentan con autorización de compra en checkout mediante el atributo `attributes.pc_builder`. RLS y la función RPC transaccional `private.place_order` permiten la adquisición y reserva de inventario tanto en simulación demo como conectada.
- ✅ **Migraciones Aplicadas en Supabase Production**:
  - `20261028190000_telecom_catalog_restructuring.sql`: Alta de categorías, subcategorías con UUIDs canónicos, 52 productos comerciales, variantes sincronizadas por SKU con resolución de conflictos, inventario inicial y especificaciones.
  - `20261029090000_pc_builder_authorized_checkout.sql`: Políticas RLS actualizadas, `private.place_order` robusta con variable de cursor `v_stock` declarada, e inventario demo de componentes PC Builder.
  - Ambas migraciones confirmadas con `Success. No rows returned` en Supabase SQL Editor.
- ✅ **Gates de Calidad**: TypeScript (`tsc --noEmit`), ESLint (`pnpm lint`), suite de pruebas (304 tests Vitest + 28 tests Node = 332 tests superados al 100%) y compilación de producción Next.js 16.4.3 Turbopack (`pnpm build`) pasan con 0 errores.
- ✅ **Rama**: `feat/telecom-catalog-restructuring` lista para revisión y merge controlado.
