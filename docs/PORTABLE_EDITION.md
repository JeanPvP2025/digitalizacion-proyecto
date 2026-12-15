# NODRIA portable — estado técnico

## Servicio de Windows

Para instalar el servicio, extrae NODRIA en una carpeta local de ámbito de máquina, por ejemplo `C:\ProgramData\NODRIA`. Evita carpetas de perfil de usuario y unidades de red. Node necesita consultar las carpetas antecesoras y LocalService puede recibir `EPERM` aunque tenga acceso a la carpeta extraída. El instalador rechaza esas ubicaciones antes de cambiar permisos o registrar servicios.

Completa primero el alta del administrador desde el lanzador en esa misma carpeta. Detén NODRIA e inicia `Instalar-Servicio-NODRIA.bat` como administrador. Mantén el código protegido frente a escritura por usuarios sin privilegios. El modo portable sigue disponible sin instalar el servicio.

**Fecha de revisión:** 14 de diciembre de 2026. **Estado:** v78 pasó la suite local exacta, pero el cliente WSL2 expiró al descargar storefront mientras una regla `Block` TCP de Caddy coincidía con el ejecutable extraído. No se modificó el firewall. v77 sí pasó una ejecución WSL2 virtual completa; ninguna ejecución equivale a LAN física ni Windows limpio. No hay aceptación de producción.

## ZIP portable exacto v78 — 2026-12-14

- Artefacto exacto: `dist/NODRIA-Portable-LAN-20261214-v78.zip`, 195.235.511 bytes; SHA-256 `13eb822dd94baab40a0b6a9855485d6b52a4d801aecd7e6a100dad97dda53753`.
- Suite local exacta: pasó las migraciones, Auth/RLS/RBAC, datos compartidos, checkout concurrente, persistencia, backup/restauración y lifecycle Windows. HTTPS y health funcionaron desde Windows.
- WSL2 expiró con curl 28 al obtener `/`. La lectura de ActiveStore confirmó una regla local `Block` para el ejecutable Caddy exacto, TCP/UDP, cualquier puerto/origen y perfiles Private/Public. La regla y la configuración del router no se tocaron. Ver [informe exacto](portable/VERIFICATION-v78.md) y reporte detached junto al ZIP.
- v77 pasó WSL2 virtual con HTTPS, storefront/assets, registro/autenticación y rechazo cross-origin; v78 no hereda ese pase como prueba del artefacto exacto. Hardware LAN, Windows limpio, egress bloqueado y Auth online siguen pendientes.

## ZIP portable exacto v77 — 2026-12-14

- Artefacto exacto: `dist/NODRIA-Portable-LAN-20261214-v77.zip`, 195.233.277 bytes; SHA-256 `eb263ecc70bacf31130346c3fa57bfd5fba0f7ae0a0ddf5112956b45a66c1326`.
- La suite exacta terminó con código 0. Aplicó 36 migraciones, verificó RLS en 43 tablas, recorrió Auth/RBAC, estado compartido, checkout concurrente, persistencia, backup/restauración y lifecycle; WSL2 obtuvo storefront/assets por HTTPS, registró el primer administrador y verificó el rechazo de origen cruzado. Los servicios DB quedaron solo en loopback.
- El diagnóstico avisó de una regla `Allow` TCP de Caddy más amplia que lo necesario; no modificó firewall ni router. WSL2 es un cliente virtual en el mismo host, no una prueba desde hardware físico. Ver [informe exacto](portable/VERIFICATION-v77.md) y el reporte detached junto al ZIP.
- v77 reutilizó `.next-portable-v71` porque la aplicación no cambió en este ciclo. El empaquetador valida runtimes fijados, procedencia/licencias, reportes incluidos y dos serializaciones idénticas. Se prepara v78 como reempaquetado documental con el informe v77.
- El reporte v74 registra una ejecución interrumpida tras 39 minutos por falta de progreso observable y el fallo regional al detener servicios. No se clasifica como pase.
- Ningún candidato acredita instalación en una VM Windows limpia, ejecución real bajo SCM, cliente LAN físico, bloqueo real de Internet, confianza HTTPS en dispositivos externos, carga progresiva ni las operaciones autenticadas online.

## Repaquete v70 — 2026-12-14

- `dist/NODRIA-Portable-LAN-20261214-v70.zip`: 176.826.528 bytes; SHA-256 `6dc1be7d44ded25b2621dba7123035119082acc14769904e7b9183e3ed28832e`.
- Suite exacta pasó local y WSL2 virtual. Informe: [v70 detached](../dist/NODRIA-Portable-LAN-20261214-v70-VERIFICATION.md); la documentación del ZIP incluye el informe v69 con los timeouts WSL anteriores.
- No acredita hardware físico, Windows limpio, HTTPS, offline con egress bloqueado, Auth online ni preparación para producción.

## Repaquete v69 — 2026-12-14

- `dist/NODRIA-Portable-LAN-20261214-v69.zip`: 176.822.762 bytes; SHA-256 `e40f2d50d07f4c5e4855ec14362d29fe5cb8d5b699eb6d2fa796bfa4de269ecb`.
- La suite local exacta pasó; el acceso WSL2 a la interfaz host expiró dos veces. Los informes distinguen ambos resultados y no se cambió firewall ni red.
- Ver el [informe v69](portable/VERIFICATION-v69.md) y [backlog priorizado](RELEASE_READINESS.md). No certifica Windows limpio, LAN física, offline con egress bloqueado, HTTPS, Auth online ni preparación para producción.

## Repaquete verificado v68 — 2026-12-14

- `dist/NODRIA-Portable-LAN-20261214-v68.zip`: 176.819.490 bytes; SHA-256 `80731dbeefa0be09676473ca2f62a4b6c7e02c4e814a8d7501d77279689c9973`.
- Reutiliza el hash del árbol de aplicación v66/v67; corrige las rutas a sus informes internos. La suite del ZIP exacto pasó en Windows de desarrollo y cliente Ubuntu WSL2 por `172.30.64.1:64475`.
- Consultar [informe v68](portable/VERIFICATION-v68.md) y [sidecar SHA-256](../dist/NODRIA-Portable-LAN-20261214-v68.zip.sha256). No certifica Windows limpio, LAN física, offline con egress bloqueado, HTTPS, Auth online ni preparación para producción.

## Repaquete verificado v67 — 2026-12-14

- `dist/NODRIA-Portable-LAN-20261214-v67.zip`: 176.813.428 bytes; SHA-256 `9ece0c1df357b7c8b1ccd3367714635445eda3be5f424bc1de40fe6d6191e514`.
- Reutiliza el árbol de aplicación `.next-portable-v66` (SHA-256 `939921b74d271a4ab02de792fa9c82e88f69df4451dfdb9c5a277d396f50c57c`) y agrega documentación de release e informe v66. El manifiesto de v67 identifica la etiqueta del artefacto.
- El ZIP exacto pasó de nuevo la suite en Windows y con Ubuntu WSL2 por `172.30.64.1:60979`; la suite terminó con código 0.
- Ver el [informe v67 incluido](portable/VERIFICATION-v67.md), el [informe detached exacto](../dist/NODRIA-Portable-LAN-20261214-v67-VERIFICATION.md), el [sidecar SHA-256](../dist/NODRIA-Portable-LAN-20261214-v67.zip.sha256) y el [informe v66 incluido](portable/VERIFICATION-v66.md).
- v67 no es una build nueva de aplicación ni una aceptación de producción. Los límites de Windows limpio, LAN física, offline real, HTTPS y validación online siguen vigentes.

## Entrega verificada v66 — 2026-12-14

- `dist/NODRIA-Portable-LAN-20261214-v66.zip`: 176.809.134 bytes; SHA-256 `0ddef05c0b165645a990b2c3a0740b9a2e6cb362d7cc705b56001aafbfaed4a0`.
- Build de aplicación `.next-portable-v66` recién compilada; manifiesto con commit, estado del árbol y hash del contenido de aplicación. El empaquetador comprueba igualdad byte a byte entre dos serializaciones del mismo staging.
- Incluye `DEPENDENCIES.json`, avisos de licencia localizados y documentación de límites de distribución. El proyecto no declara una licencia raíz y la revisión legal de los binarios/recursos no está cerrada.
- El ZIP exacto pasó la suite de extracción local y la prueba con cliente Ubuntu WSL2 por `172.30.64.1:59065`; ambas terminaron con código 0. La prueba WSL2 no sustituye a un dispositivo físico ni prueba una instalación limpia.
- Ver [informe v66](portable/VERIFICATION-v66.md), [informe detached](../dist/NODRIA-Portable-LAN-20261214-v66-VERIFICATION.md) y [sidecar SHA-256](../dist/NODRIA-Portable-LAN-20261214-v66.zip.sha256).

## Paquete canónico verificado v64 — 2026-12-14

- `dist/NODRIA-Portable-LAN-20261214-v64.zip`: 176.663.832 bytes; SHA-256 `9a915b6c22f1530bfca944ed7cead80ef52774e27b1761b42eabe599625199c9`.
- Build standalone aislada/offline sin `.env`; Next.js 16.5.1 generó 42 rutas. Node.js 24.22.3 firmado, PostgreSQL 16.16 y PostgREST 16.6 se verificaron con manifiestos y hashes oficiales.
- `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261214-v64.zip` y la repetición con `--lan-address 172.30.64.1 --wsl-distribution Ubuntu` terminaron con código 0 sobre extracciones nuevas del ZIP exacto.
- Suite: 36 migraciones, 43 tablas RLS, Auth/roles/lockout, aislamiento, archivos/preferencias/carrito compartidos, checkout concurrente/idempotente, persistencia, backup/restauración con checksum y procesos Windows. Cliente WSL2 obtuvo HTTP 200 para storefront, asset local y Auth health; DB services permanecieron en loopback.
- Informe exacto: [v64 verification](../dist/NODRIA-Portable-LAN-20261214-v64-VERIFICATION.md); [SHA-256 sidecar](../dist/NODRIA-Portable-LAN-20261214-v64.zip.sha256).
- Límites abiertos: no equivale a VM Windows limpia ni cliente físico; no se bloqueó Internet, no se validó HTTPS local ni servicio Windows ni carga 1/5/10/25/50. Auth/RLS/Storage y mutaciones online continúan sin validación remota.

## Revalidación exacta v63 — 2026-12-14

- Paquete: `dist/NODRIA-Portable-LAN-20261214-v63.zip`; 176.661.250 bytes; SHA-256 `9f98e701b449e550541961e0024b89cadbf89f8c28cd70a840f1f89e763e06b5`.
- Standalone Next.js 16.5.1 compilado en workspace temporal sin `.env`; runtimes Node 24.22.3, PostgreSQL 16.16 y PostgREST 16.6 verificados por el empaquetador.
- La suite del ZIP exacto pasó en extracción local y en repetición WSL2. La conexión virtual obtuvo HTTP 200 en storefront, asset local y Auth health; Postgres/PostgREST solo en loopback. No se tocó el firewall.
- Pasaron 36 migraciones, RLS en 43 tablas, Auth/RBAC/lockout, estado central de usuario/archivos, aislamiento, checkout concurrente/idempotente, persistencia y backup/restore, además del lifecycle de launch/restart/stop.
- Se revisaron además los E2E conectados de checkout (4/4), dominios (6/6), B2B (1/1), roles (1/1), cliente/B2B (1/1), y los gates generales. El informe exacto está en [v63 verification](../dist/NODRIA-Portable-LAN-20261214-v63-VERIFICATION.md).
- Límites abiertos: no es VM Windows limpia; no hubo cliente físico, salida a Internet bloqueada, HTTPS, instalación como servicio ni carga 1/5/10/25/50. La base Supabase remota y sus archivos no se validaron ni modificaron.

## Paquete canónico verificado v62 — 2026-12-14

- `dist/NODRIA-Portable-LAN-20261214-v62.zip`: 176.659.858 bytes, SHA-256 `073b9321c49dd4cfc6e0ceef2fcda9c38ab35dd10209dbd5deb63654fbb06e44`.
- Repaquete documental sobre la build standalone `.next-portable-v60`; no incluye cambios de aplicación respecto de v60/v61. Runtime Node.js 24.22.3, PostgreSQL 16.16 y PostgREST 16.6 validado por el empaquetador.
- `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261214-v62.zip` terminó con código 0 después de extraer el ZIP exacto. Verificó 36 migraciones, RLS en 43 tablas, Auth/RBAC, recursos web e imágenes, datos compartidos, concurrencia checkout, persistencia, backup/restauración y lifecycle Windows.
- El informe detached `dist/NODRIA-Portable-LAN-20261214-v62-VERIFICATION.md` y `dist/NODRIA-Portable-LAN-20261214-v62.zip.sha256` acompañan al ZIP. Prueba realizada en Windows del equipo de desarrollo; no acredita VM Windows limpia, hardware LAN, salida a Internet bloqueada, HTTPS, ni integración autenticada remota.

## Revalidación del acceso público a inventario — 2026-12-14

- Se añadió la migración `20261214100000_restrict_public_inventory_access.sql` para impedir que el rol anónimo lea filas físicas/reservadas de inventario. PostgreSQL efímero, pgTAP, los 11 SQL de integración, concurrencia RMA, TypeScript, ESLint, Vitest/Node, build y E2E pasan.
- v59 es histórico y no incluye esta migración. La migración sí está en v60/v61 y en el paquete documental v62; su base efímera y el ZIP v62 exacto pasaron sus respectivas pruebas.
- La prueba de aceptación en una VM Windows limpia, el cliente físico LAN, Internet bloqueado y HTTPS permanecen pendientes.

## ZIP verificado v60 y límites de aceptación

- `dist/NODRIA-Portable-LAN-20261214-v60.zip`: 176.658.222 bytes, SHA-256 `bf68e5ac26b4507b7a615785ea993d14460f5e1f8b918a4a1293bdbebf795e86`.
- `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261214-v60.zip` terminó con código 0 después de extraer ese mismo archivo. Verificó 36 migraciones en PostgreSQL aislado, 43 tablas con RLS, Auth local, gateway, aislamiento entre cuentas, carrito/preferencias/archivos compartidos, acceso agregado a inventario, checkout concurrente de última unidad, reinicio/persistencia, backup/restauración y lifecycle de procesos Windows.
- Se probó en Windows del equipo de desarrollo. No se validó una VM limpia ni se demostró que el arranque/uso continúe con la salida a Internet bloqueada. Las rutas LAN se probaron dentro del mismo host, no con un dispositivo físico independiente.
- La edición no se declara lista para producción; consultar [RELEASE_READINESS.md](RELEASE_READINESS.md) para bloqueos online, LAN real, HTTPS y aceptación limpia. Cualquier repaquete documental se probará por separado sobre su ZIP exacto.

## Paquete exacto v52 — 2026-12-12

- `dist/NODRIA-Portable-LAN-20261212-v52.zip`: 178.920.695 bytes; SHA-256 `67dd0eb8b9681548ee2409717b2be628ad09ada80e5851ac45bd12fe7b58bb11`.
- Reempaquetado desde `.next-portable-v49` para incluir los documentos actualizados; aplicación y runtimes iguales a v51. Se conserva v51 como versión anterior.
- La suite sobre la extracción exacta de v52 terminó con código 0: 35 migraciones, 43 tablas RLS, Auth/aislamiento, datos compartidos entre sesiones, checkout concurrente/idempotente, persistencia tras reinicio, backup/restauración y lifecycle Windows.
- Siguen sin probarse LAN física, offline con Internet bloqueado, HTTPS local, Windows limpio/servicio y autenticación online.

## Paquete exacto anterior v51 — 2026-12-12

- `dist/NODRIA-Portable-LAN-20261212-v51.zip`: 178.919.980 bytes; SHA-256 `cd2a6f7372fd059287ccec3a6b8be283afc03b1cf6b2b7f64d98f35c6fb0076b`.
- El empaquetador reutilizó `.next-portable-v49` (sin cambios de código posteriores) y generó un nombre nuevo, conservando v49 y v50.
- La suite sobre la extracción exacta de v51 terminó con código 0: 35 migraciones, 43 tablas RLS, Auth/aislamiento, datos compartidos entre sesiones, checkout concurrente/idempotente, persistencia tras reinicio, backup/restauración y lifecycle Windows.
- El historial anterior v50 se conserva debajo. Las limitaciones LAN física, offline con Internet bloqueado, HTTPS local, Windows limpio/servicio y autenticación online siguen vigentes.

## Paquete exacto anterior v50 — 2026-12-12

- `dist/NODRIA-Portable-LAN-20261212-v50.zip`: 178.919.009 bytes; SHA-256 `edd46d97b4e7612e5430f638b36afb4beb82739cc63890761523067f4db96284`.
- `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261212-v50.zip` terminó con código 0 al extraer y ejecutar ese mismo ZIP en un directorio temporal nuevo. La suite validó migraciones, RLS, Auth, datos compartidos, aislamiento, checkout concurrente, persistencia, backup y restauración, además del lifecycle Windows.
- El código no se recompiló para esta edición documental: reutiliza `.next-portable-v49`; no hubo cambios de aplicación desde ese build. El empaquetador verificó otra vez runtime/manifiestos y dejó v49 intacta.
- Evidencia limitada al Windows de desarrollo y a clientes de prueba en ese host. No acredita Windows limpio, LAN física, Internet bloqueado, HTTPS local, servicio Windows ni flujos autenticados de Vercel. La matriz `FUNCTIONAL_PARITY_MATRIX.md` conserva los estados parciales/no verificados.

## Build y ZIP v46 exactos — 2026-12-03

- Se construyó `.next-portable-v46` en un workspace aislado desde el árbol actual: instalación offline congelada de 394 dependencias, Next.js 16.4.6, TypeScript y 42 rutas. No se cargó `.env` ni se sobrescribió `.next`.
- **Artefacto:** `dist/NODRIA-Portable-LAN-20261203-v46.zip`, 178.914.929 bytes; SHA-256 `d9309dca2aed1d30f2e06939076bb80d0f1d49cc2de8060d28511085f0a15ab3`.
- El ZIP exacto extraído terminó `pnpm portable:test` con código 0: 35 migraciones, RLS en 43 tablas, integridad de catálogo/auditoría/seed, Auth y aislamiento multiusuario, estado compartido, checkout concurrente/idempotente, persistencia, backup, checksum, restauración y ciclo de launcher Windows.
- Esta prueba local no demuestra instalación limpia ni acceso desde hardware LAN, Internet bloqueado, HTTPS o servicios online. Los usos de correo/pago externo no se simulan como éxito; los alcances siguen parciales según `docs/FUNCTIONAL_PARITY_MATRIX.md`.

## Runner portable y validación exacta — 2026-12-03

- v45 (`dist/NODRIA-Portable-LAN-20261203-v45.zip`, 178.912.992 bytes; SHA-256 `b2a900c7f1a2282be8195137b043883610ddad883d25216550f80686f880c6db`) se preservó y se volvió a probar desde una extracción temporal.
- El primer ciclo había fallado al hacer signup con `ECONNRESET`. El test consultaba health y luego ejecutaba diagnósticos PowerShell; el cliente Node podía reutilizar la conexión keep-alive después de que el servidor la cerrase. Una conexión nueva obtuvo HTTP 200 y no había errores en los logs de aplicación/PostgreSQL.
- Se corrigió el runner para consumir/validar el JSON de salud y cerrar las conexiones de su cliente entre solicitudes. El launcher-only y la suite completa sobre el ZIP v45 exacto finalizaron con código 0, incluido el primer admin, checkout concurrente, persistencia, backup, restore y stop.
- La corrección pertenece al runner. El gateway de la aplicación conserva el health DB-backed añadido antes; no se atribuye al código de producción el reset del cliente de prueba.
- La verificación sigue siendo una extracción local en Windows del equipo de desarrollo: no acredita instalación en Windows limpio, HTTPS local, un dispositivo físico en LAN, offline con Internet bloqueado ni el entorno online remoto.

## Seguimiento LAN — 2026-12-03

- **v42:** `dist/NODRIA-Portable-LAN-20261203-v42.zip`, 178.910.771 bytes, SHA-256 `0d504a4af8e5cc97777d5e0da9c7240b8f42f98763103496f4c878384d7b6635`. El ZIP exacto pasó `pnpm portable:test` tras extraerse a un sandbox aislado: 35 migraciones, Auth/RLS, estado compartido, checkout concurrente, seed, persistencia, backup/restauración y launch/stop.
- **v43 documental:** `dist/NODRIA-Portable-LAN-20261203-v43.zip`, 178.911.915 bytes, SHA-256 `74f6ebc4db8dba07e28a6b774cd3602c186143088029cbb6d1c1da616dc73b7f`. Incluye la documentación actualizada tras v42; el ZIP exacto se extrajo y pasó nuevamente la suite portable completa. La build y el código de aplicación son iguales a v42.
- **Readiness real:** v41 reveló que Auth health contestaba HTTP 200 sin consultar PostgreSQL, y el alta del primer administrador terminó en `ECONNRESET`. El gateway ahora exige una RPC DB-backed de solo lectura antes de declarar disponibilidad; fallo/timeout produce HTTP 503 sin filtrar detalles. v42 pasó el alta inicial y el reinicio del launcher.
- El build aislado `.next-portable-v42` completó Next.js 16.4.6, TypeScript y 42 rutas; el empaquetador verificó procedencia y hash de runtimes. v41 y su sandbox de fallo permanecen preservados.
- `pnpm test:e2e` pasó 19/19 desde una copia temporal sin `.env`, builds o artefactos de resultados heredados; pasó catálogo, checkout académico, chatbot, teclado y responsive. El warning `caret-color: transparent` reapareció en hidratación del formulario B2B, pero no hay una declaración de ese estilo en el código; su origen no se ha atribuido ni se silencia.
- pgTAP/runtime SQL histórico sigue pendiente: el CLI Supabase temporal resuelve, pero el daemon Docker no está activo. No se inició ni se tocó el Supabase local compartido.

- v37 se creó desde un build aislado, con runtime incluido. El paquete exacto pasó los flujos locales y falló solo al final de su probe WSL2: curl expiró contra la IP virtual del host.
- El ActiveStore mostró una regla Block TCP y otra UDP, persistidas localmente para el `node.exe` de esa extracción, ambas en perfil Public y Any port/address. Windows no devolvió NetworkCategory para la interfaz WSL, por lo que la regla es una causa posible, no confirmada. No se ejecutó el configurador de firewall ni se modificaron reglas; las observadas se dejaron intactas.
- El script de diagnóstico separa TCP de UDP y reporta la coincidencia de perfil solo cuando Windows permite conocerla. El ZIP v38 exacto (178.905.763 bytes; SHA-256 `78b5dcb175f725f895b21a6d8b421c0ba1b74218df9e2fe6a58ee2e54d982c09`) pasó la suite portable local completa. No se repitió la prueba WSL en este equipo.
- El ZIP v39 exacto (178.906.434 bytes; SHA-256 `f7b355496ccce65d901ccd54dbec919452af4dd9e875828f73ce0a71e86e1870`) es una actualización documental de v38 y volvió a pasar la suite local sobre el archivo exacto.

NODRIA debe cubrir los modos online, servidor LAN multiusuario y equipo local individual desde una sola aplicación. El código ya incorpora un modo portable con Next.js standalone, PostgreSQL local, PostgREST en loopback, gateway de Auth/REST y un lanzador Windows. La existencia del código no demuestra por sí sola equivalencia funcional ni disponibilidad offline.

## Arquitectura actual

```text
Navegadores LAN o locales
          │ HTTP en el puerto web configurable
          ▼
Next.js standalone ── gateway local de Auth y REST
          │                    │ loopback
          └────────────────────┴── PostgREST
                                      │ loopback
                                      ▼
                             PostgreSQL persistente
```

El modo LAN enlaza la aplicación a la IP IPv4 seleccionada. En modo local la enlaza a loopback. PostgreSQL y PostgREST no se exponen a la LAN. La primera cuenta administradora usa un código único generado por instalación; no se incluyen credenciales compartidas ni selector de roles demo.

## Evidencias disponibles

- **Actualización SQL checkout v35:** la migración `20261203100000_fix_checkout_order_item_schema.sql` alinea `private.place_order` con `order_items` real y preserva IVA incluido. El ZIP v35 exacto (178.898.214 bytes; SHA-256 `f85cd84dddecf9846fe339609e8610c68bc884a1a8234d79efcd49787403c2e3`) pasó 33 migraciones, checkout concurrente de última unidad/retry y validación de snapshots, backup/restore y ciclo del launcher. Dos probes WSL2 hacia NODRIA expiraron; no se declara LAN remoto verificado en esta versión.
- La compilación de producción del árbol actual terminó con código 0; no verifica credenciales, despliegue online ni las funciones alojadas. La auditoría npm oficial no reportó vulnerabilidades conocidas. Persisten los límites de Windows limpio, HTTPS, servicio Windows, Internet bloqueado y dispositivo físico.

- Después de v29 se corrigió una excepción del checkout demo: `FormData` se crea sincrónicamente antes de esperar la sincronización del carrito. Playwright pasó 19/19 en una copia aislada y el cambio está incluido en v30. La suite portable exacta valida el runtime y backend, pero no simula la confirmación visual del pedido.
- Next.js 16.4.6 standalone compiló en `.next-portable-v29`; la compilación estándar de Next también pasó en una copia aislada.
- TypeScript y ESLint pasaron; `pnpm test` pasó 383 pruebas Vitest en 50 archivos y 28 pruebas Node. Playwright 19/19 y el build estándar en copia aislada son evidencia previa a los últimos cambios; la suite del paquete actual ejecuta sus propios flujos con Playwright.
- PostgreSQL 16.16 y PostgREST 16.6 pasaron verificación local de versión y SHA-256.
- Node.js 24.22.3 se descargó del origen oficial, se comparó con el SHA-256 publicado/pinneado y se comprobó la firma Authenticode de OpenJS Foundation. El empaquetado incluye el manifiesto de procedencia y versiones. Node 24.22.3 es una publicación LTS de seguridad; PostgreSQL 16.16 es una actualización mantenida de la rama 16; Next.js 16.4.6 pertenece a 16.x Active LTS. Fuentes: [Node.js 24.22.3](https://nodejs.org/en/blog/release/v24.22.3), [PostgreSQL 16.16](https://www.postgresql.org/docs/16/release-16-16.html), [soporte de seguridad PostgreSQL 16](https://www.postgresql.org/support/security/16/), [política de soporte Next.js](https://nextjs.org/support-policy) y [release Next.js 16.4.6](https://github.com/vercel/next.js/releases/tag/v16.4.6).
- Dependencias: Zod se actualizó a 4.6.7 frente a la vulnerabilidad de denegación de servicio por arreglos grandes en versiones anteriores a 4.6.6 ([GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5)); minimatch se fijó a 11.0.9 en el parser afectado, fuera del rango vulnerable `<11.0.1` ([GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249)). `pnpm audit` no reportó avisos conocidos.
- El catálogo Telecomunicaciones tiene 52 referencias locales a imágenes; el PC Builder tiene 64 JPEG locales incluidos en el ZIP.
- La v21 sigue preservada como referencia histórica; su SHA-256 es `b986196b0c6f8dcf73df0121e9d2e454682fbfd8f6f328286f40e0d4289b348f` (178.771.534 bytes). No se sobrescribió.
- El ZIP exacto v24, extraído en una carpeta temporal aislada, aplicó las 31 migraciones y terminó la suite con código 0. La v26 volvió a ejecutar la suite sobre un ZIP nuevo e incluyó el diagnóstico LAN. v26: SHA-256 `5d6f6d9776c5f5b440cf0ff9bfd4d1cad0c0b4645404bfb80695504b0836b417` (178.893.760 bytes; 170,61 MiB). La suite comprueba RLS en las 43 tablas públicas, auth/gateway, assets locales, carrito y preferencias, upload/download de archivo personal entre dos contextos, aislamiento de cuenta, checksums, límites del gateway, persistencia/reinicio, restore con contenido y los listeners locales.
- El ZIP exacto v27 se extrajo y pasó la suite completa con código 0: SHA-256 `524ad0f278ec80b6e233ef0b7407eb248eb7bba7b129517572137080927967d0` (178.894.488 bytes; 170,61 MiB). El runner probó backup/checksum, restauración manteniendo una copia recuperable de la base anterior, reinicio y parada de los servicios iniciados. Como prueba adicional, se enlazó la copia exacta a `172.30.64.1` y el cliente Ubuntu WSL2 `172.30.66.211` obtuvo la portada, sus assets y auth health HTTP 200; PostgreSQL/PostgREST solo aceptaron conexiones en loopback. La aplicación portable no cambió respecto a v26; v27 incorpora documentación actualizada.
- El ZIP exacto v28 (178.895.750 bytes; SHA-256 `fa41b631b07294fb621afdb876337c1c0327aebe2cfb8c72bc8f3310809b22fb`) también pasó la suite completa extraído en un directorio temporal. Repitió el cliente WSL2 separado y descargó el HTML, un asset local y auth health; verificó el backup/restauración, persistencia, RLS y ciclo de procesos. La app compilada es la misma que en v27; este paquete actualiza el test report y la documentación de red.
- El ZIP exacto v29 (`dist/NODRIA-Portable-LAN-20261202-v29.zip`) se extrajo y pasó la suite portable completa con código 0. Validó el restablecimiento offline, revocación y rotación de credenciales, auditoría, permisos API, todos los 31 cambios de esquema, RLS en 43 tablas, Auth/gateway, recursos locales, aislamiento, persistencia, backup/restauración y ciclo de launcher. Ubuntu WSL2 descargó storefront, un asset y Auth health desde la IP del servidor; PostgreSQL/PostgREST permanecieron en loopback.
- El ZIP exacto v30 (`dist/NODRIA-Portable-LAN-20261202-v30.zip`, 178.888.954 bytes; SHA-256 `0e30968d807959a357688d99077fd905a606719c09fb9ca61a8a73aac09149ef`) fue extraído y pasó `portable:test` con código 0. Repitió la suite de migraciones/RLS/Auth, recursos, aislamiento, preferencias y archivos compartidos, recuperación, backup/restauración, persistencia y launch/restart/stop. Ubuntu WSL2 obtuvo storefront, asset y Auth health HTTP 200 por `172.30.64.1`; PostgreSQL/PostgREST no escucharon en LAN.
- El ZIP exacto v31 (`dist/NODRIA-Portable-LAN-20261202-v31.zip`, 178.889.893 bytes; SHA-256 `25ca1f77c3965efc18bf22790d63ea51c7d64884a56fb2155454f9b6aee4c4a8`) actualiza la documentación y matriz con el mismo build de aplicación v30. La suite del archivo exacto pasó dos veces; la primera ejecución falló un timeout transitorio al mostrar el montaje en el segundo contexto. El runner ahora comprueba la API de esa sesión, extiende la espera UI y emite diagnósticos; su repetición pasó. No se ha atribuido la causa exacta del primer timeout.
- El ZIP exacto v32 (`dist/NODRIA-Portable-LAN-20261202-v32.zip`, 178.891.942 bytes; SHA-256 `7a82021156180244bf7e3e7f71dd7dce8db18159ca1284255ba9573e0fe25704`) incluye 32 migraciones. Su test aislado creó un event trigger fixture, probó revocación de `EXECUTE` para roles API y confirmó que el trigger seguía ejecutándose; el resto de la suite portable (RLS/Auth, aislamiento, persistencia, backup/restore y lifecycle) pasó con código 0.
- El ZIP exacto v33 (`dist/NODRIA-Portable-LAN-20261203-v33.zip`, 178.894.587 bytes; SHA-256 `16035f3cc935b865a60c6fe6584fc6523d8fcd6bbe830873ac7d65b40c9d7795`) repitió la suite completa con código 0 y cliente Ubuntu WSL2 separado. Verificó las 32 migraciones, ACL del event trigger, RLS, Auth, estado multi-sesión, persistencia, backup/restauración y lifecycle; el cliente virtual descargó portada/asset/Auth health HTTP 200 y los servicios de datos no escucharon en LAN.
- El empaquetador sitúa los chunks estáticos junto al `distDir` compilado. Los 15 JS/CSS referenciados por la portada respondieron HTTP 200 desde el servidor portable extraído.
- La suite incluye la simulación `Host`/`Origin` y ahora una prueba desde el cliente virtual WSL2. No se conectó un ordenador ni teléfono físico ni se comprobó el firewall de otra red.

La herramienta de recuperación también se ejecutó interactivamente desde una extracción Windows: se revocó la sesión existente (0 activas de 1), la contraseña anterior fue rechazada y la nueva autenticó; el evento quedó visible en la auditoría. La conexión WSL2 acredita un cliente virtual separado, no funcionamiento en un Windows limpio, acceso desde equipo/teléfono físico, arranque con Internet bloqueado, concurrencia de stock/pedidos ni producción online. La restauración se ejercitó en instalación temporal; no se certificó recuperación ante fallo de hardware.

## Bloqueos y límites actuales

- El servidor portable sirve HTTP. No hay TLS local integrado ni debe exponerse a redes no confiables.
- El carrito autenticado y las preferencias de cuenta (favoritos, comparación, búsquedas recientes y montajes guardados) residen en PostgreSQL del servidor; v24 verificó esos flujos desde sesiones separadas. Los carritos y preferencias de invitado permanecen en el navegador hasta autenticarse e importarse. La paridad online y desde hardware LAN siguen sin acreditarse.
- Los archivos personales se almacenan en `account_files` como `bytea` en la base PostgreSQL portable y quedan incluidos en el dump de backup. La UI admite JPEG/PNG/WebP/PDF/TXT/CSV hasta 5 MiB por archivo y 100 MiB/100 archivos por cuenta. v24 verificó autorización, aislamiento, descarga entre contextos y restauración de bytes. No hay análisis antimalware ni adjuntos compartidos con organizaciones.
- No se ha aplicado ni probado la migración Supabase remota ni la ruta de Storage online, que requiere `SUPABASE_SECRET_KEY` o `SUPABASE_SERVICE_ROLE_KEY` configurada solo en servidor. No hay adjuntos compartidos con organizaciones ni análisis antimalware.
- La recuperación por correo y self-service no están disponibles en modo portable. La herramienta de consola local ya se verificó en el ZIP v29: invoca una función privada, cambia el hash, revoca sesiones y registra el operador. No ofrece recuperación web ni sustituye la recuperación online por el proveedor de identidad.
- Hay scripts de backup con checksum y restauración controlada que conserva la base anterior; v24 restauró un archivo personal desde el dump en una instalación temporal. Falta una prueba en un Windows limpio.
- `Diagnostico-LAN-NODRIA.ps1` revisa health de la aplicación y bind loopback de PostgreSQL/PostgREST sin modificar el sistema. El test de v27 obtuvo HTTP 200 y listeners internos loopback; no reemplaza un cliente LAN físico ni prueba el firewall.
- No se ha implementado instalación como servicio de Windows. Se incluye un helper opcional de firewall que limita la regla a Node, el puerto web, perfil Private y LocalSubnet; no se ha aplicado en una instalación real.
- Falta probar los flujos de negocio, RLS y concurrencia sobre una base portable aislada; no hay carga 1/5/10/25/50 ejecutada.
- El registro de pruebas anterior, fechado 2026-12-03, observó HTTP 404 y no encontraba el proyecto en las cuentas conectadas. Ese bloqueo se resolvió el 2026-12-12: Vercel Production respondió 200 en rutas públicas y búsqueda Supabase. Auth, RLS remota, Storage y checkout autenticado siguen sin certificar.

## Empaquetado

El empaquetador reproducible es `scripts/portable/package-portable.mjs`, invocable con `pnpm portable:package` o `Generar-Paquete-ZIP.bat`. El nombre nuevo por defecto es `dist/NODRIA-Portable-LAN.zip`; el empaquetador rehúsa sobrescribir ese nombre si ya existe. El ZIP v30 fue el primero que incluyó la corrección del checkout y pasó la suite portable exacta; las validaciones están en `docs/TESTING.md`. Las versiones anteriores conservan nombres únicos; v25 es un intermedio no verificado. Cualquier nuevo ZIP debe recibir nombre único y pasar `portable:test` sobre ese archivo exacto.

Consulta los [manuales de servidor, usuario, seguridad, requisitos y diagnóstico](portable/), y el [registro de ejecución y tareas pendientes](LAN_MODE_EXECUTION.md). No considerar esta edición preparada para producción hasta cerrar las verificaciones pendientes.
