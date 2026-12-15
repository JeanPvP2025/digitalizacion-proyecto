# Testing y gates

## Checkout de invitado — 2026-12-15

- `pnpm exec vitest run tests/integration/commerce/checkout-flow.test.ts` cubre el contrato del endpoint y la separación entre cuenta e invitado.
- `tests/database/guest_checkout.sql` requiere PostgreSQL desechable con todas las migraciones y catálogo con stock. Comprueba repetición idempotente, rechazo de cambios y lectura autorizada desde CRM. También se ejecuta en el runner portable.
- La validación local usó PostgreSQL 16 aislado y terminó correctamente. La prueba E2E conectada con Supabase Auth y confirmación de correo sigue pendiente.

## Windows y calidad — 15 de diciembre de 2026

En `a198c0f`, [calidad](https://github.com/JeanPvP2025/digitalizacion-proyecto/actions/runs/49540760771) aprobó instalación congelada, auditoría de dependencias, tipos, ESLint, 53 archivos y 394 casos Vitest, pruebas Node, 19 E2E y build. El [ZIP exacto](https://github.com/JeanPvP2025/digitalizacion-proyecto/actions/runs/49540761543) aprobó en Windows Server 2022 la instalación y retirada del servicio LocalService, persistencia y backup/restauración, además de los flujos de navegador sin HTTP externo.

La carga de ráfaga con 1, 5, 10, 25 y 50 sesiones autenticadas no tuvo errores. A 50 sesiones y 300 peticiones, p95 fue 253,1 ms, p99 274,7 ms, 359,2 peticiones/s, 594 MiB muestreados, 11 conexiones máximas y cero bloqueos en espera. El runner tenía 4 CPU lógicas y 16 GiB de RAM. Esta medición breve no establece capacidad sostenida. Quedan pendientes LAN física, Windows limpio independiente y aislamiento de red del sistema.

La revisión `9cd44ba` pasó calidad y llegó a la suite exacta en Windows. Tras la comprobación de recuperación, una petición falló sin identificar el endpoint. El runner ahora abre una conexión nueva y registra la ruta y la salud del servicio si falla, sin registrar cuerpos. La suite local sobre el ZIP v78 terminó con código 0. La causa del fallo remoto sigue pendiente de confirmar en CI.

## Revisión de diciembre de 2026

En `8a94965` pasaron calidad y seguridad del runner Windows. El ZIP se construyó y su suite llegó a las comprobaciones de navegador, donde faltaba Chromium. Se añadió la instalación explícita al workflow. La preview respondió 200 en inicio, catálogo, configurador, acceso y cuenta a 390, 768 y 1440 píxeles sin desbordamiento ni errores de página. Ocho imágenes del configurador procedían de un dominio externo y coincidían con fotos incluidas. Se añadió resolución local por URL exacta y pruebas para las 64 fotos. El resultado de la nueva revisión se verificará en CI.

## ZIP exacto v78 — 2026-12-14

- El primer CI del PR falló antes de instalar dependencias con un error de múltiples documentos; el lockfile del commit contiene uno. La causa probable es el defecto de `pnpm/action-setup@v6` que coincide con ese mensaje. Ambos workflows se fijaron a la release firmada v5.0.0 y ahora verifican `pnpm 10.32.1` y que el hash del lockfile no cambie durante el setup. El siguiente CI descubrió `PageProps` faltante porque Next aún no había generado los tipos de rutas; se añadió `pnpm exec next typegen` antes de `tsc`. El runner portable también falló en el `install --offline` temporal al no usar explícitamente el store poblado por pnpm. Ahora calcula ese store desde el repositorio y lo pasa al entorno aislado; en Windows local, `pnpm portable:build` completó una instalación offline de 395 dependencias y un build standalone de 42 rutas. `next typegen` y `tsc` también pasan localmente. Falta CI remoto sobre el nuevo commit.
- `dist/NODRIA-Portable-LAN-20261214-v78.zip`: 195.235.511 bytes; SHA-256 `13eb822dd94baab40a0b6a9855485d6b52a4d801aecd7e6a100dad97dda53753`.
- La suite exacta pasó todos los pasos locales de DB/RLS/Auth/RBAC, estado compartido, concurrencia de checkout, persistencia, backup/restauración y lifecycle. La prueba WSL2 terminó con código 1 por timeout HTTPS de `/` (curl 28). ActiveStore confirmó una regla `Block` TCP de Caddy vinculada a la extracción actual; no se modificó. Informe: `dist/NODRIA-Portable-LAN-20261214-v78-VERIFICATION.md` y `.sha256`.
- No se verificaron Windows limpio/SCM, hardware LAN, Internet bloqueado, cargas 1/5/10/25/50 ni flujos autenticados online.

## Gates de código sobre el árbol actual — 2026-12-14

- TypeScript, ESLint, 52 archivos/389 pruebas Vitest + 35 Node, `pnpm audit` completo (sin vulnerabilidades conocidas), build Next.js 16.5.1 (42 rutas), Playwright demo (19/19), parsing PowerShell (13 archivos), sintaxis Node (19 scripts), fixture del firewall y `git diff --check`: todos terminaron con código 0.
- E2E registró warnings `NO_COLOR`/`FORCE_COLOR` y el mismatch de hidratación `caret-color: transparent` en el formulario B2B. La búsqueda acotada en `app`, `components`, `lib`, `public`, `scripts` y `tests` no encontró la regla; causa aún no atribuida.

## ZIP exacto v77 — 2026-12-14

- `pnpm exec tsc --noEmit`: código 0; `pnpm lint`: 0; `pnpm test`: 52/52 archivos, 389/389 casos Vitest y 35/35 pruebas Node; `pnpm audit --prod --registry=https://registry.npmjs.org`: sin vulnerabilidades conocidas; fixtures de reglas de firewall: código 0. `git diff --check`: código 0 con avisos de conversión LF/CRLF.
- La build online Next.js 16.5.1 (42 rutas) y Playwright demo 19/19 pasaron en una ejecución anterior sobre el mismo código de aplicación; cambios posteriores se limitan a scripts portables, documentación y pruebas, sin cambios a la aplicación web.
- ZIP exacto v77 (histórico): suite local completa y cliente WSL2 terminaron con código 0. WSL2 descargó storefront/assets por HTTPS, registró/autenticó el primer administrador, rechazó una mutación cross-origin y confirmó PostgreSQL/PostgREST solo en loopback. El diagnóstico marcó una regla `Allow` TCP de Caddy más amplia de lo necesario; no se cambió firewall. Informe/hash: `dist/NODRIA-Portable-LAN-20261214-v77-VERIFICATION.md` y `.zip.sha256`.
- El runner v74 fue interrumpido deliberadamente tras 39 minutos sin progreso; no es resultado aprobatorio. v77 pasó la parada bajo `es-ES`. El preflight detecta reglas `Block` coincidentes antes de pedir la creación de una regla `Allow` y conserva la configuración existente.
- El ciclo de servicio SCM completo está configurado en `.github/workflows/portable-release.yml`, pero aún necesita CI Windows en una revisión publicada. No se probaron Windows limpio, LAN física, egress bloqueado, cargas 1/5/10/25/50 ni flujos autenticados online. v78 está probado localmente; su WSL2 exacto quedó bloqueado como describe el apartado anterior.

## ZIP portable exacto v70 — 2026-12-14

## ZIP portable exacto v70 — 2026-12-14

- `dist/NODRIA-Portable-LAN-20261214-v70.zip`: 176.826.528 bytes; SHA-256 `6dc1be7d44ded25b2621dba7123035119082acc14769904e7b9183e3ed28832e`.
- `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261214-v70.zip --lan-address 172.30.64.1 --wsl-distribution Ubuntu`: código 0 sobre extracción aislada del ZIP exacto. Aplicó 36 migraciones, verificó RLS en 43 tablas y recorrió Auth/roles, aislamiento, estado compartido, checkout concurrente/idempotente, persistencia, backup/restore y lifecycle Windows.
- Cliente Ubuntu WSL2 `172.30.66.211` obtuvo HTTP 200 para storefront, asset y Auth health por `172.30.64.1:53763`; PostgreSQL/PostgREST permanecieron en loopback. Los timeouts previos de v69 se registran como intermitencia; no equivalen a LAN física.
- Diez Markdown incluidos: 0 enlaces relativos rotos. Informe detached exacto: [v70](../dist/NODRIA-Portable-LAN-20261214-v70-VERIFICATION.md); sidecar SHA-256 junto al ZIP.
- No se repitieron gates generales de fuente en este ciclo documental. Windows limpio, HTTPS, Internet bloqueado, autenticación Supabase online y carga siguen pendientes.

## ZIP portable exacto v69 — 2026-12-14

- `dist/NODRIA-Portable-LAN-20261214-v69.zip`: 176.822.762 bytes; SHA-256 `e40f2d50d07f4c5e4855ec14362d29fe5cb8d5b699eb6d2fa796bfa4de269ecb`.
- La suite exacta sin cliente WSL2 pasó con código 0 tras extraer el ZIP en sandbox aislado. Incluyó 36 migraciones, 43 tablas RLS, Auth/roles, datos compartidos, aislamiento, checkout concurrente/idempotente, persistencia, backup/restore y ciclo de procesos.
- Dos ejecuciones exactas con WSL2 terminaron con código 1 por timeout al conectar desde Ubuntu a `172.30.64.1` (puertos 64390 y 49796). La app escuchaba en la IP elegida y la prueba local Windows respondía; no se modificó firewall. El diagnóstico no establece la causa exacta de red.
- Nueve Markdown incluidos: revisión de enlaces relativos 0 rotos. Informe detallado: [v69](portable/VERIFICATION-v69.md), que distingue el pase local y el fallo WSL.
- No se repitieron TypeScript, ESLint, Vitest/Node completos, build online ni audit de dependencias en este ciclo.

## ZIP portable exacto v68 — 2026-12-14

- `dist/NODRIA-Portable-LAN-20261214-v68.zip`: 176.819.490 bytes; SHA-256 `80731dbeefa0be09676473ca2f62a4b6c7e02c4e814a8d7501d77279689c9973`.
- Repaquete documental desde `.next-portable-v66`, con hash de aplicación `939921b74d271a4ab02de792fa9c82e88f69df4451dfdb9c5a277d396f50c57c`; incluyó las rutas internas v66/v67 y el empaquetador las validó.
- `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261214-v68.zip --lan-address 172.30.64.1 --wsl-distribution Ubuntu`: código 0 sobre extracción aislada exacta. Pasó migraciones/RLS, Auth, datos compartidos, aislamiento, checkout concurrente/idempotente, persistencia, backup/restore y lifecycle Windows. Ubuntu WSL2 accedió a storefront, asset y Auth health por `172.30.64.1:64475`; DB services solo loopback.
- Evidencia: [informe v68](portable/VERIFICATION-v68.md); el informe detached exacto y el sidecar acompañan al ZIP en `dist/`.
- No se repitieron los gates de fuente en este ciclo. Windows limpio, LAN física, HTTPS, egress bloqueado, autenticación online y pruebas de carga siguen sin verificar.

## ZIP portable exacto v67 — 2026-12-14

- `dist/NODRIA-Portable-LAN-20261214-v67.zip`: 176.813.428 bytes; SHA-256 `9ece0c1df357b7c8b1ccd3367714635445eda3be5f424bc1de40fe6d6191e514`.
- Repaquete documental desde `.next-portable-v66`; el hash del árbol de aplicación coincide con v66 (`939921b74d271a4ab02de792fa9c82e88f69df4451dfdb9c5a277d396f50c57c`).
- La prueba extrajo v67 en un directorio temporal nuevo, aplicó las 36 migraciones, comprobó RLS en 43 tablas y recorrió los flujos locales descritos en el informe. Ubuntu WSL2 obtuvo HTTP 200 en storefront, asset y Auth health a través de `172.30.64.1:60979`; servicios de datos solo en loopback. Código 0.
- El informe detached y sidecar corresponden a este hash exacto. Consulte el [informe v67 incluido](portable/VERIFICATION-v67.md); los archivos detached acompañan al ZIP distribuido.
- El paquete no valida Internet bloqueado, HTTPS local, Windows limpio, hardware LAN físico, servicios autenticados remotos ni carga 1/5/10/25/50.

## ZIP portable exacto v66 — 2026-12-14

- Artefacto: `dist/NODRIA-Portable-LAN-20261214-v66.zip`, 176.809.134 bytes, SHA-256 `0ddef05c0b165645a990b2c3a0740b9a2e6cb362d7cc705b56001aafbfaed4a0`.
- Build aislada `.next-portable-v66`: Next.js 16.5.1, TypeScript y 42 rutas, sin cargar `.env`. El empaquetador verificó firmas/hashes de runtime, creó el inventario de licencias y comparó dos serializaciones del staging por tamaño y SHA-256.
- La suite del ZIP exacto pasó en Windows y con Ubuntu WSL2, tras extraer el artefacto a un directorio temporal nuevo. Incluyó 36 migraciones, 43 tablas RLS, Auth/roles/lockout, recursos locales, aislamiento y estado compartido, checkout concurrente/idempotente, persistencia, backup/restore y lifecycle Windows. WSL2 conectó por la IP host `172.30.64.1:59065`; esto no es una LAN física.
- Gates de source: 52/52 archivos y 389/389 Vitest + 34/34 Node; `pnpm exec tsc --noEmit`, `pnpm lint` y `pnpm audit --prod --registry=https://registry.npmjs.org`: todos código 0. Sin vulnerabilidades conocidas en el audit ejecutado.
- Evidencia portable: [informe detallado incluido](portable/VERIFICATION-v66.md). El informe detached y sidecar v66 acompañan al ZIP distribuido fuera del contenido portable.
- Pendientes: Windows limpio, LAN física, HTTPS local, Internet bloqueado, carga progresiva, despliegue online del árbol actual y suites autenticadas remotas no se validan con este resultado.

## Verificación exacta del ZIP v65 — 2026-12-14

- Tamaño 176.664.572 bytes; SHA-256 `f78d589adea5fb5804d13023a0e68c1b5cf1a0966b7909e41708ff70b187e67f`. v65 es un repaquete documental desde `.next-portable-v64`; la aplicación/runtime no cambian frente a la build v64 ya probada.
- `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261214-v65.zip` y la repetición con `--lan-address 172.30.64.1 --wsl-distribution Ubuntu` terminaron con código 0 tras extraer el ZIP exacto en directorios nuevos.
- La cobertura y los límites son los descritos en el informe detached `dist/NODRIA-Portable-LAN-20261214-v65-VERIFICATION.md`; el sidecar identifica el archivo exacto.

## Revalidación de source y ZIP v64 — 2026-12-14

- `pnpm install --frozen-lockfile`, `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm test`, `pnpm test:e2e`, `pnpm build` y `pnpm audit --registry=https://registry.npmjs.org`: todos código 0. Vitest 52/52 archivos y 389/389 casos; Node 28/28; demo Playwright 19/19; build Next.js 16.5.1 con 42 rutas; audit completo sin vulnerabilidades conocidas.
- Los runners aislados en el árbol actual: connected-domains 6/6; checkout-connected 4/4, incluida recuperación con payload distinto y una única orden; B2B formal 1/1; roles staff 1/1; cliente/B2B 1/1. Una repetición focalizada comprobó que `sessionStorage` no contiene nombre, correo, teléfono, dirección, código postal ni hashes derivados y que se conserva la clave al recibir conflicto. Cada runner aplicó las 36 migraciones en su proyecto efímero y limpió recursos. `pwsh -File tests/helpers/verify-isolated-runner-safety.ps1` pasó.
- v63 (176.661.250 bytes, SHA-256 `9f98e701b449e550541961e0024b89cadbf89f8c28cd70a840f1f89e763e06b5`) queda como referencia histórica anterior al último cambio del cliente checkout.
- La build v64 se compiló en `.next-portable-v64`, desde workspace aislado/offline y sin `.env`; Next.js 16.5.1 completó TypeScript y generó 42 rutas. El empaquetador verificó Node.js 24.22.3 firmado, PostgreSQL 16.16 y PostgREST 16.6 con sus manifiestos y hashes.
- El ZIP v64 exacto (176.663.832 bytes; SHA-256 `9a915b6c22f1530bfca944ed7cead80ef52774e27b1761b42eabe599625199c9`) pasó `pnpm portable:test` en extracción local nueva y la misma suite con cliente Ubuntu WSL2. Ambas ejecuciones terminaron con código 0; el informe detached adyacente registra los comandos y cobertura.
- La suite exacta comprobó 36 migraciones, RLS en 43 tablas, ACL del event trigger, Auth/roles/lockout, 15 assets JS/CSS, 52 imágenes de producto y 64 del PC Builder, datos compartidos multiusuario y aislamiento, checkout concurrente/idempotente, persistencia, backup/restore con checksum y ciclo de procesos Windows. La prueba WSL2 (`172.30.66.211` → `172.30.64.1:57815`) recibió storefront, asset local y Auth health; PostgreSQL/PostgREST solo en loopback.
- La prueba WSL2 acredita tráfico por una interfaz virtual distinta del loopback, pero no una LAN física. No se bloqueó Internet durante estas pruebas: “offline real” sigue sin verificarse. Tampoco se validaron Windows limpio, HTTPS local, servicio Windows o carga progresiva.
- Vercel Production se consultó solo con GET: `/`, `/catalogo`, `/acceso`, `/configurador`, `/checkout` y `/api/search?q=pc` HTTP 200; API `source=supabase`, `total=4`. Sigue en el commit `b44de1c`; no se inició sesión, escribieron datos ni desplegó el código local.
- Advertencias: E2E registra `caret-color: transparent` inyectado en inputs durante hidratación de `/empresas`, sin declaración en el código del producto; origen no atribuido. Persisten avisos Node `NO_COLOR`/`FORCE_COLOR`. Ninguno causó fallo.

## RLS de inventario y suites SQL aisladas — 2026-12-14

- Se detectó que `anon` podía consultar directamente filas de `public.inventory`, exponiendo cantidades físicas y reservadas. La migración forward-only `20261214100000_restrict_public_inventory_access.sql` elimina el acceso a la tabla para `anon` y mantiene la lectura agregada necesaria para catálogo/PC Builder. No se aplicó a remoto.
- En el proyecto efímero `nodria-qa-fad25ede` se aplicaron 36 migraciones y seed. `pnpm dlx supabase@3.6.0 db lint --workdir <sandbox> --schema public,private --level error --fail-on error`: código 0, sin errores de esquema; permanecen dos warnings de configuración Auth deprecada.
- pgTAP ejecutado secuencialmente con `psql -v ON_ERROR_STOP=1`: 8 archivos, 305/305 aserciones. Los 11 SQL planos pasaron secuencialmente, incluido el gate RLS de inventario y los flujos de autenticación/roles, checkout, inventory, procurement, soporte, devoluciones y aislamiento.
- `concurrent-return-review.sql` pasó con dos conexiones autenticadas independientes usando `dblink`: una aprobación produjo un reembolso/evento y la petición que esperaba el bloqueo fue replay idempotente. El script verificó ausencia de colisiones y limpió sus fixtures.
- Tras corregir el acceso público, `tests/integration/pc-builder/catalog.test.ts` pasó 4/4. También pasaron `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm test` (52/52 archivos Vitest, 388/388 casos y 28/28 pruebas Node), `pnpm build` (42 rutas), `pnpm test:e2e` (19/19) y `pnpm audit --prod --audit-level moderate --registry=https://registry.npmjs.org/` (sin vulnerabilidades conocidas).
- E2E volvió a emitir el mismatch de hidratación `caret-color: transparent` en `/empresas`; el atributo no aparece en el árbol fuente y su origen sigue sin atribuirse. También aparecen warnings `NO_COLOR` junto a `FORCE_COLOR`.
- Todo SQL se ejecutó en el contenedor derivado del `project_id` efímero; no se tocó el contenedor local compartido ni Supabase remoto. Las pruebas no acreditan el deployment online ni acceso LAN desde hardware físico.
- ZIP exacto v60 (`dist/NODRIA-Portable-LAN-20261214-v60.zip`): 176.658.222 bytes, SHA-256 `bf68e5ac26b4507b7a615785ea993d14460f5e1f8b918a4a1293bdbebf795e86`. `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261214-v60.zip` terminó con código 0 sobre una extracción temporal nueva: aplicó 36 migraciones, validó RLS en 43 tablas, Auth/roles, aislamientos, 15 assets web, imágenes, carrito/preferencias/archivos multi-contexto, checkout concurrente, persistencia PostgreSQL, seed, backup/restauración y launch/restart/stop Windows. No acredita Windows limpio, LAN física, Internet bloqueado, HTTPS o flujos autenticados online.
- Repaquete documental v61 exacto (`dist/NODRIA-Portable-LAN-20261214-v61.zip`): 176.659.032 bytes, SHA-256 `ccdce496fa6116068f0640f4b394cfcec98040e1a11c6cdf3ca7cee5d24c6518`. `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261214-v61.zip` terminó con código 0 tras extraer el ZIP exacto. Las 36 migraciones se aplicaron; pasaron RLS en 43 tablas, Auth/roles, 15 recursos JS/CSS, imágenes locales, aislamiento y estado compartido multi-contexto, checkout concurrente/idempotente, persistencia, seed, backup/restauración y launch/restart/stop Windows. El test no verifica host remoto, Windows limpio ni LAN física. Ver `dist/NODRIA-Portable-LAN-20261214-v61-VERIFICATION.md`.
- Repaquete documental v62: usa el mismo build de aplicación; incluye la matriz de paridad corregida y el historial v21 etiquetado. El código de salida, hash y cobertura del ZIP v62 exacto constan en `dist/NODRIA-Portable-LAN-20261214-v62-VERIFICATION.md`.

## Revalidación de fuente — 2026-12-12

- `pnpm install --frozen-lockfile`: código 0; `pnpm exec tsc --noEmit`: 0; `pnpm lint`: 0; `pnpm test`: 52/52 archivos Vitest, 388/388 casos y 28/28 pruebas Node; `pnpm audit --registry=https://registry.npmjs.org`: 0 vulnerabilidades conocidas reportadas.
- El build portable `.next-portable-v55` compiló con Next.js 16.5.1 y generó 42 rutas. El ZIP v55 es evidencia histórica/base; el artefacto nuevo se verifica por su ZIP exacto en la entrega actual.
- El ZIP exacto v55 había pasado la suite aislada: 35 migraciones, 43 tablas RLS, Auth/aislamiento, datos compartidos, checkout concurrente/idempotente, persistencia, backup/restore y lifecycle Windows.
- La red del runner portable se comprobó entre contextos del mismo host; no es LAN física, Windows limpio ni Internet bloqueado. No se hicieron escrituras remotas.
- `pnpm test:e2e`: 19/19 en una copia aislada sin `.env` después de la corrección ESM del catálogo. La advertencia de hidratación `caret-color: transparent` reapareció y permanece sin causa atribuida.
- El árbol contiene 109 archivos en `tests/` (20 SQL, 6 runners PowerShell y 65 fuentes `test/spec`); no todas esas suites se ejecutaron. Se añadieron tres pruebas de la guarda de destino SQL (3/3). Cuatro runners PowerShell exigen copia `%TEMP%` con `project_id` `nodria-qa-<8-hex-id>`; parsean y rechazan el repo actual antes de llamar a Docker/API.
- `tests/integration/support-flow/concurrent-return-review.sql` ya no elimina datos con IDs fijos si chocan con filas preexistentes y exige la variable de seguridad `NODRIA_TEST_SANDBOX=on`. Esta SQL no se ejecutó por falta de un PostgreSQL efímero disponible.
- La web Production de Vercel se consultó solo con GET; `/`, `/catalogo` y `/api/search?q=pc` devolvieron 200. No se probó Auth, roles, checkout ni Storage remoto. `docs/RELEASE_READINESS.md` recoge el resultado y los pendientes.

## Vercel Production y paquete exacto v52 — 2026-12-12

- Smoke público de Vercel Production: `/`, `/catalogo`, `/acceso`, `/configurador`, `/checkout`, `/empresas`, `/api/search?q=pc`, `/robots.txt` y `/sitemap.xml` respondieron HTTP 200; la búsqueda informó `source=supabase`, `total=4`. No se crearon cuentas ni pedidos. Esta evidencia no cubre Auth, RLS/roles remotos, Storage ni checkout autenticado.
- Revisión repetida después del retiro de Netlify: las mismas nueve rutas respondieron HTTP 200 desde `https://nodria-academico.vercel.app`; `/api/search?q=pc` informó `total=4`. En el panel autenticado de Netlify, `nodria-academico` ya no aparece en los proyectos del equipo y su URL muestra la página oficial “Site not found”. No hay archivos de configuración de Netlify en el repositorio.
- ZIP exacto canónico `dist/NODRIA-Portable-LAN-20261212-v52.zip`: 178.920.695 bytes; SHA-256 `67dd0eb8b9681548ee2409717b2be628ad09ada80e5851ac45bd12fe7b58bb11`. Reempaquetado reproducible desde `.next-portable-v49` para incorporar la documentación cerrada; la aplicación/runtime no cambió desde v51.
- `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261212-v52.zip`: código de salida 0 sobre extracción efímera exacta. Pasaron 35 migraciones en PostgreSQL aislado, 43 tablas con RLS, invariantes de categorías/auditoría, auth, aislamiento, recuperación/lockout/logout, almacenamiento de archivos, preferencias/carrito multi-contexto, checkout concurrente de última unidad/idempotencia, persistencia tras reinicio, backup/checksum/restore y lifecycle Windows.
- El ZIP exacto anterior v51 (`178.919.980` bytes; SHA-256 `cd2a6f7372fd059287ccec3a6b8be283afc03b1cf6b2b7f64d98f35c6fb0076b`) ejecutó la misma suite con código 0 antes del reempaquetado documental.
- No se ejecutó contra Supabase remoto ni hubo escrituras. La suite no demuestra una máquina Windows limpia, cliente físico en LAN, Internet bloqueado, HTTPS local ni una sesión online autenticada.

## Build de producción no portable y ZIP v47 — 2026-12-03

- `pnpm build` en la copia aislada de E2E, sin archivos `.env`, con `DEMO_MODE=true`, URL/clave Supabase públicas vacías y telemetría desactivada: código 0; Next.js 16.4.6 compiló, TypeScript pasó y se generaron 42 rutas. El runtime portable no estaba habilitado.
- El build no accedió a Supabase/Vercel y no valida variables/callbacks reales ni autenticación conectada. La copia temporal conservó su `.next`; no se tocó el build preexistente del repositorio.
- **ZIP v47:** 178.915.892 bytes; SHA-256 `f1eff65c7ad05c9264c17d21add7ff15e7310b69a18375b8bd5d85a408ca271e`. `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261203-v47.zip` terminó con código 0 sobre el ZIP extraído exacto.
- El v47 es un repaquete documental del build standalone v46, que ya se volvió a construir desde el árbol actual. v46 y v47 pasaron suites portables completas independientes; la matriz del ZIP v47 incluye el estado parcial y no presume cobertura de todo el backoffice.

## Build y suite exacta v46 — 2026-12-03

- `NODRIA_PORTABLE_BUILD_DIR=.next-portable-v46 pnpm portable:build`: instalación congelada offline de 394 dependencias, Next.js 16.4.6, TypeScript y 42 rutas; build aislado, sin cargar archivos `.env`.
- `pnpm portable:package .next-portable-v46`: artefacto `dist/NODRIA-Portable-LAN-20261203-v46.zip`, 178.914.929 bytes; SHA-256 `d9309dca2aed1d30f2e06939076bb80d0f1d49cc2de8060d28511085f0a15ab3`.
- `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261203-v46.zip`: código 0 sobre extracción exacta y nueva. Aplicó 35 migraciones y pasó regresiones SQL de categorías/auditoría, RLS en 43 tablas, seed, Auth, sesiones/aislamiento, archivos y preferencias compartidas, lockout/recovery/logout, checkout concurrente/idempotente, persistencia después del reinicio PostgreSQL y lifecycle Windows con primer administrador, backup, restore y parada.
- La suite usa bases efímeras creadas dentro de un directorio temporal; no accedió a Supabase compartido ni a producción. LAN física, offline con Internet bloqueado, Windows limpio y servicios remotos no forman parte del resultado.

## Runner portable y ZIP v45 — 2026-12-03

- **Fallo investigado:** una suite exacta v45 recibió `ECONNRESET` al registrar el primer administrador; el health posterior respondió HTTP 200. Los servicios seguían activos y no registraron errores de aplicación o DB.
- **Causa del runner:** el cliente global `fetch` mantenía una conexión keep-alive ociosa mientras el test ejecutaba diagnósticos PowerShell. Al superar la vida útil del socket, la siguiente petición podía reutilizarlo y recibir reset.
- **Cambio:** `scripts/portable/portable-test-suite.mjs` consume/valida `status=ok` y `database=ok` de health, usa `Connection: close` para peticiones del lifecycle y comunica el último status/body si expira. Es un cambio del cliente de prueba, no una alteración del protocolo del producto.
- **Regresión focalizada:** el ZIP exacto v45 terminó `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261203-v45.zip --launcher-only` con código 0: alta inicial, backup con checksum, restore, login tras reinicio y stop.
- **Regresión completa:** `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261203-v45.zip` terminó con código 0, sobre extracción efímera nueva. Aplicó 35 migraciones; pasaron integridad SQL/seed, RLS en 43 tablas, Auth, estado de dos sesiones, aislamiento, checkout de última unidad con idempotencia, persistencia, backup/restauración y launcher.
- **Gates de código:** `pnpm lint`, `pnpm exec tsc --noEmit`, `node --check scripts/portable/portable-test-suite.mjs` y `git diff --check` terminaron con código 0. El primer `pnpm test` en paralelo con lint/tipos tuvo un hook timeout aislado (12 tests skipped en ese archivo); sin esa contención, el test focalizado pasó 12/12 y la suite serial pasó 51 archivos/385 Vitest + 28 Node. No se modificaron los timeouts.
- **Artefacto:** v45 no cambió durante esta validación: 178.912.992 bytes; SHA-256 `b2a900c7f1a2282be8195137b043883610ddad883d25216550f80686f880c6db`.

## Integridad de catálogo y auditoría — 2026-12-03

- `pnpm test`: 50 archivos/383 casos Vitest y 28 pruebas Node aprobados. `pnpm lint`, `pnpm exec tsc --noEmit`, `node --check scripts/portable/portable-test-suite.mjs` y `git diff --check`: código 0. Node conserva dos warnings `MODULE_TYPELESS_PACKAGE_JSON` conocidos.
- ZIP exacto v40 (`dist/NODRIA-Portable-LAN-20261203-v40.zip`, SHA-256 `2d6f605fb4c38d5754f7ef9108ecfdfae71719deca4f6ee45ee621de32eddf40`): suite completa con código 0; aplicó 34 migraciones, ejecutó `tests/database/catalog_hierarchy_integrity.sql`, aplicó el `supabase/seed.sql` actual con sus aserciones y pasó Auth/gateway, estado entre sesiones, checkout concurrente, persistencia y backup/restauración.
- ZIP exacto v41 falló en el alta del primer administrador: `ECONNRESET` durante signup mientras health posterior respondía HTTP 200. Causa raíz del falso positivo confirmada en código: health no consultaba PostgreSQL. Se reemplazó por una RPC de solo lectura acotada, que devuelve 503 cuando PostgREST/DB no están listos.
- ZIP exacto v42 (`dist/NODRIA-Portable-LAN-20261203-v42.zip`, 178.910.771 bytes, SHA-256 `0d504a4af8e5cc97777d5e0da9c7240b8f42f98763103496f4c878384d7b6635`): `pnpm portable:test -- --package ...v42.zip` terminó con código 0 sobre ese ZIP extraído a un sandbox nuevo. Aplicó 35 migraciones; pasaron los SQL de ciclos y auditoría, RLS en 43 tablas, seed actual, Auth/RBAC, estado compartido entre contextos, checkout concurrente, persistencia, launcher, backup y restauración.
- `pnpm exec vitest run tests/unit/portable-database-health.test.ts`: 1 archivo/2 pruebas aprobadas; ESLint focalizado y completo, y `pnpm exec tsc --noEmit`: código 0. Tras el registro documental, `pnpm test` terminó con 51 archivos/385 casos Vitest y 28 Node; `pnpm lint`, `pnpm exec tsc --noEmit`, cuatro `node --check` portable y `git diff --check`: código 0. `pnpm audit --prod` contra el mirror configurado falló antes de consultar por falta del endpoint; el audit completo con `--registry=https://registry.npmjs.org` terminó con código 0 y `No known vulnerabilities found`.
- `pnpm portable:build` en `.next-portable-v42` terminó con Next.js 16.4.6 y 42 rutas; `pnpm portable:package` verificó los runtimes. Las actualizaciones documentales se incluyeron en el ZIP v43 (`178.911.915` bytes, SHA-256 `74f6ebc4db8dba07e28a6b774cd3602c186143088029cbb6d1c1da616dc73b7f`); `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261203-v43.zip` volvió a terminar con código 0 sobre una extracción temporal nueva. v43 conserva la misma build de aplicación verificada en v42.
- `pnpm test:e2e` en copia temporal aislada (sin `.env`, `.next`, `.data`, `node_modules` heredado ni symlinks) terminó con código 0: 19/19. Los flujos demo de catálogo, búsqueda, carrito/checkout sin tarjeta, guardias de backoffice, chatbot, teclado y responsive pasaron. El barrido de rutas responsive tardó 1,9 min; no se interpreta como benchmark.
- Durante ese E2E, Next dev registró un mismatch donde Chromium presenta `style="caret-color: transparent"` en inputs/textarea del formulario B2B, ausente de la respuesta SSR esperada. No hay `caret-color`/`caretColor` en app, components, lib, public, scripts ni tests; no se atribuye todavía a la aplicación. La advertencia queda pendiente de atribución, no se oculta. También aparecieron warnings del entorno `NO_COLOR` junto a `FORCE_COLOR`.
- No se ejecutó WSL2 ni una prueba LAN física; tampoco se bloquearon las rutas a Internet del equipo. Las suites pgTAP históricas completas y los flujos SQL de CRM, procurement, soporte/RMA no se reejecutaron.

## Diagnóstico firewall y ZIP portable v37 — 2026-12-03

- Fixtures PowerShell `scripts/portable/tests/firewall-rule-assessment.tests.ps1`: código 0; verifican protocolo TCP/UDP/Any, puerto específico/Any, estado habilitado, acciones Allow/Block y coincidencia de perfil. El parser PowerShell pasó para el diagnóstico, módulo y fixture. `node --check` pasó para runner/empaquetador; `git diff --check` terminó con código 0 (solo avisos preexistentes de normalización LF/CRLF en otros archivos).
- `pnpm portable:build` usó `--offline` en workspace aislado `.next-portable-v37`; Next.js 16.4.6, TypeScript y 42 rutas finalizaron correctamente. El `tsconfig.json` del repositorio no recibió entradas `.next-portable-v37`.
- ZIP exacto `dist/NODRIA-Portable-LAN-20261203-v37.zip`: 178.903.146 bytes; SHA-256 `b121cc657952c329387e8de65f746feee7041a687b8dbe5e4b35facad1b04d73`. La repetición completa pasó las verificaciones portable locales, incluidas 33 migraciones, RLS/Auth, recursos, estado entre sesiones, checkout concurrente, persistencia, backup/restore y lifecycle. Un `ECONNRESET` inicial al alta del administrador fue transitorio/no reproducido; la prueba focalizada de launcher y una segunda suite completa superaron ese tramo.
- La opción WSL2 sobre ese ZIP terminó con código 1 tras pasar todos los checks locales. curl desde Ubuntu `172.30.66.211` a `172.30.64.1:56882` agotó 15 s (HTTP 000). El diagnóstico informó un Block TCP vinculado al ejecutable temporal, perfil Public; la categoría activa de la interfaz no pudo resolverse. No se modificó el firewall. No se repitió la prueba de red para evitar más reglas persistentes asociadas a rutas temporales.
- El runner añade el modo focalizado `--launcher-only` y, ante error HTTP, informa etapa, destino local y health posterior sin registrar credenciales.
- ZIP exacto `dist/NODRIA-Portable-LAN-20261203-v38.zip`: 178.905.763 bytes; SHA-256 `78b5dcb175f725f895b21a6d8b421c0ba1b74218df9e2fe6a58ee2e54d982c09`. `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261203-v38.zip` terminó con código 0 sobre la extracción del archivo exacto. Pasaron 33 migraciones, 43 tablas RLS, Auth/RBAC, recursos, aislamiento multi-sesión, archivos, recovery, checkout concurrente/idempotente, persistencia, backup/restore y lifecycle Windows.
- WSL2 no se ejecutó sobre v38 para evitar la creación de nuevas reglas del sistema para rutas temporales. LAN física, Internet bloqueado, Windows limpio, HTTPS, online remoto y carga de 1/5/10/25/50 usuarios siguen pendientes.
- En el árbol fuente después de las correcciones: `pnpm test` pasó 50 archivos/383 casos Vitest y 28 pruebas Node; `pnpm lint` y `pnpm exec tsc --noEmit` terminaron con código 0; `git diff --check` pasó. Node emitió dos warnings `MODULE_TYPELESS_PACKAGE_JSON` para `lib/quotes/submit.ts` y `lib/commerce/cart.ts`; se conservan visibles y no se atribuyen al cambio LAN.
- ZIP exacto v39 `dist/NODRIA-Portable-LAN-20261203-v39.zip`: 178.906.434 bytes; SHA-256 `f7b355496ccce65d901ccd54dbec919452af4dd9e875828f73ce0a71e86e1870`. `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261203-v39.zip` terminó con código 0 sobre una extracción temporal. Es una actualización documental de v38; pasó la suite local completa. WSL2 no se repitió.

## Checkout SQL concurrente y gates del árbol — 2026-12-03

- `pnpm install --frozen-lockfile`: código 0; lockfile sin cambios.
- `pnpm test`: 50 archivos Vitest/383 casos y 28 pruebas Node, todo aprobado.
- `pnpm exec tsc --noEmit`: código 0. `pnpm lint`: código 0.
- `pnpm build`: código 0 con Next.js 16.4.6; compilación optimizada y generación de 42/42 páginas estáticas. `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY` se fijaron vacías para este build; Next informó que leyó `.env.local`, por lo que este resultado solo acredita compilación y no un build conectado/desplegable.
- `pnpm audit --prod --audit-level moderate` contra el registro configurado falló antes de consultar advisories: `ERR_PNPM_AUDIT_ENDPOINT_NOT_EXISTS` en `registry.npmmirror.com`. Repetido con `--registry=https://registry.npmjs.org/`: código 0, `No known vulnerabilities found`.
- `node --check` del runner portable/empaquetador y parser PowerShell para `Diagnostico-LAN-NODRIA.ps1`: código 0. `git diff --check`: código 0; Git solo informó conversiones LF/CRLF.
- v34, tras añadir el caso de concurrencia, reprodujo `42703` en checkout: `private.place_order` usaba `order_items.sku`. La migración forward-only `20261203100000_fix_checkout_order_item_schema.sql` corrige el contrato. En el ZIP exacto v35, `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261203-v35.zip` terminó con código 0 sobre extracción aislada, aplicó 33 migraciones y pasó el caso concurrente de última unidad, idempotencia, integridad de totales/reservas, persistencia y backup/restore.
- El ZIP v35 no pasó su prueba opcional desde WSL2 hacia NODRIA: dos intentos finalizaron en status 000; las demás comprobaciones del paquete pasaron. La ruta WSL llega a un servidor HTTP temporal en la misma IP virtual, pero no se ha atribuido aún la diferencia al proceso/servidor/firewall. La suite del próximo paquete comprobará la versión ampliada del diagnóstico.
- No se ejecutaron contra bases compartidas/remote ni se certificaron E2E visuales, flujos B2B/CRM/support completos, Internet bloqueado, hardware LAN físico, HTTPS o Windows limpio en esta tanda.

## Revisión SQL y ZIP portable v32 — 2026-12-03

- Se añadió la migración `20261202150000_harden_rls_event_trigger_execute.sql`. Solo actúa si `public.rls_auto_enable()` existe, devuelve `event_trigger` y está enlazada a `pg_event_trigger`; revoca `EXECUTE` a `PUBLIC` y roles API existentes, manteniendo el trigger registrado.
- El runner prepara una función/event trigger descartable en el PostgreSQL de prueba, aplica el paquete y crea una tabla como rol `authenticated`. Así verifica que `anon`, `authenticated` y `service_role` pierden ejecución directa y el trigger sigue disparándose sin conceder privilegios de servidor al rol API.
- ZIP exacto `dist/NODRIA-Portable-LAN-20261202-v32.zip`: 178.891.942 bytes, SHA-256 `7a82021156180244bf7e3e7f71dd7dce8db18159ca1284255ba9573e0fe25704`. `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261202-v32.zip` terminó con código 0 en extracción temporal nueva.
- Resultado: 32 migraciones, RLS en 43 tablas públicas, test del event trigger, assets/Auth/gateway, aislamiento de cuentas, carrito/preferencias/archivos, recuperación offline, persistencia al reiniciar PostgreSQL, backup/checksum/restauración y ciclo launcher Windows pasaron.
- Gates del árbol de trabajo: `pnpm test` (383 Vitest en 50 archivos + 28 Node), TypeScript, ESLint, `pnpm audit` (sin avisos conocidos), `node --check` del runner y `git diff --check` pasaron. Node conserva warnings `MODULE_TYPELESS_PACKAGE_JSON` en `lib/quotes/submit.ts`/`lib/commerce/cart.ts` y el log de error esperado del test de persistencia fallida; no fueron fallos.
- El test no ejecuta el runner contra Supabase remoto ni prueba online, Internet bloqueado, Windows limpio, HTTPS o hardware LAN físico.

## ZIP portable v33 exacto y cliente WSL2 — 2026-12-03

- Artefacto exacto: `dist/NODRIA-Portable-LAN-20261203-v33.zip`, 178.894.587 bytes, SHA-256 `16035f3cc935b865a60c6fe6584fc6523d8fcd6bbe830873ac7d65b40c9d7795`.
- Comando: `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261203-v33.zip --lan-address 172.30.64.1 --wsl-distribution Ubuntu`; código 0 tras extraer exactamente ese ZIP en directorio temporal nuevo.
- Pasaron 32 migraciones, RLS en 43 tablas públicas, revocación del event trigger conservando su ejecución bajo `authenticated`, 15 recursos JS/CSS, imágenes locales (52 catálogo/64 PC Builder), Auth y control de roles, sesiones, lockout, límites Host/Origin, aislamiento de cuentas, carrito/preferencias/archivos entre contextos, recuperación offline, persistencia, backup/checksum/restauración y ciclo Windows start/restart/stop.
- Cliente Ubuntu WSL2 `172.30.66.211` recibió HTTP 200 para storefront, asset local y Auth health a través de `172.30.64.1:57454`; el diagnóstico confirmó que PostgreSQL y PostgREST permanecían en loopback. No se modificó firewall ni router.
- Es una conexión de red virtual, no una prueba con equipo/teléfono físico ni Windows limpio; tampoco acredita Internet bloqueado, HTTPS local, Vercel o Supabase online ni carga/concurrencia de operaciones de negocio.

## Corrección de checkout posterior a v29 — 2026-12-02

- **Causa raíz:** el handler de envío esperaba la sincronización del carrito y después construía `FormData` desde `event.currentTarget`. Tras el `await`, React ya no garantiza que `currentTarget` conserve el formulario. La captura ahora ocurre de forma síncrona antes de la primera espera en `components/storefront/checkout-form.tsx`.
- **Regresión:** en una copia aislada del repositorio, los dos casos enfocados de reseñas y confirmación de checkout pasaron (2/2); la suite demo/UX completa pasó 19/19, incluido el pedido demo sin datos bancarios.
- **Gates del árbol de trabajo:** `pnpm test` (50 archivos Vitest/383 pruebas y 28 pruebas Node), `pnpm exec tsc --noEmit --incremental false`, `pnpm lint` y `pnpm build` pasaron. El build se ejecutó en modo demo, con las variables públicas de Supabase vacías; no es una validación de despliegue conectado.
- **Límite del entregable:** la corrección no está en v29; sí está incluida en v30. La suite del ZIP exacto v30 pasó después de su creación, como se registra a continuación.
- **Advertencia E2E:** el conjunto completo mostró una advertencia de hidratación sobre `caret-color: transparent`. La respuesta HTML cruda de `/empresas` no contiene ese estilo, el DOM inspeccionado antes/después de hidratar no lo tiene y una repetición aislada del flujo B2B no reprodujo el warning. Su origen no queda atribuido.

## ZIP portable v30 exacto — 2026-12-02

- `dist/NODRIA-Portable-LAN-20261202-v30.zip`, 178.888.954 bytes (170,60 MiB), SHA-256 `0e30968d807959a357688d99077fd905a606719c09fb9ca61a8a73aac09149ef`.
- Comando: `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261202-v30.zip --lan-address 172.30.64.1 --wsl-distribution Ubuntu`; código de salida 0 sobre una extracción temporal nueva del ZIP exacto.
- Pasaron 31 migraciones de proyecto, RLS en 43 tablas, gateway/Auth, 15 assets, catálogo anónimo de solo lectura, sesión/roles, bloqueo tras intentos fallidos, carrito/preferencias/archivos aislados y compartidos entre sesiones, recuperación offline, persistencia tras reiniciar PostgreSQL, backup/checksum/restauración, y launch/restart/stop.
- Cliente Ubuntu WSL2 `172.30.66.211` obtuvo HTTP 200 para storefront, asset local y Auth health a través de `172.30.64.1`; PostgreSQL y PostgREST permanecieron en loopback.
- El cambio de checkout se compila dentro de v30. El submit E2E pasó en la suite fuente 19/19; la suite portable exacta no simula un pedido desde UI, por lo que esa prueba no se atribuye al runner portable.
- WSL2 prueba una interfaz de red virtual separada, no un equipo físico, firewall empresarial, Windows limpio o conectividad con Internet deshabilitado.

## ZIP portable v31 exacto — 2026-12-02

- `dist/NODRIA-Portable-LAN-20261202-v31.zip`, 178.889.893 bytes, SHA-256 `25ca1f77c3965efc18bf22790d63ea51c7d64884a56fb2155454f9b6aee4c4a8`. Es una actualización de documentación sobre la misma build standalone de aplicación que v30.
- Primera ejecución del ZIP exacto: código 1 por timeout de 10 s al esperar que la UI del segundo navegador mostrase un montaje. El primer navegador ya había recibido el montaje guardado desde la API de cuenta. No se ocultó el fallo ni se atribuye como corrupción de datos.
- Se mejoró el runner para verificar explícitamente la lectura del montaje desde la API de la segunda sesión, esperar hasta 20 s por su representación y, si falla, imprimir estado HTTP, nombres devueltos y texto visible de la página.
- Repetición del ZIP exacto con el runner anterior y nueva ejecución con el runner instrumentado: ambas terminaron con código 0. La última pasó las 31 migraciones, RLS en 43 tablas, recursos, Auth/RBAC, estados compartidos, recuperación, backup/restauración, launch/stop y acceso WSL2 por IP. La intermitencia original queda registrada; no se ha localizado su causa exacta.
- El runner instrumentado es `scripts/portable/portable-test-suite.mjs`, en el árbol de trabajo. El ZIP no incorpora ese runner anfitrión; incluye la aplicación y sus herramientas runtime.

## Continuación portable multiusuario — 2026-12-02

- `pnpm test`: ✅ 50 archivos Vitest, 383 pruebas y 28 pruebas Node.
- `pnpm exec tsc --noEmit --incremental false`: ✅.
- `pnpm lint`: ✅.
- `pnpm audit --registry=https://registry.npmjs.org`: ✅ sin vulnerabilidades conocidas reportadas.
- `node --check` de empaquetador y runner portable, parser PowerShell y `git diff --check`: ✅ (Git avisó únicamente de finales LF/CRLF en archivos que ya estaban modificados).
- ZIP exacto v24: ✅ migraciones 1–31 sobre PostgreSQL temporal, RLS en 43 tablas públicas, gateway/auth, carrito y preferencias, upload/listado/borrado privado, límites de cuerpo, aislamiento de cuenta, acceso desde dos sesiones de navegador, persistencia al reiniciar PostgreSQL y restauración de bytes/checksum desde backup.
- El runner encontró y corrigió un token de prueba admin revocado por la rotación de refresh-token, y una colisión entre puertos efímeros asignados al mismo test. Ambos fallos eran del runner; el nuevo ciclo v24 terminó con código 0.
- ZIP exacto v27 (`dist/NODRIA-Portable-LAN-20261202-v27.zip`, 178.894.488 bytes, SHA-256 `524ad0f278ec80b6e233ef0b7407eb248eb7bba7b129517572137080927967d0`): ✅ extraído y probado; `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261202-v27.zip` terminó con código 0. Pasaron 31 migraciones, controles RLS/Auth/gateway, archivos entre sesiones e aislamiento, persistencia al reiniciar PostgreSQL, backup/checksum, restauración preservando la base previa, reinicio y parada de procesos registrados.
- Cliente virtual LAN: `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261202-v27.zip --lan-address 172.30.64.1 --wsl-distribution Ubuntu` ✅ código 0. El cliente WSL2 `172.30.66.211` obtuvo portada/assets y auth health HTTP 200 del servidor enlazado a la IP host `172.30.64.1`; la herramienta confirmó que PostgreSQL y PostgREST respondían solo en loopback. La opción de runner usa interfaz virtual y no tocó firewall.
- v27 empaqueta la aplicación portable de v26; esta verificación de red usó el runner actualizado del árbol fuente. El pase no acredita equipo físico, firewall empresarial, Windows limpio, Internet bloqueado, TLS, producción online ni carga/concurrencia de inventario y pedidos.
- ZIP exacto v28 (`dist/NODRIA-Portable-LAN-20261202-v28.zip`, 178.895.750 bytes, SHA-256 `fa41b631b07294fb621afdb876337c1c0327aebe2cfb8c72bc8f3310809b22fb`): ✅ extracción y suite portable completa con código 0. Repitió las 31 migraciones, RLS en 43 tablas, Auth/gateway, aislamiento de cuenta, concurrencia de carrito/registro, preferencias y archivos entre sesiones, reinicio PostgreSQL, backup/checksum, restauración conservando la base anterior y ciclo de launcher. La pasada opcional WSL2 también descargó portada, un asset y Auth health HTTP 200 desde la IP host LAN.
- ZIP exacto v29 (`dist/NODRIA-Portable-LAN-20261202-v29.zip`): ✅ suite portable completa con código 0 tras extraer el ZIP a un directorio temporal. La suite validó recuperación y aislamiento de roles, 31 migraciones de proyecto, RLS en 43 tablas, 15 assets, Auth/gateway, carrito, preferencias y archivos entre sesiones, persistencia, backup/restauración y launch/stop. La prueba WSL2 desde `172.30.66.211` obtuvo HTTP 200 para storefront, asset local y Auth health desde `172.30.64.1`; PostgreSQL/PostgREST siguieron en loopback.
- Recuperación interactiva en Windows, desde una extracción del paquete v29: restablecimiento por SecureString; una sesión previa quedó revocada (`active=0`, `total=1`); la contraseña anterior devolvió HTTP 400 y la nueva HTTP 200; el visor mostró operador, cuenta y evento. Se usaron solo cuentas y contraseñas ficticias.

No se ejecutaron en esta tanda suites que apuntan a Supabase local preexistente o puedan mutar datos compartidos. Tampoco se verificaron Vercel/Supabase remotos, dispositivos físicos LAN, Windows limpio, Internet bloqueado, TLS, servicio Windows ni carga/concurrencia de inventario y checkout.

# Ejecución de verificación LAN/offline — 2026-11-30

- `pnpm test`: ✅ 45 archivos Vitest, 355 pruebas y 28 pruebas Node.
- `pnpm exec tsc --noEmit --incremental false`: ✅.
- `pnpm lint`: ✅.
- `pnpm test:e2e`: ✅ 19/19 en una copia temporal aislada; no se usó el `.data` del workspace porque contiene resultados y datos previos del usuario.
- `pnpm build`: ✅ en esa misma copia aislada, con variables demo y sin credenciales de producción.
- `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261130-v21.zip`: ✅ extracción y ciclo portable aislados; 29 migraciones. Incluye Host/Origin LAN simulado, alta del administrador, auth/roles, las 41 tablas públicas protegidas por RLS, bloqueo de acceso directo a `auth.users`, 52 imágenes del catálogo, 64 imágenes locales del PC Builder, 15 recursos JS/CSS con HTTP 200, persistencia tras reiniciar PostgreSQL, backup/restauración y ciclo de procesos.
- La misma suite verifica el carrito autenticado con RPC, cinco incrementos concurrentes sin pérdida, import idempotente, rechazo de escrituras directas, aislamiento entre cuentas y lectura/actualización del mismo carrito desde dos contextos Playwright independientes con cookies separadas.
- `node --check` de los scripts de build, descarga del runtime, empaquetado y pruebas portables: ✅. Los 14 ejecutables incluidos respondieron con sus versiones esperadas.
- `pnpm audit --registry=https://registry.npmjs.org`: ✅ sin vulnerabilidades conocidas reportadas por el registro.
- Parseo PowerShell de `tests/integration/auth-boundaries/run-local.ps1`: ✅.
- `git diff --check`: ✅.

Límites de esa ejecución de noviembre de 2026: no se ejecutaron runners SQL/RLS contra el Supabase local preexistente ni los runners que mutan ese servicio. No se conectó una segunda máquina/teléfono real, no se desconectó Internet, no se probó hardware Windows limpio, ni se ejecutaron pruebas de carga 1/5/10/25/50 o concurrencia de negocio. La advertencia `caret-color: transparent` se observó en E2E de ese corte; su origen no quedó atribuido. La observación online HTTP 404 fue superada el 2026-12-12 para las rutas públicas de Vercel; los flujos online autenticados siguen pendientes.

El ZIP verificado es `dist/NODRIA-Portable-LAN-20261130-v21.zip`, 178.771.534 bytes (170,49 MiB), SHA-256 `b986196b0c6f8dcf73df0121e9d2e454682fbfd8f6f328286f40e0d4289b348f`. Incluye Node.js 24.22.3, PostgreSQL 16.16 y PostgREST 16.6. La suite se ejecutó desde una extracción temporal y aislada; no usó el `.data` del workspace, no leyó `.env.local` y no modificó los entregables históricos.

No se verificaron en esta ejecución una máquina Windows limpia, Internet físicamente desconectado, cliente LAN/móvil físico, producción online autenticada, migración Supabase remota, Storage, recuperación de contraseña offline, cargas de 1/5/10/25/50 ni concurrencia de pedidos/inventario. El build estándar y E2E 19/19 anotados en registros anteriores son previos a los últimos cambios; no se presentan como validación final v21. La suite portable sí levanta el paquete y prueba los flujos enumerados arriba.

## Tienda propia, reseñas y checkout demo — 2026-10-13

- `pnpm install --frozen-lockfile`, `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm test` (**293 Vitest + 26 Node**), `pnpm test:e2e` (**18/18**), `pnpm build` y `git diff --check`: pasan.
- E2E recorre catálogo interno, producto/reseñas, carrito, checkout aprobado sin tarjeta, formularios públicos, backoffice protegido y responsive móvil/tablet.
- `supabase/migrations/20261013120000_nodria_storefront_checkout.sql` no se ha ejecutado. No se validaron reset, pgTAP, DB lint ni checkout autenticado conectado porque el motor Docker Desktop no estaba activo; la verificación remota queda para después de la aplicación manual.
- Playwright muestra una diferencia de hidratación de `caret-color: transparent` en inputs, sin fallar las pruebas; Windows avisa del cambio de finales LF/CRLF.

## Catálogo real e imágenes — histórico anterior al checkout — 2026-10-13

- `pnpm install --frozen-lockfile`, `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm test` (**289 Vitest + 26 Node**), `pnpm test:e2e` (**17/17**), `pnpm build` y `git diff --check`: pasan.
- Las pruebas de catálogo confirman 64 modelos/MPN con precio fechado y vendedor, foto propia por referencia y ocho modelos por cada clase de PC Builder. Las 64 URLs respondieron `200 image/jpeg` y las 64 imágenes tienen hashes de contenido distintos; Playwright comprobó una foto a través de `next/image`, enlaces a la ficha fuente y vista móvil.
- Las E2E también confirman que NODRIA no inventa stock/reseñas ni simula una venta sobre artículos externos, y recorren destinos internos y overflow en 390/768 px.
- La migración se aplicó en Supabase Production; el operador confirmó 64 modelos, 64 fotos únicas y ocho opciones en cada clase. Commit `8ea5b78` se desplegó con estado Vercel `success`; smoke remoto de `/`, `/catalogo` y `/configurador`: HTTP 200, catálogo/configurador muestran 64 referencias. Esto no sustituye pruebas remotas autenticadas de Auth/RLS/roles.
- Correcciones tras los intentos manuales: PostgreSQL reportó `42601` tanto para la declaración original con `jsonb_to_recordset ... WITH ORDINALITY` como para el `INSERT ... SELECT` posterior. El SQL ahora recorre las especificaciones por índice en PL/pgSQL e inserta con `VALUES`, sin `SELECT` en ese bloque. `node --test tests/catalog-data/verified-reference-catalog.test.mjs` pasa 2/2; Docker no está iniciado, así que la sintaxis no se ha validado contra PostgreSQL local.

## Corte de release remoto — 2026-10-12 (histórico)

- `pnpm install --frozen-lockfile`, `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm test` (**288 Vitest + 39 Node**), `pnpm test:e2e` (**19/19**), `pnpm build` y `git diff --check`: pasan.
- Supabase local: migraciones y seed aplicados; pgTAP **183/183**; DB lint sin errores; auth/RLS HTTP **78/78**.
- Suites aisladas repetidas: checkout conectado **4/4**, dominios conectados **6/6**, B2B **1/1**, customer/B2B responsive **1/1**, roles protegidos **1/1**. Estas pruebas usan proyectos Supabase locales efímeros.
- Producción: HTTP 200 en `/`, `/acceso`, `/configurador`, `/backoffice/crm`; el dominio anterior responde 308 y preserva la URL. No se ejecutaron mutaciones, login por email ni pruebas RLS contra Supabase remoto.
- Browser Playwright contra Production, viewports de 390 px, sin `pageerror` ni overflow horizontal en las rutas comprobadas. La revisión funcional del catálogo encontró 44 fichas/3 marcas y 4–5 opciones PC Builder por clase; esto es un fallo de datos alojados, no de rendering.
- Después del deployment `4905c47`, `robots.txt` y `sitemap.xml` responden 200 y publican exclusivamente `https://nodria-academico.vercel.app` (74 URLs). El dominio anterior devuelve 308 conservando ruta y query.
- Durante `pnpm test:e2e` aparecen avisos `NO_COLOR`/`FORCE_COLOR` y un `caret-color` de hidratación sin origen atribuido; no causaron fallos. El runner de roles mostró errores de escritura del stream al cerrarse mientras el test completó 1/1 y el proyecto efímero se limpió.
- CRM de clientes/pedidos añadido después de ese corte: `pnpm exec tsc --noEmit` y ESLint focalizado pasan. `tests/database/crm_customer_orders.sql` aporta 23 aserciones pgTAP para roles, denegación RLS directa, filtros, aislamiento de staff y payload; pasó localmente después de aplicar la migración en la DB `nodria-commerce`. No se ha ejecutado contra Supabase remoto ni se ha desplegado.

## Smoke check de producción — 2026-10-08

`main` se publicó a Vercel Production desde `4ed17f3` y GitHub informó `success`. Se comprobaron por HTTP con respuesta 200: `/`, `/acceso?next=%2Fmi-cuenta`, `/catalogo`, `/configurador`, `/blog`, `/guias`, `/marcas`, `/categorias`, `/campanas` y `/sitemap.xml`. `/marcas` muestra únicamente NODRIA, señal de que debe comprobarse el dataset remoto. Este smoke check no inicia sesión ni valida escritura, email, RLS o checkout con Auth alojado.

En esta sesión se repitieron instalación congelada, `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm test` (288 Vitest + 39 Node), `pnpm test:e2e` (19/19), `pnpm build` y `git diff --check`; todos pasan. Playwright muestra una diferencia de hidratación `caret-color: transparent` de origen no atribuido y avisos `NO_COLOR`/`FORCE_COLOR` de Windows; no causaron fallos.

## Gates de aplicación

```powershell
pnpm install --frozen-lockfile
pnpm exec tsc --noEmit
pnpm lint
pnpm test
pnpm test:e2e
pnpm build
git diff --check
```

`pnpm test:e2e` ejecuta únicamente los flujos demo/UX y no necesita secretos Supabase. Para checkout conectado se usa el runner aislado desde una copia temporal del repositorio con project_id nodria-qa-<8-hex-id>. El runner y los fixtures rechazan el checkout normal y derivan el contenedor por el project_id:

```powershell
pwsh -File tests/e2e/checkout-connected/run.ps1
```

El runner obtiene claves solo en memoria desde el status de Supabase local, rechaza URLs no loopback, restaura las variables al terminar y limpia fixtures. Cubre aprobado, rechazado, idempotencia, refresh/retry y dos sesiones concurrentes con una unidad. No se ejecutó en este corte porque Docker no estaba disponible; el estado detallado está en docs/RELEASE_READINESS.md.

Integración de profundidad 2026-10-08: `pnpm test` 288 Vitest + 39 Node; `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm build` y `git diff --check` pasan. `pnpm test:e2e` 19/19, incluidas landings de marcas, categorías y selecciones; el barrido comprueba enlaces internos y overflow a 390/768 px. La suite Node incluye landings derivadas del dataset y una matriz PC Builder: 256 combinaciones CPU/placa/RAM/caja, GPU demasiado larga y aviso de margen PSU. `pnpm install --frozen-lockfile` ya había pasado antes de esta ronda; no se añadieron dependencias. Auth aislado 30/30 unit/integration y 6/6 browser; datos de catálogo 19/19 y `node scripts/catalog/generate.mjs --check`. Build incluye `/marcas`, `/marcas/[slug]`, `/categorias`, `/categorias/[slug]`, `/campanas` y `/campanas/[slug]`; sitemap dinámico. Supabase local: reset 19 migraciones+seed; pgTAP `tests/database` 183/183; db lint público/privado sin errores; 96 productos publicados, 27 categorías, 7 marcas y 96 variantes EUR activas. Playwright todavía reporta `caret-color: transparent` durante hidratación sin atribución al código y el entorno Windows avisa del conflicto `NO_COLOR`/`FORCE_COLOR`.

## Rendimiento y accesibilidad medidos

Lighthouse 13.5.0 se ejecutó contra el build de producción local. La portada móvil obtuvo rendimiento 92, accesibilidad 100, mejores prácticas 100, LCP simulado 3,2 s, CLS 0,003 y TBT 50 ms. La traza observada del navegador local registró LCP 557 ms; no se interpreta como dato de campo. El catálogo desktop obtuvo 100 en rendimiento, accesibilidad y mejores prácticas, con LCP 0,6 s, CLS 0,011 y TBT 0 ms. Lighthouse no publicó INP. `docs/PERFORMANCE_AUDIT.md` documenta el perfil de simulación y límites.

Las auditorías de contraste, nombre accesible, tamaño de objetivos táctiles y entrega de imágenes pasan en las dos páginas medidas. Estas dos muestras no certifican el backoffice ni todas las rutas. Lighthouse marca ambas como no indexables porque no se configuró un dominio público y la política local de `robots.txt` bloquea el rastreo deliberadamente.

El bootstrap scripts/demo/assign-staff-roles.ps1 tuvo una ejecución histórica contra Supabase local con cinco cuentas Auth ficticias. En este corte se protegió para aceptar únicamente un sandbox bajo TEMP con project_id nodria-qa efímero; no se volvió a ejecutar ni se modificó ninguna base.

## Supabase/PostgreSQL local

Las pruebas SQL, pgTAP, DB lint y los probes que crean usuarios o fixtures solo se
pueden ejecutar contra un stack Supabase desechable. No se deben ejecutar en el
checkout normal, en el contenedor compartido del equipo ni en un proyecto alojado.
El nombre fijo supabase_db_nodria-commerce no identifica un sandbox y no debe
usarse como destino de pruebas.

Procedimiento requerido:

1. Crear una copia temporal desechable del repositorio bajo %TEMP%.
2. En la copia solamente, establecer en supabase/config.toml un id único con el
   formato nodria-qa- seguido de ocho caracteres hexadecimales.
3. Confirmar que Docker está disponible y que el proyecto de Supabase local usa
   ese id antes de iniciar o reiniciar servicios.
4. Ejecutar migraciones y suites desde la copia temporal, derivando el contenedor
   como supabase_db_<project_id>; nunca fijar el nombre del contenedor compartido.
5. Ejecutar el runner HTTP indicando -ProjectRoot con la copia temporal:
   pwsh -File tests/integration/auth-boundaries/run-local.ps1 -ProjectRoot $sandboxRoot.

El runner de límites Auth/RLS rechaza el checkout normal antes de consultar Docker
o llamar a una API. La guarda exige que la raíz esté dentro de %TEMP% y que el
project_id cumpla el formato efímero. Esta guarda se verificó en este corte; el
runner completo y las suites SQL no se ejecutaron porque Docker no estaba
disponible. No se modificó la base compartida.

Los registros de octubre de 2026 mencionan resultados de suites SQL y probes HTTP
obtenidos entonces en otro corte. Son evidencia histórica y no representan una
ejecución del árbol actual. En esta revisión no se repitieron los resultados de
230 aserciones pgTAP, 78 probes HTTP ni DB lint.

## Qué verifican

- Checkout SQL/E2E: precio/stock de servidor, snapshots, reserva única, estados approved/declined/processing/error, recuperación, payload distinto bajo clave existente, refresh y concurrencia de stock.
- Inventario SQL: autorización warehouse/sales, recepción/ajuste idempotente, conflicto de fingerprint, no consumo de reserva y fulfillment que consume la reserva una sola vez.
- Procurement SQL/rutas: solo fulfillment/superadmin ven proveedores y órdenes; las escrituras usan RPC. Prueba creación/edición/colocación/cancelación, recepción parcial/final vinculada a un movimiento, replay/conflicto por clave, sobre-recepción, archivo de proveedor y permisos de sales/buyer.
- RLS/Auth HTTP: anon, customer A/B, business admin/buyer, catalog, support, sales, fulfillment y superadmin; perfil/pedido/ticket/tenant aislados; escalation y RPCs privilegiadas denegadas; demo no hace fallback conectado.
- B2B formal: owner/admin emite desde cotización aceptada; snapshots, organización, idempotencia, pedido y reserva quedan enlazados. Anticipo demo aprobado deja estado pagado y audita pedido/CRM; rechazo cancela/libera reserva; buyer es denegado y retries no duplican.
- Reviews/RMA: elegibilidad por línea, moderación, intake atómico, límite de cantidades y transitions por RPC.
- Inspección RMA: solo almacén/superadmin, cantidad exacta aprobada, reposición incrementa stock y crea un único ledger, desecho no cambia stock, retry igual incluso después del cierre, payload distinto/segunda disposición denegados y timeline completo.

## Límites pendientes

- La matriz Auth/RLS no cubre CRUD de cada columna/tabla/endpoint para cada rol; `manager` y `marketing` no son roles persistidos y no deben recibir permisos implícitos. Ver `RBAC_MATRIX.md`.
- No se probó configuración Supabase remota, despliegue, secretos de producción o migración remota.
- La suite conectada cubre pedidos en cuenta, autorización B2B, reseña elegible, ticket/mensajes y analytics. El pedido B2B real se prueba en un proyecto Supabase aislado para no dejar fixtures persistentes en el stack compartido.
- Procurement, etapas de fulfillment, emisión B2B formal y anticipo demo, reembolso aprobado e inspección/disposición RMA están integrados. Quedan revisión manual de los roles demo, recorrido browser warehouse autenticado, evaluación visual/performance y pruebas remotas. Facturas/impuestos/pagos de proveedor e integraciones externas están fuera del alcance actual.

# Carga progresiva del servidor portable

El workflow Windows activa `NODRIA_TEST_LOAD=true` al probar el ZIP extraído. También puede activarse al ejecutar `pnpm portable:test -- --package <zip>` en Windows. El runner crea 50 cuentas ficticias y sesiones firmadas respaldadas por la base aislada. Mezcla clientes y gestores comerciales y ejecuta lecturas de preferencias, escrituras de búsquedas y consultas de roles en 1, 5, 10, 25 y 50 usuarios simultáneos. Comprueba la persistencia de cada escritura y el aislamiento de roles.

Las líneas `[LOAD]` recogen latencia media, p95/p99, peticiones por segundo, errores, CPU estimada, memoria y conexiones/bloqueos muestreados, y el tiempo de una consulta PostgreSQL con `EXPLAIN ANALYZE`. Son ráfagas cortas en una sola máquina. El muestreo puede omitir picos y la CPU incluye trabajo de observación. No acreditan capacidad sostenida, hardware mínimo ni rendimiento en una LAN física.

La suite de navegador bloquea solicitudes HTTP a otros orígenes y recursos remotos del optimizador de imágenes. Comprueba el chatbot local y falla si los recorridos probados intentan acceder a recursos externos. Esta prueba no deshabilita Internet en el sistema operativo ni bloquea el tráfico saliente del servidor.

# Validación de compra y experiencia móvil

- `pnpm exec playwright test tests/e2e/mobile-commerce.spec.ts` comprueba navegación con teclado, compra demo hasta el detalle del cliente y desbordamientos en 320, 390 y 768 px.
- `powershell -NoProfile -File tests/e2e/checkout-connected/run.ps1` ejecuta la suite conectada sobre un Supabase efímero. Incluye la consulta del mismo pedido por el cliente y ventas, y el aislamiento frente a otra cuenta. Requiere Docker operativo.
- La suite demo guarda sus pedidos y resultados en un directorio exclusivo bajo la carpeta temporal del sistema. No utiliza los pedidos de `.data` del proyecto.
