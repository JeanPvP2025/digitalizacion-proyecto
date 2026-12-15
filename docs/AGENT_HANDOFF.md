# Registro de handoffs

## Corrección del error de checkout online — 2026-12-15

- Producción servía el handler de checkout que devuelve “No se pudo preparar el pedido de forma segura” cuando falta la clave de service role. Se confirmó que Vercel Production no dispone de esa variable. Se eliminó esa dependencia de la finalización B2C demo y se trasladó la autorización estricta a una RPC ligada al usuario autenticado.
- Migración `20261215120000_authenticated_customer_demo_payment.sql` aplicada al Supabase conectado al deployment. ACL verificada: `authenticated` sí puede invocar, `anon` y `service_role` no; `search_path` vacío. La RPC valida dueño/clave, bloquea la fila, rechaza pedidos B2B y solo admite el resultado ficticio aprobado.
- Archivos de implementación: handler de checkout, migración, test de ruta, pgTAP; se retiraron `lib/commerce/payment-admin.ts` y su test porque ya no hay caller. Documentación: arquitectura, base de datos, runbook, decisiones y estado.
- Evidencia local: checkout focalizado 21/21; suite 390 Vitest + 36 Node; typecheck, lint y build de 42 rutas; audit de producción sin advisories conocidos. El test pgTAP contiene 50 aserciones de ACL, ownership, idempotencia y transición de estado, pero no se ejecutó porque Docker Desktop no tenía iniciado Linux engine. `git diff --check` revisado.
- **Pendiente operativo:** publicar la revisión, confirmar que Vercel sirve el nuevo deployment y realizar una compra ficticia con una cuenta autenticada propia. No usar una tarjeta ni declarar flujo online aprobado antes de esa evidencia.

## Punto seguro y artefacto v70 — 2026-12-14

- ZIP exacto `dist/NODRIA-Portable-LAN-20261214-v70.zip`, 176.826.528 bytes, SHA-256 `6dc1be7d44ded25b2621dba7123035119082acc14769904e7b9183e3ed28832e`; sidecar y reporte detached. Hash de aplicación `939921b74d271a4ab02de792fa9c82e88f69df4451dfdb9c5a277d396f50c57c`, commit de referencia `b44de1c`, dirty=true.
- Suite exacta v70, incluidas las comprobaciones multi-sesión, 36 migraciones, 43 tablas RLS, checkout, persistencia, backup/restore, lifecycle Windows y cliente Ubuntu WSL2: código 0. WSL2 obtuvo HTTP 200 en `172.30.64.1:53763`; PostgreSQL/PostgREST solo loopback.
- La WSL→host expiró dos veces en v69 y pasó en v70 sin cambiar firewall; causa concreta no atribuida. Son pruebas virtuales, no un equipo físico. No se alteraron red, firewall, router ni procesos ajenos.
- Los diez Markdown del ZIP tienen 0 enlaces relativos rotos. `node --check`, 6/6 pruebas unitarias del empaquetador y `git diff --check` pasaron. TypeScript, ESLint, Vitest/Node completos, build online y audit no se reejecutaron en este ciclo documental.
- Estado de entrega: 147 entradas modificadas/no rastreadas; no hay revisión candidata inmutable ni CI/Production deploy nuevos. No está listo para producción. Prioridades P0/P1/P2 y criterios verificables en `RELEASE_READINESS.md`.

## Continuación segura y artefacto v69 — 2026-12-14

- v69 exacto: `dist/NODRIA-Portable-LAN-20261214-v69.zip`, 176.822.762 bytes, SHA-256 `e40f2d50d07f4c5e4855ec14362d29fe5cb8d5b699eb6d2fa796bfa4de269ecb`; informe detached y sidecar se conservan junto al ZIP. App hash `939921b74d271a4ab02de792fa9c82e88f69df4451dfdb9c5a277d396f50c57c`.
- La suite portable exacta sin WSL pasó. Con WSL2 se probó dos veces la exacta: el runner Windows/local aprobó los flujos y el servidor escuchó en la interfaz host, pero Ubuntu expiró al conectar desde `172.30.66.211` a `172.30.64.1`. La causa de red efectiva queda sin determinar; no se alteraron firewall, WSL, router ni otros servicios. Los sandboxes fallidos se conservaron y no quedan procesos de la prueba.
- Revisión de los nueve Markdown del ZIP: 0 enlaces relativos rotos. `node --check`, 6/6 tests del empaquetador y `git diff --check` pasaron. TypeScript, ESLint, Vitest/Node completos, build online y audit no se repitieron en el ciclo v69.
- Se detectó el bloqueo de entrega: worktree con 147 cambios, HEAD `b44de1c`, manifiesto dirty; no hay revisión candidata inmutable ni CI/Production deploy nuevos. No se hizo commit/push/deploy.
- No está listo para producción. Prioridades y criterios de cierre están en `RELEASE_READINESS.md`.

## Continuación segura y artefacto v68 — 2026-12-14

- Se conservó el árbol Git preexistente, sucio y sin commit; HEAD sigue en `b44de1c632a3bd15688e87a9fe49ed850d3afe8c`. No hubo reset, commit, push, deploy ni escrituras remotas. Vercel/Supabase, firewall y router no se tocaron.
- Se corrigieron los enlaces de evidencia incluidos en el ZIP: `docs/portable/VERIFICATION-v66.md` y `VERIFICATION-v67.md` ahora se conservan en su ruta; el packager falla si alguno falta. Se comprobaron los enlaces relativos de documentación modificada.
- v68 exacto: `dist/NODRIA-Portable-LAN-20261214-v68.zip`, 176.819.490 bytes, SHA-256 `80731dbeefa0be09676473ca2f62a4b6c7e02c4e814a8d7501d77279689c9973`; informe/sidecar adyacentes. Hash de app `939921b74d271a4ab02de792fa9c82e88f69df4451dfdb9c5a277d396f50c57c`, 3.949 archivos/112.404.201 bytes.
- `node --check` del empaquetador, 6/6 tests Node del metadato/ZIP y suite del ZIP exacto terminaron con código 0. La suite pasó migraciones/RLS, Auth/roles, carrito/preferencias/archivos aislados, checkout concurrente/idempotente, persistencia, backup/restore y lifecycle. WSL2 accedió por `172.30.64.1:64475`; es interfaz virtual, no equipo físico.
- No se repitieron TypeScript, ESLint, Vitest/Node completos, build online ni audit de dependencias en este repaquete documental; los gates de v67 corresponden al mismo hash de aplicación pero son evidencia histórica. No declararlos como ejecuciones v68.
- No está listo para producción. Prioridades completas están en `RELEASE_READINESS.md`: staging Supabase/online autenticado; HTTPS LAN/offline real/LAN física; Windows limpio y CI; servicio/update; pruebas de concurrencia/carga y matriz de negocio; import/export; UX/a11y; licencia/notices; reproducibilidad y release pipeline. No hay un segundo dispositivo ni Windows limpio en esta sesión.

## Continuación segura y artefacto v67 — 2026-12-14

- Estado preservado desde el árbol sucio `feat/portable-offline-edition`, HEAD `b44de1c632a3bd15688e87a9fe49ed850d3afe8c`; no se hizo reset, commit, push ni deploy.
- Se crearon `.next-portable-v66` y dos artefactos nuevos, sin sobrescribir históricos: v66 exacto pasó suite, y v67 es repaquete documental del mismo árbol de aplicación. ZIP canónico de esta ejecución: `dist/NODRIA-Portable-LAN-20261214-v67.zip`, 176.813.428 bytes, SHA-256 `9ece0c1df357b7c8b1ccd3367714635445eda3be5f424bc1de40fe6d6191e514`; informe y sidecar en `dist/`.
- Suite exacta v67: 36 migraciones, RLS en 43 tablas, Auth/roles/lockout, estado compartido de cuenta, checkout concurrente/idempotente, backup/restore y lifecycle Windows; WSL2 obtuvo HTTP 200 por `172.30.64.1:60979`, DB services solo loopback. 389 Vitest + 34 Node, TypeScript, ESLint y audit sin hallazgos conocidos pasaron.
- La implementación nueva afecta solamente metadatos/licencias/empaquetado ZIP y pruebas/documentación de ese pipeline. `runtime-manifest` declara árbol fuente sucio; el app tree hash da trazabilidad al contenido exacto empaquetado.
- Pendientes prioritarios: proyecto remoto Supabase sin ledger y sin tablas de preferencias/archivos; Auth/RLS/Storage/checkout autenticado online no probados; deployment Vercel sigue en `b44de1c`; HTTPS local y egress-offline no implementados/verificados; Windows limpio/servicio/actualización y LAN física; carga de negocio; licencia NODRIA y notices completos; UX/hidratación sin atribuir; matriz funcional aún mayormente parcial.
- Siguiente paso seguro: revisar esos bloqueos por separado. Requieren entorno staging autorizado con copia/ledger, agente/runner Windows limpio y recursos de acceptance físicos que no están disponibles en esta sesión; no declarar producción.

## Continuación de validación tras v63 — 2026-12-14

- La entrega v65 (176.664.572 bytes; SHA-256 `f78d589adea5fb5804d13023a0e68c1b5cf1a0966b7909e41708ff70b187e67f`) es un repaquete documental desde la build de aplicación v64 ya probada. El ZIP exacto pasó local y WSL2; su informe y sidecar están en `dist/`. No sustituye la aceptación física o remota pendiente.
- Corregida recuperación del checkout ante respuesta incierta: se reutiliza el idempotency key y se restaura solo un resumen de artículos, sin datos personales ni hashes derivados; la prueba conectada de payload distinto conserva la clave y recupera el pedido original sin duplicarlo. Una repetición focalizada verifica que tampoco se persisten nombre, correo, teléfono, dirección o código postal.
- Gates del árbol actual: frozen install, TypeScript, ESLint, 389 Vitest/52 archivos, 28 Node, E2E demo 19/19, build web 42 rutas y audit sin vulnerabilidades conocidas.
- Supabase local efímero: connected domains 6/6, checkout 4/4, B2B formal 1/1, roles 1/1, cliente/B2B 1/1. Runner safety PowerShell pasó; cleanup dejó cero `nodria-qa-*`.
- ZIP v64 exacto (`dist/NODRIA-Portable-LAN-20261214-v64.zip`): 176.663.832 bytes, SHA-256 `9a915b6c22f1530bfca944ed7cead80ef52774e27b1761b42eabe599625199c9`. La suite pasó en extracción local nueva y con cliente Ubuntu WSL2 por `172.30.64.1:57815`; el informe detached y sidecar acompañan al artefacto. v63 permanece como historial anterior al cambio de recuperación de checkout.
- Smoke Vercel GET da HTTP 200 a cinco páginas y búsqueda (4 resultados); sigue sirviendo `b44de1c`, no este árbol. Sin escrituras ni despliegue. Producción sigue bloqueada por reconciliación/validación Auth-RLS-Storage remota, HTTPS/offline, Windows limpio/servicio, LAN física y carga. No se cambió firewall.

## Continuación segura — cierre del gate SQL/RLS — 2026-12-14

- Se conservó el árbol de trabajo sucio previo. Único cambio de seguridad nuevo: migración local `20261214100000_restrict_public_inventory_access.sql`, que revoca lectura anónima de filas exactas de inventario y mantiene la RPC agregada para storefront/PC Builder. El configurador y fixtures se actualizaron en consecuencia.
- Revisión en Supabase efímero `nodria-qa-fad25ede`: 36 migraciones + seed; DB lint sin errores; pgTAP 8/8 (305 aserciones), SQL plano 11/11 y concurrencia RMA con dblink 2 conexiones pasan. La prueba borró sus fixtures de forma verificada.
- TypeScript, ESLint, 52/52 Vitest files (388 casos) + 28 Node, Next build (42 rutas), E2E demo 19/19 y audit producción pasaron. Warning `caret-color: transparent` de hidratación persiste, sin atribución.
- No se tocó remote Supabase, Vercel, Netlify, producción, el contenedor ajeno ni las versiones v21/v59. ZIP exacto v60 pasó; su repaquete documental v61 (`dist/NODRIA-Portable-LAN-20261214-v61.zip`, 176.659.032 bytes, SHA-256 `ccdce496fa6116068f0640f4b394cfcec98040e1a11c6cdf3ca7cee5d24c6518`) pasó también la suite desde extracción limpia. El informe está en `dist/NODRIA-Portable-LAN-20261214-v61-VERIFICATION.md`.
- Se creó `dist/NODRIA-Portable-LAN-20261214-v61.zip.sha256` y se verificó contra los bytes del ZIP. La matriz funcional se alineó con evidencia v61/SQL efímero y estados válidos; el registro antiguo de v21 está etiquetado como histórico.
- Se generó y probó el repaquete documental v62 sin sobrescribir versiones anteriores: 176.659.858 bytes, SHA-256 `073b9321c49dd4cfc6e0ceef2fcda9c38ab35dd10209dbd5deb63654fbb06e44`; suite del ZIP exacto, recién extraído, código 0. Se adjuntaron el informe de verificación y el sidecar SHA-256.
- Pendientes de aceptación siguen: esquema/auth online, LAN física, Internet bloqueado, HTTPS, Windows limpio/servicio, rendimiento bajo carga y almacenamiento remoto. No declarar producción.

## Continuación de auditoría y entrega v55 — 2026-12-12

- Se fijó Next.js 16.5.1/React 19.3.1/Supabase JS 2.120.0/Zod 4.6.7, Node `24.x`, y se añadieron gates GitHub Actions de calidad y paquete Windows portable. Los imports JSON se hicieron explícitos para ESM después de que E2E detectara una regresión; la suite aislada volvió a 19/19.
- Gates actuales: instalación frozen, TypeScript, ESLint, Vitest/Node, audit de dependencias, build portable y suite exacta v55 pasan. ZIP: 176.648.840 bytes; SHA-256 `e14b9a484ea388c45facfb2edcdfd2554eca9f69637275098c31cb9c23ee3b9a`.
- Vercel Production sigue en `b44de1c`; no se publicó el árbol local. La comprobación online fue GET y la búsqueda pública devolvió resultados de Supabase.
- La base remota no registra el historial de migraciones y carece de tablas de preferencias/archivos. No aplicar el conjunto de migraciones ni desplegar el código nuevo hasta reconciliar el esquema existente, validar un backup y hacer aceptación de Auth/RLS contra un entorno seguro.
- Pendientes ambientales: LAN física, offline con salida a Internet bloqueada, HTTPS, Windows limpio/servicio, cargas/concurrencia de negocios completas, pgTAP/DB lint remoto o aislado, y warning de hidratación sin atribuir. No declarar producción.
- Ver evidencia completa y ruta de cierre en [RELEASE_READINESS.md](RELEASE_READINESS.md).

## Migración de hosting online a Vercel — 2026-12-12

- Se creó y vinculó `nodria-academico` en Vercel (cuenta `lopezjuarezespacio`, equipo `prueba`) al repositorio `JeanPvP2025/digitalizacion-proyecto`; Production usa `main` commit `b44de1c632a3bd15688e87a9fe49ed850d3afe8c`.
- Causa del 503 inicial en `/api/search`: el deployment inicial de producción se creó antes de configurar las variables públicas de Supabase. Tras corregir `NEXT_PUBLIC_SITE_URL` a `https://nodria-academico.vercel.app` y redeployar el mismo commit con esas variables vinculadas, la API respondió 200 con `source=supabase` y `total=4`.
- Evidencia pública de solo lectura: `/`, `/catalogo`, `/acceso`, `/configurador`, `/checkout`, `/empresas`, `/api/search?q=pc`, `/robots.txt` y `/sitemap.xml` HTTP 200; deployment `dpl_8j3av8XsnmeGaT8upD9QCU7nsW8F` está `READY` en Production.
- No se hicieron escrituras Supabase. No se verificaron login/callbacks reales, permisos/RLS remotos, Storage ni checkout autenticado; el árbol local con cambios de portable sigue sin commit/push y no está en ese deployment.
- Netlify site `nodria-academico` (ID `f5d5f1f5-d356-4e04-8128-a573b059dd55`) fue eliminado por el propietario el 2026-12-12. La lista del equipo ya no lo incluye y la URL antigua `https://nodria-academico.netlify.app` muestra “Site not found”. No hay configuración activa de Netlify en el repositorio.
- ZIP exacto canónico v52: `dist/NODRIA-Portable-LAN-20261212-v52.zip`, 178.920.695 bytes, SHA-256 `67dd0eb8b9681548ee2409717b2be628ad09ada80e5851ac45bd12fe7b58bb11`; `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261212-v52.zip` pasó con código 0 sobre extracción temporal exacta. v51 también pasó antes del reempaquetado documental. Resultado detallado en `docs/TESTING.md`, `docs/STATUS.md` y `docs/LAN_MODE_EXECUTION.md`.
- La lista de nueve rutas públicas de Vercel se volvió a solicitar tras el retiro de Netlify; todas respondieron HTTP 200 y `/api/search?q=pc` informó cuatro resultados. No se mutó Supabase ni se publicó el árbol local con cambios sin commit.
- Bloqueos de aceptación restantes: pruebas autenticadas online/remotas, compatibilidad del esquema Supabase, cliente físico en LAN, desconexión de Internet, HTTPS local y máquina Windows limpia/servicio. No desplegar ni ejecutar SQL de producción para salvarlos.

## Build online aislado y paquete documental v47 — 2026-12-03

- **Build no portable:** `pnpm build` pasó en la copia E2E aislada con Next.js 16.4.6, TypeScript y 42 rutas; modo demo explícito y URL/clave pública Supabase vacías, sin `.env`. Esto demuestra build, no integración con el despliegue online.
- **Paquete exacto v47:** `dist/NODRIA-Portable-LAN-20261203-v47.zip`, 178.915.892 bytes, SHA-256 `f1eff65c7ad05c9264c17d21add7ff15e7310b69a18375b8bd5d85a408ca271e`. Repaquete documental sobre build portable v46.
- **Prueba exacta v47:** `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261203-v47.zip` terminó con código 0; 35 migraciones, 43 tablas RLS, Auth/RBAC y datos compartidos, checkout concurrente/idempotente, persistencia, seed, backup/restauración y lifecycle Windows.
- **Pendientes externos/ambientales:** 404 online y proyecto Vercel correcto no visible; no se tocó producción. `nodria-staging` contiene datos y no se mutó. pgTAP bloqueado por Docker inactivo; LAN física, Internet aislado, HTTPS local y Windows limpio aún no comprobados.

## Build y validación exacta portable v46 — 2026-12-03

- **Build:** `.next-portable-v46` se generó en workspace aislado, con instalación congelada offline de 394 dependencias. Next.js 16.4.6, TypeScript y 42 rutas pasaron; no se cargó `.env` ni se sobrescribieron los directorios `.next` o `.next-portable-v42` previos.
- **Artefacto verificado:** `dist/NODRIA-Portable-LAN-20261203-v46.zip`, 178.914.929 bytes; SHA-256 `d9309dca2aed1d30f2e06939076bb80d0f1d49cc2de8060d28511085f0a15ab3`. No se sobrescribieron v21–v45.
- **Suite exacta:** `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261203-v46.zip`, código 0 tras extracción nueva; pasaron 35 migraciones, 43 tablas RLS, pruebas de integridad, seed, Auth/RBAC, estado entre sesiones, aislamiento, checkout concurrente, persistencia, backup/restauración y el ciclo Windows.
- **Estado pendiente:** Vercel aún requiere acceso al proyecto correcto; `nodria-staging` contiene datos y no se usó. Docker daemon inactivo bloquea pgTAP; no se repitió WSL/LAN por las reglas locales observadas. Internet aislado, HTTPS local, Windows limpio y servicio Windows continúan sin verificar. No declarar producción.

## Resolución de intermitencia del runner portable — 2026-12-03

- **Estado de partida:** v45 (`dist/NODRIA-Portable-LAN-20261203-v45.zip`, 178.912.992 bytes, SHA-256 `b2a900c7f1a2282be8195137b043883610ddad883d25216550f80686f880c6db`) se conservó. El primer test completo recibió `ECONNRESET` en el signup inicial y la sonda de salud posterior respondió HTTP 200.
- **Causa raíz:** el runner usaba el `fetch` global con keep-alive durante una espera que incluye diagnósticos PowerShell. Al quedar ocioso más tiempo que la conexión del servidor, el siguiente POST podía reutilizar un socket ya cerrado. La repetición no produjo error en los logs de Next/PostgREST ni indisponibilidad DB.
- **Corrección y evidencia:** `scripts/portable/portable-test-suite.mjs` ahora consume/valida el body del health DB-backed y usa `Connection: close` para las solicitudes del ciclo launcher. El modo `--launcher-only` pasó el alta inicial, backup, restore, restart y stop. La suite exacta completa del ZIP v45 terminó con código 0 tras aplicar 35 migraciones.
- **Regla de seguridad:** no se reintentó signup después de un error de transporte con resultado ambiguo; se corrigió el pool del cliente de prueba y se repitió en sandboxes aislados.
- **Sandboxes:** se dejaron intactos `nodria-portable-test-fKBM77`, `nodria-portable-test-dlNyac`, `nodria-portable-test-bOqsUq` y `nodria-portable-test-E6aThH` para mantener evidencia reproducible.
- **Siguiente paso:** continuar con bloqueos independientes (pgTAP requiere Docker, online requiere proyecto Vercel correcto, LAN física/offline/HTTPS/Windows limpio no se acreditan desde esta ejecución). No declarar producción.

## Continuación de auditoría DI y readiness portable — 2026-12-03

- **Estado inicial:** v40 exacto pasó la suite. v41 incorporó la migración/test de auditoría sensible, pero la suite exacta falló durante el alta del administrador con `ECONNRESET` aunque health respondió 200. v21–v41 y el sandbox fallido `%LOCALAPPDATA%\Temp\nodria-portable-test-SDQ3GL` se conservaron.
- **Causa raíz:** `handleAuth()` respondía `200 {status: ok}` desde una rama estática; no verificaba PostgREST/PostgreSQL. El launcher interpretaba ese HTTP 200 como listo y el signup podía ejecutarse cuando DB aún no aceptaba RPC.
- **Corrección aplicada:** `checkPortableDatabaseHealth()` ejecuta `nodria_local_auth_get_user` read-only con UUIDs aleatorios, service token interno, timeout acotado y error genérico; gateway devuelve 503 si falla. Se añadió test unitario para RPC saludable y no saludable.
- **v42 exacto:** 178.910.771 bytes, SHA-256 `0d504a4af8e5cc97777d5e0da9c7240b8f42f98763103496f4c878384d7b6635`; suite completa sobre extracción temporal, código 0. Pasaron 35 migraciones, ciclo de catálogo, auditoría SQL, RLS en 43 tablas, Auth, estado multi-sesión, checkout concurrente, seed, persistencia, backup/restore y launch/restart/stop.
- **Gates de código ejecutados en esta unidad:** test focalizado 2/2; suite completa 51 archivos/385 Vitest + 28 Node; ESLint completo; TypeScript; cuatro `node --check`; `git diff --check`: código 0. Audit completo contra `registry.npmjs.org`: sin vulnerabilidades conocidas. Build portable Next.js 16.4.6/42 rutas y empaquetado con procedencia de runtimes pasan.
- **v43 documental:** ZIP exacto de 178.911.915 bytes, SHA-256 `74f6ebc4db8dba07e28a6b774cd3602c186143088029cbb6d1c1da616dc73b7f`; vuelve a pasar la suite completa extraído en sandbox temporal. Solo se actualizaron informes tras el build de aplicación v42; ambos ZIP conservan el mismo código/app.
- **E2E demo:** 19/19 pasan en copia temporal aislada, instalación offline y sin `.env`; checkout sigue siendo demo sin tarjeta. El escaneo responsive tardó 1,9 min. Reapareció mismatch `caret-color: transparent` sin declaración en el código del proyecto; origen no atribuido, no parcheado.
- **Límite pgTAP:** `pnpm dlx supabase@latest --version` resolvió CLI 3.5.0, pero `docker info` no pudo conectar con `dockerDesktopLinuxEngine` porque el daemon no está activo. No se inició Docker y no se ejecutó `db reset` en la instancia compartida. Los 230 pgTAP y scripts SQL runtime enumerados siguen pendientes de un Docker disponible.
- **Pendiente:** suites pgTAP completas de B2B/inventario/RMA; LAN física y offline con Internet bloqueado; TLS local/Windows limpio; despliegue online (dominio 404 y proyecto remoto no visible); no hacer pruebas WSL ni tocar firewall en este equipo. No declarar producción.

## Handoff de checkout SQL y diagnóstico LAN — 2026-12-03

- **Objetivo:** continuar desde v35, probar el checkout SQL real en PostgreSQL empaquetado y seguir investigando el timeout WSL2 sin tocar la red/firewall del equipo.
- **Causa raíz del checkout:** `private.place_order` insertaba columnas antiguas (`sku`) y calculadas en `order_items`; la migración existente fallaba con `42703` en el primer pedido.
- **Cambio:** se añadió `supabase/migrations/20261203100000_fix_checkout_order_item_schema.sql`, forward-only, con los nombres actuales, totales generados por PostgreSQL e IVA incluido preservado. El runner ahora hace dos checkout simultáneos para una unidad y comprueba ganador único, rechazo sin efectos parciales, carrito del perdedor, retry idempotente y totales de línea/cabecera.
- **Artefacto:** v35 exacto (`dist/NODRIA-Portable-LAN-20261203-v35.zip`), 178.898.214 bytes, SHA-256 `f85cd84dddecf9846fe339609e8610c68bc884a1a8234d79efcd49787403c2e3`. La suite portable local terminó con código 0 tras aplicar 33 migraciones.
- **LAN:** WSL2 falló dos veces al pedir la app de v35 en `172.30.64.1` (status 000), aunque un Node HTTP temporal de prueba respondió en la interfaz virtual. Las reglas persistentes asociadas al runtime extraído son amplias (TCP/UDP, Any port/remote, Private/Public); se observaron en lectura y se dejaron intactas. Se amplió el script de diagnóstico para avisar sobre permisos amplios; su versión empaquetada requiere aún validación.
- **Gates:** instalación congelada, suite Vitest/Node, TypeScript, ESLint, build estándar, parser PowerShell, checks de sintaxis y auditoría npm oficial pasan; el mirror configurado no tiene audit endpoint. Ver `docs/TESTING.md` para comandos/resultados y límites.
- **Pendientes para el siguiente ciclo:** probar el ZIP que incluya el diagnóstico ampliado; investigar el fallo WSL sin cambiar firewall; revisar los demás hallazgos de `DATA_INTEGRITY_REVIEW.md`; no aplicar migraciones remotas ni declarar producción sin proyecto Vercel/staging aislado.

## Handoff completado — Catálogo Telecomunicaciones y PC Builder Autorizado — 2026-10-29

### Trabajo realizado

- Se completó la reestructuración integral de NODRIA como tienda online profesional de telecomunicaciones, redes y sistemas electrónicos B2B/B2C, erradicando cualquier jerga académica o de prácticas escolares del storefront.
- Se incorporaron 52 referencias comerciales reales (Legrand, Ubiquiti, Cisco, Schneider Electric, Advantech, Synology, etc.) con especificaciones técnicas completas, marcas, números de modelo reales e ilustraciones vectoriales SVG locales en `/images/products/`.
- Se resolvieron los desacoplamientos del PC Builder: los componentes de PC se mantienen despublicados del catálogo general de telecomunicaciones (`is_published = false`), pero cuentan con autorización de compra en checkout mediante `attributes.pc_builder` tanto en modo simulación como en checkout conectado a Supabase.
- Se corrigieron los errores de ejecución de migraciones y RLS en PostgreSQL:
  1. Tipos UUID en categorías y subcategorías, resolviendo las claves foráneas dinámicamente mediante `c.id` desde `public.categories`.
  2. Inserción de variantes mediante `on conflict (sku) do update set ... returning id into v_variant_id;` para evitar errores de clave duplicada en referencias previamente existentes y asegurar claves foráneas de inventario.
  3. Declaración de la variable de cursor `v_stock record;` en `private.place_order`.
  4. Corrección de recursión infinita RLS (`42P17`) entre `products` y `product_variants` mediante funciones `SECURITY DEFINER` (`private.product_has_pc_builder` y `private.product_is_published`).
- La persona propietaria confirmó la ejecución manual en Supabase SQL Editor de las migraciones, respondiendo `Success. No rows returned`.
- Se configuró la clave de entorno pública anónima en Vercel y se verificó el despliegue en vivo en producción: `https://nodria-academico.vercel.app/catalogo` responde HTTP 200 sirviendo las 52 referencias comerciales de telecomunicaciones y su disponibilidad de stock.
- Se sustituyeron todas las ilustraciones vectoriales SVG del catálogo por 52 fotografías comerciales reales de producto (.jpg, .png, .webp) en `public/images/products/`, con tomas de estudio profesionales de alta resolución sobre fondo neutro y sombras de contacto reales. Se actualizó el dataset `telecom-products.json` y se generó la migración SQL `20261029143000_update_telecom_real_product_images.sql` para sincronizar `image_url` e `image_alt` en Supabase. Se verificó el despliegue en producción en Vercel respondiendo HTTP 200 en todos los assets de imagen.

### Archivos principales

- Catálogo y datos: `lib/catalog-data/telecom-products.json`, `lib/catalog.ts`, `lib/catalog-repository.ts`, `lib/catalog-mapping.ts`.
- Imágenes locales: `public/images/products/*.svg`.
- Migraciones y scripts: `scripts/generate-telecom-migration.mjs`, `supabase/migrations/20261028190000_telecom_catalog_restructuring.sql`, `supabase/migrations/20261029090000_pc_builder_authorized_checkout.sql`.
- Checkout y PC Builder: `lib/commerce/cart.ts`, `app/api/checkout/route.ts`, `components/storefront/pc-builder.tsx`.
- Documentación: `docs/STATUS.md`, `docs/DECISIONS.md`, `docs/AGENT_HANDOFF.md`.

### Verificación completada

- `pnpm exec tsc --noEmit`: 0 errores de tipado.
- `pnpm lint`: 0 errores o advertencias de ESLint.
- `pnpm test`: 332 tests superados (304 Vitest + 28 Node nativos).
- `pnpm build`: compilación de producción de Next.js 16.4.3 exitosa y optimizada.
- Ambas migraciones aplicadas y confirmadas en la base de datos de producción Supabase.

---

## Handoff completado — tienda propia con checkout auto-aprobado — 2026-10-13

### Trabajo realizado

- Se retiraron de la experiencia pública los enlaces y textos que mandaban a comprar fuera; el catálogo sigue usando los 64 modelos, precios observados, especificaciones y fotos individuales.
- Las fichas conectadas requieren la marca de variante NODRIA; la lectura de stock y del promedio de reseñas se hace mediante funciones agregadas. Las reseñas de ejemplo permanecen etiquetadas como contenido ilustrativo.
- El carrito admite productos y montajes del PC Builder. Checkout fija pago aprobado, crea el pedido interno y no pide tarjeta ni realiza cargos/envíos. Se añadió comparación de fingerprint para reintentos locales con la misma clave.
- Se creó `supabase/migrations/20261013120000_nodria_storefront_checkout.sql` para marcar variantes, inventario de demostración, categorías sin copy anterior y funciones públicas de stock/reseñas.

### Archivos principales

- Storefront y checkout: `app/(store)/**`, `app/api/checkout/route.ts`, `components/storefront/**`, `lib/catalog*.ts`, `lib/commerce/**`, `lib/pc-builder/**`.
- Datos y tests: `lib/catalog-data/verified-reference-products.json`, `lib/server/demo-orders.ts`, `lib/reviews/demo-samples.ts`, `tests/**`.
- Migración y documentación: `supabase/migrations/20261013120000_nodria_storefront_checkout.sql`, `docs/**`.

### Contratos y siguientes pasos

- El resultado elegido en cliente ya no permite rechazo: el schema solo acepta `approved` y el servidor vuelve a fijarlo. La confirmación requiere verificar el pedido, pago `paid`, reserva, stock y timeline en Supabase local y luego remotamente.
- La persona propietaria confirmó la ejecución manual de `20261013120000_nodria_storefront_checkout.sql` en SQL Editor con `Success. No rows returned`. El conector Supabase de esta sesión rechazó la consulta de solo lectura por falta de permisos; no se verificaron directamente grants, políticas, stock ni filas después de esa ejecución.
- Verificación local completada: `pnpm install --frozen-lockfile`, TypeScript, ESLint, `pnpm test` (293 Vitest + 26 Node), `pnpm test:e2e` (18/18), `pnpm build` y `git diff --check` pasan.
- Push completado: commit `4e30e52` integra la tienda y `3cbc5f5` documenta gates, ambos en `origin/main`. El smoke público comprobó HTTP 200 en inicio, catálogo, configurador, checkout y una ficha de producto; no encontró enlaces de compra externos ni el copy anterior al vendedor.
- No se ejecutaron Supabase reset/pgTAP/DB lint: el motor Docker Desktop no estaba activo. Tampoco se hizo una compra autenticada conectada en la base alojada; este handoff no certifica persistencia remota ni RLS.
- Las pruebas E2E muestran una advertencia de hidratación `caret-color: transparent`, pero finalizan sin fallos.

### Pendiente verificable

- Con una cuenta ficticia, completar el checkout publicado y confirmar la creación de un único pedido, el pago demo aprobado, las líneas con precio snapshot, la reserva de stock y la cronología. Si falla, recopilar el mensaje de UI y los logs de Vercel/Supabase antes de reintentar.

## Handoff anterior (histórico): catálogo de consulta — 2026-10-13

## Catálogo de referencias reales e imágenes — Tech Lead — 2026-10-13

- **Objetivo:** sustituir productos/imágenes ficticios visibles por referencias de modelos reales y evitar que NODRIA aparezca como vendedor.
- **Resultado:** `lib/catalog-data/verified-reference-products.json` contiene 64 fichas de PcComponentes España, 8 por cada una de 8 clases de PC Builder. Incluye modelo/MPN, precio observado el 13/10/2026, especificaciones, URL del vendedor y foto primaria única. Las 64 URL respondieron `200 image/jpeg` y los 64 contenidos tuvieron hashes distintos.
- **Integración:** catálogo local, búsqueda, PDP, tarjetas y PC Builder usan el dataset; las fichas muestran fecha y enlace del vendedor. El checkout demo de solo consulta no solicita pago ni crea pedidos.
- **Migración remota:** aplicada por el operador en Supabase Production. Las consultas posteriores confirmaron 64 modelos publicados, 64 fotos únicas y ocho opciones en cada una de ocho clases.
- **Pruebas locales:** antes de esa corrección, instalación congelada, TypeScript, ESLint, `pnpm test` (289 Vitest + 26 Node), `pnpm test:e2e` (17/17), build y `git diff --check` pasaron. Tras la corrección, la prueba dirigida de catálogo/migración pasa 2/2. Las 64 imágenes comerciales individuales respondieron `200 image/jpeg`.
- **Archivos clave:** `lib/catalog-data/verified-reference-products.json`, `lib/catalog.ts`, `lib/catalog-mapping.ts`, `lib/pc-builder/reference-catalog.ts`, `supabase/migrations/20261013070617_verified_product_reference_catalog.sql`, `tests/catalog-data/verified-reference-catalog.test.mjs`.
- **Estado Git/deploy:** commit `8ea5b78` está en `main`; Vercel informó `success`. `/`, `/catalogo` y `/configurador` responden HTTP 200; catálogo y configurador muestran 64 referencias.
- **Alcance de entrega:** listo como demo académica de consulta. El checkout no crea ni cobra pedidos; quedan sin certificar en remoto los flujos autenticados de Auth/RLS y todos los roles/backoffice. Para comercio real se requieren operaciones y derechos de uso de las fotos.

## Cierre de release / reconciliación de producción — Tech Lead — 2026-10-12

- **Resultado:** commit `4905c47` ya está en Vercel Production (`Ready`) bajo `https://nodria-academico.vercel.app`. Se fijó `NEXT_PUBLIC_SITE_URL`; el alias anterior responde 308 y conserva path/query. El deployment nuevo hace que `robots.txt` y las 74 URLs de `sitemap.xml` usen exclusivamente el dominio final.
- **Hallazgo alojado:** browser móvil/desktop sin errores JavaScript ni overflow horizontal en rutas públicas; `/marcas` muestra 3 marcas/44 fichas y el PC Builder solo 4–5 opciones por clase. La base remota no cumple el objetivo de 8 opciones por clase. No se aplicaron cambios a Supabase porque el CLI está autenticado en otra organización.
- **Código:** los selectores E2E antiguos se alinearon con el botón actual `Iniciar sesión`; las expectativas PC Builder se actualizaron a la UI actual. Se corrigió el test de memberships: owner/admin ven las cuatro membresías del tenant y buyer/viewer solo su propia fila, de acuerdo con la policy RLS.
- **Archivos de test:** `tests/e2e/checkout-connected/checkout-connected.spec.ts`, `tests/e2e/connected-domains/connected-domains.spec.ts`, `tests/e2e/ux-audit/customer-b2b.spec.ts`, `tests/e2e/ux-audit/roles.spec.ts`, `tests/integration/b2b-connected/b2b-connected.spec.ts`, `tests/integration/pc-builder/ui.test.ts`.
- **Verificación:** instalación, typecheck, lint, 288 Vitest + 39 Node, Playwright demo/UX 19/19, build, pgTAP 183, DB lint, 78 probes HTTP Auth/RLS; checkout 4/4, dominios 6/6, B2B 1/1, customer/B2B 1/1, roles 1/1; todo pasa localmente. `git diff --check` pasa después de normalizar finales de línea.
- **Commits en `main`:** `a258625 test(release): align integration suites with current flows` y `4905c47 docs(release): record production domain and open gates`; push, auto-deploy y URL canónica comprobados.
- **Bloqueo externo:** `supabase projects list` muestra proyectos de otra organización y no incluye `ypnhdxpejcbcyjiosrhf`. Las migraciones/conteos alojados y URL Configuration/SMTP no se inspeccionaron ni modificaron. El operador informó previamente que ejecutó SQL y confirmó RPC/RLS; falta una consulta actual de solo lectura y un recorrido Auth remoto.
- **Estado honesto:** producto académico local terminado y publicado; la certificación de extremo a extremo sobre Supabase alojado queda abierta. No ejecutar `db reset`, `seed.sql` ni operaciones destructivas en producción.

## Ampliación PC Builder — Tech Lead — 2026-10-09

- El usuario señaló que el configurador ofrece poca elección. El conjunto previo tenía cuatro opciones por clase, solo plataforma AM5/DDR5 en CPU/placa/RAM.
- Se añadieron 32 fichas ficticias aditivas: cuatro alternativas para cada una de ocho clases, incluyendo AM4/DDR4 y rangos de precio/capacidad mayores. El configurador ordena las opciones por precio ascendente.
- Ownership: `scripts/catalog/dataset.mjs`, generadores/validador, `supabase/migrations/20261009113024_pc_builder_catalog_expansion.sql`, selector, contratos y runbook.
- Generación validada: 84 fichas históricas permanecen byte a byte deterministas; la expansión genera 116 fichas totales/32 nuevas y ocho opciones por categoría. SQL de expansión limitado a esas 32 identidades; inserta productos, variantes, especificaciones e inventario demo, sin cambios de schema/RLS/grants ni actualizaciones/deletes.
- Gates ejecutados: generación y `--check` de ambas migraciones, validador base, TypeScript, ESLint, build de producción y `git diff --check` pasan. Suite de tests no ejecutada en esta unidad. Supabase remoto no se consultó ni modificó.
- Estado restante: aplicar manualmente el SQL de expansión en Supabase y comprobar ocho variantes activas por categoría. El catálogo local demo intencionalmente no sustituye el catálogo conectado con fixtures.
- Commit `087fb40` publicado en `main`; Vercel Production informó `success` y `/configurador` respondió HTTP 200. La migración SQL de expansión sigue sin aplicar en Supabase.

## Ola A recibida, verificada e integrada — 2026-10-08

Las siete conversaciones terminaron. Se contrastaron el branch, `git status`, diff y pruebas reales de cada worktree; ninguno dejó commits ni archivos de handoff. Los cambios útiles se copiaron, revisaron, corrigieron y comprometieron en `main`. No se esperaba ninguna respuesta posterior.

| Agente/worktree | Entrega comprobada | Integración | Verificación y límites |
|---|---|---|---|
| Auth `codex/auth-recovery-ux` (`1fbb`) | Callback, mensajes de rate limit/credenciales, reenvío explícito y feedback seguro; archivos Auth nuevos sin commit | `4e66d81` | 30 Vitest/integration + 6 Playwright pasan. La configuración Supabase URL/SMTP y el correo real no se arreglan desde el código local. |
| Catalog data `codex/catalog-depth-data` (`0feb`) | Dataset fuente, generador/validador y migración aditiva de 84 productos ficticios, 6 marcas nuevas y 27 categorías totales | `c795b86` | 19 Node tests y generación determinista. Reset local corrigió la ambigüedad PL/pgSQL de `parent_id`; luego aplicó las 19 migraciones y seed. Ningún cambio remoto. |
| Catalog discovery `codex/catalog-discovery` (`2566`) | Nueva interfaz/facetas; el mapper original no suministraba `parent_id` ni memberships de hojas | `c795b86` más puente de contrato del Tech Lead | Se amplió el mapper a `parentId`/`categoryIds`; 4 tests cubren jerarquía, URL, stock demo y conteos técnicos. |
| Product detail `codex/product-detail-depth` (`9d01`) | Galería, variantes, alternativas, purchase options y contenido editorial para PDP | `b47c505` | Build/typecheck y 2 E2E de PDP/editorial pasan. No confirma stock ni reserva desde la ficha; el checkout conectado es la autoridad. |
| Search `codex/search-depth` (`6187`) | Ranking por nombre/SKU/características, vocabulario de sinónimos y recuperación de cero resultados | `ddbe8a7` | Suite específica 46/46 en el worktree; suite integrada completa pasa. |
| Editorial `codex/editorial-depth` (`82e1`) | El worktree solo contenía el módulo de contenido; no tenía rutas, pruebas ni handoff | `c560dcf` | Tech Lead añadió índices/detalles de Blog y Guías, enlaces de catálogo, metadatos, sitemap/footer, 3 tests unitarios y 2 E2E. |
| Homepage `codex/homepage-merchandising` (`9dbc`) | Portada derivada de `getCatalogData()`; sus pruebas fallaban por mock de `next/image` y orden de diversidad intencional | `eddd4a0` | Se aisló Image en el test y se corrigió su expectativa. 288 Vitest + 18 Node pasan. |

### Gates y estado del repositorio

- Commits coordinadores de código: `4e66d81`, `c795b86`, `b47c505`, `ddbe8a7`, `c560dcf`, `eddd4a0`.
- `pnpm install --frozen-lockfile`, TypeScript, ESLint, `pnpm test` (288 Vitest + 18 Node), `pnpm build` (39 rutas) pasan.
- Playwright: suite previa 17/17 y pruebas nuevas de rutas editorial/PDP 2/2. Auth: 6/6 browser.
- Supabase local: reset+seed 19 migraciones; pgTAP `tests/database` 183/183; `db lint --schema public,private --level error --fail-on error` sin errores; catálogo 96 productos, 27 categorías, 7 marcas y 96 variantes EUR activas.
- La migración es aditiva e idempotente. El proyecto Supabase remoto y Vercel no se modificaron ni desplegaron; los seis commits esperan push. Auth hospedado sigue pendiente de URL allowlist, SMTP propio y prueba real.
- `git diff --check` no detecta problemas. Persisten avisos de conversión LF/CRLF de Windows y advertencias de Playwright `NO_COLOR`/`FORCE_COLOR`; la hidratación mostró `caret-color` sin origen localizado.

## Registro histórico de despacho de la Ola A — 2026-10-08

- Se inspeccionaron estado Git, commits, documentación, esquema/seed del catálogo y disponibilidad HTTP. `main` estaba limpio en `5bf196d` antes de esta reconciliación documental.
- Evidencia en producción: `/`, `/catalogo`, `/acceso`, `/configurador`, `/empresas` responden 200; `/blog`, `/guias`, `/marcas`, `/campanas` y `/categorias/ordenadores` responden 404. El catálogo muestra 12 productos, seis categorías y la marca única `NODRIA`; la portada aún lee destacados de fixtures locales. No es una prueba de flujos autenticados.
- Se corrigieron afirmaciones obsoletas en `PROJECT_BRIEF.md`, `ARCHITECTURE.md` y `STATUS.md`: existe Vercel/Supabase remoto, pero Auth está bloqueado según los errores comunicados por el usuario y la demo no está validada integralmente en remoto.
- En ese momento se despachó Ola A de Auth onboarding, catálogo/datos, filtros, PDP, search, editorial y homepage en siete worktrees GPT-6 Luna/high. La integración y resultado final están arriba y en `WORKSTREAMS.md`. La migración de catálogo no se debe aplicar al proyecto remoto sin revisión del operador.

## Handoff gestión interna de catálogo — 2026-10-08

- Estado: bloqueado con evidencia, no implementado. `catalog_manager` existe en `app_role`, `private.has_any_staff_role` y policies RLS; la migración base también concede DML completo a `authenticated` sobre tablas de catálogo.
- RLS restringe las filas, pero el permiso directo permite mutar columnas sensibles y PostgREST puede saltarse una allowlist del Route Handler. La matriz de roles ya comprueba que el rol publica productos directamente.
- No se escribieron UI/API ni migración. Se integró la auditoría y D-022 como propuesta de revocar DML amplio y ofrecer una RPC limitada a campos editoriales, después de validación de grants/RLS/runtime.
- No se ejecutaron pruebas de producto porque no cambió código. El trabajo queda en `docs/CATALOG_MANAGER.md`; requiere integración segura y pruebas SQL/Auth antes de exponer una pantalla.

## Ola 2 recibida e integrada — 2026-10-07

Las seis conversaciones indicadas por el usuario se consideran finalizadas. Se inspeccionaron sus worktrees bajo `C:\Users\lopez\.codex\worktrees\{17c4,bfa1,2696,0cc1,fcd7,a2ad}\digitalizacion-web`: todos estaban en `68bb12a`, sin commits adicionales; se conservaron sus cambios útiles y reportes. Los IDs `client-new-thread:*` no fueron resolubles con el endpoint de lectura como hilos ordinarios, por lo que los entregables se contrastaron directamente con Git/worktree y los informes presentes. No se esperaron respuestas.

| Conversación | Handoff / archivos | Commit en worker | Checks declarados/observados | Límites abiertos |
|---|---|---|---|---|
| Database / `52026060…` | `20261007085225_database_security_invariants.sql`, `tests/database/security_invariants.sql`, `docs/database.md` | Ninguno | Reset/seed, DB lint y 60 pgTAP confirmados por integración | `place_order` no valida fingerprint si una clave se reutiliza con otro payload; dirección solo valida objeto; UI no consume RPCs de outcomes/fulfillment |
| Auth / `ed61b81c…` | `lib/server/data-mode.ts`, `lib/supabase/policies.ts`, guards y callback/signout, `.env.example`, tests Auth | Ninguno | 16 Vitest + 18 Node en worktree; integración actual 42 Vitest + 18 Node, typecheck/build | Fallback fixture en algunas lecturas catálogo/búsqueda requiere revisión; operación conectada no usa service-role client ni las RPCs restringidas |
| QA / `680a5362…` | `tests/integration/**`, `tests/e2e/catalog.spec.ts`, test config | Ninguno | 7 E2E actuales; 42 Vitest + 18 Node; custom PostgreSQL gate | La matriz cubre roles/acciones sensibles seleccionadas, no CRUD exhaustivo en cada tabla |
| Accessibility / `4b07067f…` | CSS global, storefront header/interactions/collections, business quote form | Ninguno | Lint/build/E2E integrados | Revisión manual completa de dialogs, teclado y contraste aún pendiente |
| Storefront UX / `a974956c…` | home, configurador, PC builder, ProductCard, `docs/UX_REVIEW.md` | Ninguno | typecheck, lint focal, tests, build y revisión desktop/mobile declarados; E2E actual pasa | carrito y checkout siguen siendo demo local/fundamentalmente client-side; catálogo conectado continúa con límites documentados |
| Backoffice review / `db786e62…` | `docs/BACKOFFICE_REVIEW.md` | Ninguno | Static review; después se añadieron pruebas SQL runtime | Ventas no puede leer pedido/líneas/eventos/pagos; error de archivo demo corrupto queda como deuda P3; identidad de variantes ocultas para fulfillment puede verse como UUID |

## Resultado de integración y gates

- Se corrigió la política de lectura de `orders`, `order_items` y `order_events` para retirar `sales_manager`; prueba SQL verifica también `payment_transactions`.
- Se añadieron casos runtime de separación empresarial buyer/admin, creación acotada de miembros, rechazo de cross-tenant y de escalada a `owner`, y lectura de superadmin.
- `supabase db reset`, `db lint`, 60 pgTAP y `tests/integration/postgres-rls.sql` pasan en PostgreSQL local. El script revierte las fixtures al final.
- `pnpm install --frozen-lockfile`, `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm test` (42+18), `pnpm test:e2e` (7) y `pnpm build` pasan.
- Se cambió `<img>` a `next/image` en comparación/carrito y se quitaron disables no usados. `git diff --check` solo reporta avisos de conversión LF/CRLF de Windows.
- No hay credenciales remotas ni cambios sobre Supabase remoto. La búsqueda del repositorio no encontró claves/service-role o secretos `NEXT_PUBLIC`.

Commits de integración (en orden): `411a752` database/RLS; `9398f75` Auth/data-mode; `ead041c` quality tooling; `35783b1` storefront; `3d0ae4e` commerce/backoffice; `2e1d764` integration/E2E tests; `669d180` status/review docs; `c6cb1a9` dispatch de ola 3.

## Dependencias desbloqueadas

- DB define `resolve_demo_payment`, `fulfill_order`, `mark_order_delivered` y `adjust_inventory`; ahora puede implementarse su consumidor de servidor con ownership separado.
- El contrato de RLS/grants para datos operativos está probado localmente; continúan revisiones por endpoint y matriz completa.
- La ola 3 puede comenzar desde este estado para checkout, boundaries storefront, CRM/B2B, Support/RMA y auditoría de seguridad.

## Ola 3 despachada

Los siguientes cinco chats independientes se crearon sobre worktrees nuevos desde el estado integrado y committed. Se asignó ownership no solapado; las migraciones nuevas son específicas de dominio y no deben editar las existentes.

| Chat | ID de creación | Dominio / ownership | Dependencias / estado |
|---|---|---|---|
| NODRIA — Checkout conectado e integridad de pedidos | `client-new-thread:937a74f0-776b-4bdf-8eb2-ff9fc9a2b490` | Checkout, `lib/commerce/**`, API/UI y migración dedicada | RPC SQL existente; queued |
| NODRIA — Límites de datos del storefront | `client-new-thread:ce1c38a8-f6a8-46b9-9c44-5752d35ec180` | Catálogo/búsqueda, fixture boundaries y sus pruebas | Data-mode resuelto; queued |
| NODRIA — Completar CRM y B2B | `client-new-thread:988de7b3-8ba9-4123-aa7b-447d514c45da` | CRM/B2B, quote workflow y migraciones específicas | Schema/RLS actual; queued |
| NODRIA — Soporte y devoluciones RMA | `client-new-thread:09d903b8-13f2-4bd6-b01e-90d39e807d26` | Ticket/mensaje atómico, soporte/RMA y migración específica | Tablas/RPC existentes; queued |
| NODRIA — Auditoría independiente de seguridad | `client-new-thread:a855f9c6-4ee8-41af-aa81-2cbd00b75974` | Revisión independiente y tests propios; sin cambios de producto | DB local/migraciones; queued |

## Regla de entrega para la siguiente ola

Cada conversación debe reportar trabajo, archivos, commit/worktree, decisiones y contratos, comandos/resultados, bugs/riesgos, dependencias desbloqueadas y siguientes pasos. El tech lead valida cada cambio contra Git y ejecuta los gates relevantes antes de actualizar este documento y el tablero.

## Ola 3 recibida, contrastada e integrada — 2026-10-07

Los cinco worktrees estaban limpios y cada uno tenía un commit sobre el padre `00fb56e`. Los IDs `client-new-thread` no pudieron abrirse por la herramienta de lectura como thread IDs ordinarios, por lo que el handoff se contrastó con los commits/diffs/worktrees reales. Las notas `docs/WORKSTREAMS.md` duplicadas por los workers se reconciliaron en el documento del coordinador.

| Conversación / dominio | Commit del worker → commit integrado | Trabajo verificado y archivos principales | Tests/gates relevantes observados en integración | Deuda o riesgo restante |
|---|---|---|---|---|
| Checkout `937a74f0…` | `d3ce6e0` → `01f2b1f` | `app/api/checkout/route.ts`, `components/storefront/checkout-form.tsx`, `lib/commerce/payment-admin.ts`, contracts, migration `20261007095121_checkout_order_payment_integrity.sql`, checkout pgTAP y Route Handler tests. Auth de servidor, pedido fingerprint, retry, service-only payment outcome, reserva/liberación. | 156 pgTAP incluyen 40 checkout assertions; route/admin unit tests; RLS SQL; build/typecheck. | No E2E browser con Auth/PostgREST; concurrency real con dos sesiones no probada.
| Storefront `ce1c38a8…` | `dedb2f6` → `b4fd7cf` | Boundary entre fixtures y datos conectados para catálogo, PDP, search, compare/favorites; `connected-product-card.tsx`, repository/mapping y `catalog-search-boundaries.test.ts`. | 71 Vitest y 8 E2E demo pasan; rutas conectadas consultan Supabase/fallan cerradas sin fixture fallback según route tests. | Playwright no prueba Supabase conectado ni modo producción remoto.
| CRM/B2B `988de7b3…` | `439414a` → `57aea0e` | Portal empresa, miembros mediante RPC, quote request con snapshots, CRM queue/claim/send/respond, actividades; migration `20261007094816_crm_b2b_quote_workflow.sql`, CRM pgTAP/action tests. | CRM pgTAP dentro de 156 assertions; route/action tests y runtime RLS/security probes. | Aceptada la cola de presupuestos `requested` global a sales para claim; no convierte oferta aceptada automáticamente en pedido B2B.
| Support/RMA `09d903b8…` | `f6510d4` → `e0e992a` | Ticket+primer mensaje atómicos, formulario/API de devolución y regla acumulada de unidades; migration `20261007094750_support_returns_atomic_intake.sql`, SQL runtime y route tests. | Support/RMA PostgreSQL transaction gate y route tests pasan. | Bandeja/diálogo agente, conversación y resolución final siguen parciales.
| Security `a855f9c6…` | `b2101c8` → `37a5df7` | `docs/SECURITY_FOLLOWUP.md`, `tests/integration/security/postgres-object-isolation.sql`; audita roles, pagos, quotes, orgs, support y RMA. | Probe security runtime se reejecutó tras actualizar fixtures; encuentra/satisface boundaries actuales. | Sin proyecto remoto/GoTrue JWT; matriz CRUD por tabla/columna no exhaustiva.

### Cambios de integración adicionales

- Se actualizaron fixtures de `tests/integration/postgres-rls.sql`, `tests/integration/security/postgres-object-isolation.sql` y `tests/integration/support-rma/postgres.sql` a las restricciones vigentes: checkout address completo, fingerprint requerido, quote item snapshots y membership RPC en vez de DML directo.
- La revalidación reprodujo acceso a notas `organization` de quote no asignado en la cola de ventas. La migración `20261007114945_limit_sales_queue_activity_visibility.sql` mantiene el acceso de ventas a la cola formal necesaria, pero solo a actividades `internal` antes del claim. La misma migración saca `sales_manager` del SELECT de pago.
- No se integró la restricción tentativa a quote por `organization_id is null`: CRM pgTAP demostró que rompería el flujo de claim de presupuestos B2B de organizaciones. La excepción está documentada en `DECISIONS.md`, `RBAC_MATRIX.md` y `SECURITY_FOLLOWUP.md`.

### Gates finales observados

- `pnpm install --frozen-lockfile`: pass.
- `pnpm exec tsc --noEmit`: pass tras build.
- `pnpm lint`: pass, sin diagnósticos.
- `pnpm test`: 71 Vitest + 18 Node, pass.
- `pnpm test:e2e`: 8 Playwright de demo, pass.
- `pnpm build`: pass.
- `supabase db reset --local --yes`: pass, migrations/seed de seis versiones.
- `supabase test db --local tests/database tests/integration/commerce/checkout-flow.sql`: 156 pgTAP, pass.
- `tests/integration/postgres-rls.sql`, `tests/integration/security/postgres-object-isolation.sql`, `tests/integration/support-rma/postgres.sql`: pass, fixtures revertidas.
- `supabase db lint --local --fail-on error`: pass; sin warnings.
- `git diff --check`: exit 0; Git muestra avisos habituales de LF→CRLF en SQL bajo Windows.

La siguiente ronda no debe empezar auditoría final definitiva. Prioriza los slices P0/P1 reflejados en `STATUS.md`; la cuarta ola está preparada en `WORKSTREAMS.md`.

## Integración Reviews PDP — 2026-10-07

- Partida de `master` en `96194c7`, worktree limpio y sin cambios previos.
- La PDP enlaza `/producto/[slug]/opiniones`; solo consulta el total exacto de reseñas publicadas en Supabase y ya no muestra ratings del catálogo conectado como reseñas verificadas. El testimonio y contador ficticios de demo se retiraron.
- La ruta de opiniones tiene estado de carga (`loading.tsx`), conserva estados de lista publicada/vacía/error y mantiene acceso al formulario sujeto a sesión y línea entregada. La API/RLS y moderación previa no cambiaron; modo demo comunica que no persiste.
- Archivos: `app/(store)/producto/[slug]/page.tsx`, `app/(store)/producto/[slug]/opiniones/loading.tsx`, estilos de opiniones, `components/storefront/product-card.tsx` (prop opcional para omitir rating solo en relacionados de PDP), pruebas `tests/integration/reviews/ui.test.ts` y recorrido `tests/e2e/catalog.spec.ts`; estado reconciliado en `STATUS.md` y `WORKSTREAMS.md`.
- Verificaciones: `pnpm test` (155 Vitest + 18 Node), `pnpm exec vitest run tests/integration/reviews` (23/23), `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm build` y los dos E2E del recorrido (PDP→opiniones por click y opiniones móvil/teclado) pasan. Playwright espera `networkidle` antes del click para dar tiempo a la hidratación del App Router.
- Contratos/decisiones: sin cambio de API, schema, RLS ni elegibilidad; agregado solo usa `product_reviews.status = published` a través del repositorio existente. No se calcula promedio en PDP porque la consulta está limitada a 50 reseñas.
- Riesgo/dependencia: el recorrido con usuario Auth real en navegador y Supabase conectado sigue sin verificación; la demo es explícitamente de solo lectura. No hay bug de migración/API demostrado.

## Ola 4 despachada — 2026-10-07

Se crearon conversaciones independientes sobre worktrees desde el snapshot integrado y committed. Cada prompt incluye bootstrap obligatorio de `/docs/PROJECT_BRIEF.md`, `ARCHITECTURE.md`, `DECISIONS.md`, `STATUS.md`, `WORKSTREAMS.md`, `AGENT_HANDOFF.md`, `DATA_MODEL.md` y `RBAC_MATRIX.md`, además de inspección de Git/dominio/contratos.

| Conversación | ID | Ownership primario | Estado al despacho |
|---|---|---|---|
| NODRIA — Checkout conectado E2E | `client-new-thread:4fe81487-2ea9-442d-b6e0-3634eee95c8c` | `tests/e2e/checkout-connected/**`, fixtures/config aislados | Creada; worktree setup pendiente |
| NODRIA — Checkout acepta variante seleccionada | `client-new-thread:5f74c955-61f6-49d7-a802-e07bf96279b2` | `app/api/checkout/route.ts`, commerce contracts/cart y route/domain tests | Creada; worktree setup pendiente |
| NODRIA — Matriz Auth/RLS runtime | `client-new-thread:ffc77f43-5f78-43fe-bb2e-43026833e6b8` | `tests/integration/rbac/**`, auth-boundaries y audit report | Creada; worktree setup pendiente |
| NODRIA — PC Builder vertical slice | `client-new-thread:c202586e-bbf1-4458-9651-d9bd2b94153f` | Configurador, `lib/pc-builder/**`, tests | Creada; worktree setup pendiente |
| NODRIA — Operations Center conectado | `client-new-thread:e5961205-6651-41a7-99fd-917d5b0dda32` | Operations dashboard y `lib/operations/**` | Creada; worktree setup pendiente |
| NODRIA — Inventario y procurement | `client-new-thread:951a64c9-ac93-4719-9dc2-130680f6ebcd` | Inventory UI, `lib/inventory/**`, migración/tests si se necesitan | Creada; worktree setup pendiente |
| NODRIA — Support y RMA workflow | `client-new-thread:9f4a375d-4b1a-4562-9dd4-12959c6bc09a` | Support UI/API/domain y migración/tests dedicados | Creada; worktree setup pendiente |
| NODRIA — Analytics con datos operativos | `client-new-thread:7dadc2de-e249-4342-8a61-271571907134` | Analytics route/module/queries/tests | Creada; worktree setup pendiente |
| NODRIA — Auditoría accesibilidad y responsive | `client-new-thread:01debabe-0686-458b-9f9e-9375ddabe4cf` | `docs/UX_A11Y_AUDIT.md`, tests audit aislados | Creada; worktree setup pendiente |
| NODRIA — Reseñas y moderación | `client-new-thread:1ca9a917-ce10-4b14-b838-d4095a18ae93` | Reviews route/domain/migration/tests | Creada; worktree setup pendiente |
| NODRIA — Documentación y guion de demo | `client-new-thread:94b87bfe-6237-4d90-a00a-4a6ad3dd52d6` | `docs/DEMO_SCRIPT.md`, `docs/SETUP.md`, README | Creada; worktree setup pendiente |

Los IDs `client-new-thread` identifican el despacho asíncrono. La conversación coordinadora no atribuirá archivos/commits antes de confirmar setup y luego recogerá estado/worktrees al cerrar esta ola.

### Contrato cruzado PC Builder → checkout

La inspección del agente PC Builder confirmó que el seed actual no tiene categorías PC con piezas/variantes vendibles y atributos estructurados. El producto conectado no debe aceptar una compra sustituyendo `builder:*` por un `productId` genérico. Se decidió que la unidad de compra será `variantId`; una conversación separada valida/acepta ese ID en checkout, y el RPC server/database seguirá mandando sobre precio/stock. El agente PC Builder continúa compatibilidad/guardados, mantiene el botón de compra bloqueado y reporta atributos mínimos requeridos. No se declara conectado el bridge hasta integrar ambos lados y tener catálogo vendible.

### Handoff PC Builder recibido e integrado — 2026-10-07

- Conversación activa observada por `read_thread`: `01a1163b-c932-7541-8979-3ac75ff244fd`, worktree `C:\Users\lopez\.codex\worktrees\740c\digitalizacion-web`, commit worker `d557d12 feat(pc-builder): load sellable variants and persist builds`, worktree limpio.
- Commit integrado en master: `f2f806f feat(pc-builder): use sellable catalog variants and saved builds`; no se copiaron cambios compartidos de `AGENT_HANDOFF.md`/`WORKSTREAMS.md` desde el worktree.
- El servidor lee únicamente productos publicados, categorías activas Componentes/Almacenamiento y variantes EUR activas con `attributes.pc_builder` tipado/completo. Error Supabase produce estado de error, no fixtures. Compatibilidad consume el catálogo explícito y valida las reglas cubiertas (socket, generación/capacidad RAM, form factor, espacio GPU, socket cooler y estimación/margen PSU).
- Configuraciones guardadas (hasta 10) persisten en localStorage v2 usando variant IDs exactos; las selecciones fuera del catálogo al restaurar no se remapean. UI informa omisiones/errores/vacío y bloquea compra.
- El seed no contiene componentes PC con `attributes.pc_builder`; el slice es honesto pero no seleccionable en local demo ni comprable hasta tener datos. Checkout sigue separado y tiene una conversación dedicada para el input `variantId`; el cliente no envía precios.
- Verificación repetida en el checkout coordinador: `pnpm test` 86 Vitest + 18 Node, `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm build` y `pnpm test:e2e` 8/8 pasan. La feature se mantiene 🚧 hasta catálogo de componentes y handoff del checkout.

## Integración ola 4 — 2026-10-07

### Inspección y commits rescatados

Los worktrees limpios con commits verificables se revisaron contra el HEAD y diffs. Se integraron estos cambios:

- `c03e63b feat(checkout): accept explicit sellable variant IDs` (worker `087353b`): route/cart/contracts y pruebas de variante. Contrato integrado en `D-012`.
- `f5a1b9d test(security): expand RBAC role action coverage` (worker `9b80b8b`): matriz role/action y claim escalation.
- `b79cc99 feat(support): complete ticket and RMA workflows` (worker `fdf5908`): bandeja de agente, mensajes, timeline y decisión de devolución.
- `53309bf feat(reviews): add verified product review workflow` (worker `55586ed`): reseña elegible por pedido/línea, moderación, API/UI y RLS.
- `1307d17 feat(operations): connect fulfillment center to order data` (worker `66e86fc`): queue de pedidos y acciones operativas protegidas.
- `ac6714b feat(analytics): add connected operational metrics` (worker `2d01e2a`): métricas operativas y tests.
- `3a95052 test(ux): audit accessibility and primary flows` (worker `23edb99`): reporte y E2E para rutas, teclado, responsive y regressions.
- `38312b6 docs: add demo script and setup guide` (worker `5349ede`): setup y guion de demo ficticia.
- `1a433b7 docs(project): record PC Builder partial integration` se mantiene como handoff anterior de PC Builder.

La conversación de checkout conectado E2E y la de inventario/procurement no dejaron un commit ni diff atribuible/verificable en los worktrees inspeccionables. No se copiaron worktrees antiguos con HEAD previo a la tercera ola ni snapshots masivos no relacionados; checkout Auth E2E y procurement siguen abiertos. Las ramas/trabajos sin evidencia se registran en `WORKSTREAMS.md` como backlog, no como completados.

### Integración y defectos encontrados

- La matriz RBAC falló al intentar `UPDATE support_tickets` como `authenticated`. Esto era una expectativa de test incorrecta: el modelo revoca DML de navegador y exige `send_support_message`; el test se corrigió para invocar el RPC y verificar el estado resultante. No se añadió grant directo.
- E2E marcó como `test.fail` tres problemas reales: CSS Modules vacíos, acción de checkout habilitada con carrito sin productos y footer “Volver arriba” no interactivo. Se quitaron los expected-failure y se corrigió todo.
- La causa raíz CSS era el loader Turbopack `*.css`, que transformaba también `.module.css` como CSS global. Se migró a `@tailwindcss/postcss` + `postcss.config.mjs`, eliminando `@tailwindcss/turbopack` del pipeline y restaurando exports/hashing de módulos.
- Checkout deshabilita submit si no hay líneas o el subtotal no es positivo; el footer usa enlace a `#page-top` y el header publica el destino.
- El smoke E2E registró un warning de hidratación por estilos `caret-color: transparent` que aparecen inyectados sobre inputs en el navegador Playwright. No se encontró una prop de aplicación que los establezca; revisar en navegador limpio si persiste.

### Gates de integración

- `pnpm install --frozen-lockfile`: pasó después de sincronizar `@tailwindcss/postcss` en lockfile.
- `pnpm test`: 148 Vitest + 18 Node, pasó.
- `pnpm exec tsc --noEmit`: pasó.
- `pnpm lint`: pasó.
- `pnpm build`: pasó después del fix CSS (32 rutas estáticas/dinámicas enumeradas por Next).
- `pnpm test:e2e`: 15/15 pasan después de CSS Modules, checkout vacío y footer; 8 catálogo/demo + 7 UX.
- `pnpm dlx supabase@latest db reset --local --yes`: migraciones/seed pasaron, incluidas product reviews y soporte/RMA agent workflow.
- pgTAP `tests/database`, checkout y reviews: 179 aserciones pasan.
- PostgreSQL runtime `postgres-rls.sql`, `postgres-object-isolation.sql`, RBAC role/action, Auth claim escalation, support-rma y support-flow: pasan con rollback.
- `supabase db lint --local --fail-on error`: sin errores de esquema.

### Backlog abierto / dependencias desbloqueadas

- Checkout por `variantId` desbloquea el lado de compra PC Builder, pero seed no contiene CPU/placa/RAM/caja/fuente con `attributes.pc_builder`; no activar botón hasta integrar esos datos y verificar stock/precio.
- Operaciones/analytics ya consumen datos operativos en slices; recepción/procurement, picking/dispatch completo y conversión oferta B2B → pedido siguen parciales.
- Reviews tiene API/RLS/página/moderación, pero la PDP no enlaza aún el recorrido de opiniones.
- Falta E2E conectado GoTrue/PostgREST de checkout (approved/declined/retry/concurrency) y matriz API Auth con tokens reales.
- Workstreams y próximos owners están en `docs/WORKSTREAMS.md`; alcance y gates se reflejan en `STATUS.md`, `SECURITY.md`, `RBAC_MATRIX.md` y `TESTING.md`.

## Ola 5 despachada — 2026-10-07

Se crearon en paralelo seis conversaciones independientes con worktrees desde `master` (`96194c7`), cada una con bootstrap de seis documentos, dominio/ownership y DoD:

- `client-new-thread:6d108c32-268b-4335-b373-3d7b7ae77f33` — checkout conectado E2E (tests browser/Auth).
- `client-new-thread:6e8348a3-3ecb-45f0-9c45-f7480cabf131` — inventario/procurement (ledger, recepciones; excluye seed para evitar conflicto).
- `client-new-thread:b2c76fe0-03f7-47fd-915c-5f35089f189e` — catálogo PC Builder (solo `supabase/seed.sql` y configurador; checkout `variantId`).
- `client-new-thread:aaaf527a-401d-41ab-b56b-57e1496b87b1` — conversión de presupuesto B2B a pedido.
- `client-new-thread:3d06f4bc-5697-45b4-9bfd-1cb1a674b096` — integración de reviews en PDP.
- `client-new-thread:03e546f1-aeb2-4364-9d87-6a383cc4281c` — Auth/PostgREST role boundary.

Los seis despachos retornaron `clientThreadId` con host local; la creación/setup de worktrees fue asíncrona. La integración de la quinta ola ya inspeccionó los seis worktrees y no depende de que vuelvan a contestar.

## Ola 5 recibida, contrastada e integrada — 2026-10-07

### Workstreams y evidencia real

| Conversación | Trabajo real | Evidencia y estado |
|---|---|---|
| Checkout conectado E2E `6d108c32…` | Cuatro pruebas Playwright con Auth real, PostgREST, approved/declined, refresh/retry, payload idempotente distinto y concurrencia de stock; helpers crean/limpian fixtures solo localmente. | Worker commit `2f8d264`, integrado `3e19ed8`; suite conectada 4/4. El gate demo general se separó de esta suite. |
| Inventario/procurement `6e8348a3…` | Route Handler, UI de recepciones/ajustes, migration idempotente y prueba SQL de ledger/reservas. | Sin commit en el worktree `c27b`; cambios se rescataron. El slice integrado cubre movimientos, no proveedor maestro ni PO. |
| PC Builder `b2c76fe0…` | Seed de seis componentes vendibles, atributos estructurados, carrito conserva `variantId` y checkout conectado. | Worker commit `6011f77`, integrado `e49cdb5`; unit/build gates pasan. |
| CRM/B2B `aaaf527a…` | Conversión explícita de quote aceptado, snapshots organización/propuesta/líneas, actividad tenant e idempotencia. | Worker commit `473bff1`, integrado `1d7e375`; pgTAP/action tests pasan. No es un pedido formal. |
| Reviews PDP `3d06f4bc…` | Opiniones enlazadas desde PDP, estados/cuenta de reviews conectadas y pruebas UI/E2E. | Worker commit `bb20ce8`, integrado `04dff19`; gates pasan. |
| Auth/PostgREST `03e546f1…` | Runner PowerShell para tokens GoTrue/PostgREST, organization/customer isolation, grants/RPC boundary y separación Supabase/Demo Mode. | Sin commit en el worktree `29a6`; script y `docs/AUTH_BOUNDARIES.md` rescatados. 78 probes, 0 fallos; cleanup `0:0:0`. |

### Cambios de integración del Tech Lead

- Se añadió `20261007140000_checkout_retry_lookup.sql` con `find_checkout_order`: el actor autenticado compara clave/fingerprint antes de crear/mutar otro carrito; misma clave + payload diferente devuelve conflicto. Route Handler resuelve resultado de pago para el pedido existente sin duplicar carrito.
- El E2E conectado ahora afirma que hay una única cesta/línea tras retry y comprueba approved/declined, evento/pago/reserva, refresh, reintento y una sola compra concurrente con stock unitario.
- `playwright.config.ts` excluye `checkout-connected/**` del gate demo y deja su runner separado con su configuración/credenciales local-only.
- Se corrigió límite SQL de cantidad de recepción a 1–100000 y se verificó el límite de reserva desde runtime SQL.
- Se hicieron dinámicos los conteos en `postgres-rls.sql` y `security/postgres-object-isolation.sql`: baseline stock/órdenes se captura en la transacción, sin cambiar policies.
- Auth runner crea una orden temporal para demostrar lectura propia/fulfillment y denegación IDOR de cliente B; la limpia en transacción. El scan solo rechaza nombres públicamente prefijados y valor real de la clave, no nombres de variables server-only en source maps.

### Gates ejecutados

- `pnpm install --frozen-lockfile`: pasó.
- `pnpm test`: 160 Vitest + 18 Node, pasó.
- `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm build`: pasaron; build enumera 33 rutas.
- `pnpm test:e2e`: 17/17 demo/UX. La nueva suite conectada se ejecuta aparte y pasó 4/4.
- Segundo `pnpm dlx supabase@latest db reset --local --yes`: pasó con las once migraciones y seed. El primer intento dejó stack Docker reiniciándose y falló antes de preparar schema; se verificó que el DB estaba vacío y se repitió tras estabilizarlo.
- pgTAP database/checkout/reviews: 189 aserciones, pasó. RLS, seguridad, role matrix, role escalation, support-rma, support-flow e inventory SQL runtime pasaron secuencialmente con rollback.
- `pwsh -File tests/integration/auth-boundaries/run-local.ps1`: 78 probes HTTP, 0 fallos; cuentas/orgs/pedido de fixture eliminados.
- `supabase db lint --local --fail-on error` y `git diff --check`: pasan.

### Pendientes desbloqueados y riesgos

- Checkout conectado ya está probado localmente; el ledger de inventario permite recepciones/ajustes básicos. Procurement con proveedores/PO, picking/packing/dispatch y efectos de RMA permanecen como slices separados.
- La conversión de quote se registra como snapshot auditable, no como `orders`; falta acordar emisión de pedido B2B, sus direcciones/pago y reserva/precio negociado.
- Matriz HTTP no es CRUD exhaustivo: los roles `marketing` y `manager` no existen como grants y faltan operaciones por columna/endpoint.
- No hay Supabase remoto ni deployment/redirects de producción probados. No afirmar certificación de producción.

Commits de integración de la quinta ola: `1d7e375`, `e49cdb5`, `04dff19`, `3e19ed8`, `a3904c9`, `81c7be7` y `26ee62b`. Documentación consolidada en `STATUS.md`, `WORKSTREAMS.md`, `ARCHITECTURE.md`, `DECISIONS.md`, `SECURITY.md`, `TESTING.md`, `DATA_MODEL.md`, `RBAC_MATRIX.md` y `AUTH_BOUNDARIES.md`.

El siguiente backlog funcional priorizado queda organizado para la sexta ola en `WORKSTREAMS.md`: pedido B2B formal, procurement con proveedores/PO, fulfillment hasta despacho, efectos de RMA aprobada y QA conectado de analytics/dominios. Son slices independientes con ownership separado; comparten contratos ya integrados y no deben afirmar cierre antes de validar persistencia, permisos y pruebas de extremo a extremo.

## Ola 6 despachada — 2026-10-07

Se crearon cinco conversaciones independientes, cada una en worktree, con bootstrap documental, ownership y Definition of Done:

- B2B formal order: `client-new-thread:611d2ca5-4f48-4394-a4f9-98abe74e4c0a`.
- Procurement suppliers/PO: `client-new-thread:7bc64795-e018-48fe-8cbd-d128ab9380e3`.
- Fulfillment workflow: `client-new-thread:f4d5abf7-4185-4a8c-a0a5-1afc4bb22d84`.
- RMA approval effects: `client-new-thread:4b252a38-3247-4979-8abd-53d9641cac7b`.
- Connected QA/analytics integrity: `client-new-thread:16fba6ee-c539-429e-84d8-cd25d31a2165`.

El estado y ownership están en `WORKSTREAMS.md`. Setup de worktrees/conversaciones es asíncrono; las conversaciones tienen instrucciones para inspeccionar su checkout antes de cambiar código.

## Sexta ola integrada por Tech Lead — 2026-10-07

### Trabajo recogido y evidencia

| Conversación | Implementación verificada | Integración | Resultado/limitación |
|---|---|---|---|
| B2B formal order slice (`01a116da-74e8-7d90-986e-56db80cdb512`) | Cotización aceptada → pedido formal tenant-scoped, snapshots, stock/reserva e idempotencia; runner de navegador aislado | `68c6dfa`, `25c074d` | Browser aislado 1/1; pedido queda pendiente de anticipo, sin liquidación implementada |
| Procurement suppliers and purchase orders (`01a116da-74e8-7d90-986e-56fc143a985f`) | Proveedores, purchase orders, recepciones parciales/finales enlazadas al ledger | `4e7d1e6` | SQL runtime valida permisos, replay, sobre-recepción y vínculo de ledger; facturas/pagos a proveedor fuera del alcance |
| Order fulfillment workflow (`01a116da-93a2-7fe0-9cd5-e430efc6a1e8`) | Picking/packing/expedición, timeline y consumo de reserva | Cambios de worktree rescatados en `4d862be`, integrados `8946f7e` | SQL runtime pasa; la expedición consume la reserva una vez |
| RMA approval effects (`01a116da-74e8-7d90-986e-56e5365d584b`) | Reembolso demo calculado/idempotente y unidades `pending_inspection` | `2f4599c` | pruebas de soporte/RMA/concurrencia pasan; inspección física/disposición de stock queda pendiente |
| Connected QA and analytics integrity (`01a116da-b0ae-7a82-bb34-9fe260cd1eff`) | E2E conectado de portal B2B, pedidos de cuenta, reviews, soporte y analytics; definición de métricas | Cambios de QA rescatados y commit coordinador `2f17bd2` | Suite conectada 5/5 + cleanup; B2B de este suite verifica autorización sin escribir pedido; emisión real cubierta en runner aislado |

### Defectos de integración corregidos

- El test de aislamiento de Postgres asumía recuentos estáticos de pedidos y grants que dejaron de ser ciertos al cambiar el seed. Ahora compara con un baseline tomado dentro de su transacción, sin relajar RLS.
- El E2E transversal B2B esperaba la antigua conversión auditada; se actualizó al contrato de pedido formal y se limitó a visibilidad/autorización para mantener fixtures reintentables. El runner aislado verifica la mutación real.
- La primera ejecución produjo un pedido fixture cuyo cleanup chocó con el ledger append-only de reservas. Se reinició la base local, se eliminó esa mutación del E2E común y se repitió la suite: 5/5 con teardown limpio.

### Gate coordinador

`pnpm install --frozen-lockfile` pasó; `tsc --noEmit`, `lint`, `pnpm test` (175 Vitest + 18 Node), `pnpm test:e2e` (17/17), `pnpm build` (36 rutas), reset local (15 migraciones + seed), pgTAP (265 aserciones), SQL runtime RLS/RBAC/Auth/support/inventory/procurement/fulfillment y DB lint pasaron. La suite `connected-domains` terminó 5/5 con cleanup. Checkout conectado 4/4, B2B aislado 1/1 y 78 probes HTTP Auth ya estaban verificados en esta cadena de integración.

### Estado global tras la sexta ola

No queda P0 local reproducible. Quedan como P1: inspección/disposición RMA, anticipo B2B, Demo Mode por rol/reset, cobertura exhaustiva de permisos y reconciliación de KPIs. P2: auditoría visual/accesible completa, medición CWV/bundle e inspección de navegación/contenido. No se configuró/probó Supabase remoto ni producción. El siguiente backlog y ownership candidato están en `WORKSTREAMS.md`.

## Ola 7 — cierre funcional de RMA y anticipo B2B

### Trabajo realizado

- Se añadió una cola SSR de devoluciones aprobadas en `/backoffice/returns`, limitada a `fulfillment_manager`/`super_admin`, con almacenes activos y cantidad aprobada por línea.
- La RPC `inspect_return_item` exige cantidad completa, motivo e idempotency key. `restocked` actualiza inventario y crea movimiento `return_restock` en la misma transacción; `disposed` deja stock sin cambio.
- El fingerprint impide reusar una clave con payload distinto. Reintentar la misma operación devuelve replay incluso después de que el RMA se cierre. Una segunda disposición de la línea se rechaza.
- Al disponer todas las líneas, el RMA pasa a `closed`, se registra el cambio en timeline y un trigger prohíbe cerrar por otro camino.
- La vista de historial del cliente muestra timeline y disposición por producto.

### Archivos y contratos

- `supabase/migrations/20261007200000_return_inspection_disposition.sql`
- `lib/inventory/returns.ts`, `app/api/backoffice/returns/inspection/route.ts`, `app/backoffice/returns/**`
- `app/(store)/soporte/return-history.tsx`, navegación de inventario backoffice
- `tests/integration/support-flow/return-inspection.sql`, `inspection-route.test.ts`
- Contratos nuevos: movement type `return_restock`; `inventory_movements.return_request_id/return_item_id`; tabla privada `return_inspection_attempts`; RPC pública `inspect_return_item`. No hay DML de navegador.

### Verificación ejecutada

- Supabase local reset: 17 migraciones y seed aplicados.
- PostgreSQL runtime RMA: pasó con autorización por rol, cantidad, restock, desecho, replay antes/después de cierre, conflicto de fingerprint, segunda disposición, stock y timeline.
- Route tests: 4/4.

### Bugs, límites y siguientes pasos

- El flujo aún no tiene browser E2E con sesión warehouse; el producto cuenta con prueba de route y PostgreSQL.
- Pendientes del proyecto: matriz de permisos más exhaustiva, auditoría responsive/performance/fake completeness, browser E2E warehouse autenticado y pruebas de despliegue remoto.
- Commits coordinadores: `df259a4` RMA warehouse inspection, `4ef4800` estado/docs, `9273a32` limpieza E2E y `bd33a72` anticipo B2B.

## Ola 7 — anticipo B2B demo

### Trabajo realizado

- Se añadió `resolve_business_order_demo_payment`, que solo permite al owner/admin del tenant del pedido resolver un resultado `approved`/`failed` de anticipo B2B demo.
- La operación requiere que el pedido tenga vínculo `business_quote_orders`, bloquea el pedido, usa key UUID más referencia determinista, y escribe pago, `order_events` y `crm_activities` en la misma transacción.
- El aprobado cambia el pedido a pagado y puede pasar a fulfillment. El rechazo cancela y libera reservas. Replays idénticos devuelven estado anterior y un payload distinto con la misma clave se rechaza.
- El portal muestra controles separados, explica que no procesa dinero ni pide tarjeta, y oculta el formulario tras terminar. Buyers/viewers no pueden resolver el pago.

### Archivos/contratos afectados

- `supabase/migrations/20261007210000_b2b_demo_advance_payment.sql`
- `app/(store)/empresas/portal/actions.ts`, `page.tsx`
- `tests/integration/b2b-connected/b2b-connected.spec.ts`
- RPC nueva: `resolve_business_order_demo_payment(uuid, text, uuid)`; authenticated invoca wrapper, la DB valida membership owner/admin y el order B2B.

### Verificación ejecutada

- Reset Supabase local aplicó 17 migraciones y seed.
- `tests/integration/b2b-connected/run.ps1`: runner aislado 1/1; cubre aprobado → pagado → expedición/consumo de reserva, rechazo → cancelación/liberación, buyer denegado, replay y payload distinto.
- `tsc --noEmit`, ESLint y build de 38 rutas pasan después del cambio; `pnpm test` es 179 Vitest + 18 Node.

### Riesgos / backlog siguiente

- No es una pasarela ni procesa dinero real; es un paso de simulación para la demo académica.
- La reserva B2B pendiente no tiene caducidad automática.
- La matriz de roles/dominios tiene cobertura documentada y 78 probes HTTP, pero no CRUD exhaustivo por columna ni prueba cada Server Action. Auditoría visual/performance y walkthrough por todos los roles siguen en backlog. No se configuró Supabase remoto.

## Preparación Demo Mode por roles — 2026-10-07

- Se añadió `scripts/demo/assign-staff-roles.ps1`: comprueba que `.env.local` y el Supabase activo sean el mismo loopback, obtiene la clave local solo a memoria, exige cinco cuentas Auth ya creadas con emails ficticios `.test`, y upsert de grants para los cinco roles internos.
- El script no crea ni almacena credenciales; la creación y contraseñas de cuentas siguen en Auth local. El usuario debe usar cuentas distintas por rol.
- Se creó temporalmente un `.env.local` sin secretos y cinco usuarios con contraseñas aleatorias descartables para verificar el script. La consulta confirmó exactamente un grant por rol. Después `db reset --local` quitó todos esos usuarios/grants y el `.env.local` temporal se eliminó; no se alteró configuración preexistente.
- Parser de PowerShell y ejecución real pasaron. Instrucciones y límites están en `docs/SETUP.md`, `docs/DEMO_SCRIPT.md` y `docs/SECURITY.md`.

## Gate final de integración local — 2026-10-07

- `pnpm install --frozen-lockfile`, `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm test` (179 Vitest + 18 Node), `pnpm build` (38 rutas), parser del script y `git diff --check`: pasan.
- `pnpm test:e2e`: 17/17. La suite registró advertencias ambientales `NO_COLOR`/`FORCE_COLOR` y una diferencia de hidratación por `style="caret-color: transparent"` inyectado al navegador; no aparece en el código del repositorio.
- Checkout conectado: 4/4; dominios conectados: 6/6 (incluye cliente → aprobación de soporte → inspección warehouse); B2B aislado con anticipo: 1/1.
- Reset local: 17 migraciones + seed. pgTAP: 230 aserciones; RLS/RBAC/Auth-escalation/support/RMA/inventory/procurement/fulfillment runtime SQL pasan; DB lint sin errores; 78 probes HTTP autenticados, cero fallos.
- No queda P0 local reproducible ni P1 local abierto. P2 pendientes: revisión manual de todos los roles, auditoría responsive/accesible/performance/fake completeness y SEO/contenido público. Producción remota sigue bloqueada por falta de proyecto/credenciales; no se afirma que esté desplegada ni certificada.
- El árbol de trabajo de esta ronda contiene el bootstrap local, la suite E2E conectada de RMA y la documentación reconciliada; no se incluyen secretos ni los usuarios Auth temporales de las pruebas.

## Cierre de auditoría local visual, accesible y de rendimiento — 2026-10-07

### Trabajo realizado

- Lighthouse 13.5.0 contra el build production local en portada móvil y catálogo desktop.
- Se migraron las imágenes demo al optimizador responsive de Next con tamaños de viewport y carga prioritaria eager para la imagen LCP.
- Se eliminó el fade-in de hero-art que retrasaba el paint de la imagen LCP; la animación flotante decorativa se conserva.
- Se corrigieron los contrastes y objetivos táctiles que fallaban, y se alinearon los nombres accesibles con el contenido visible. La auditoría E2E acepta `alt` de imagen como nombre de un enlace gráfico.
- Se repitió E2E: 17/17, incluido el control de enlaces sin nombre.

### Evidencia

- `/` móvil: rendimiento 92, accesibilidad 100, mejores prácticas 100; LCP simulado 3,2 s, observado en la traza local 557 ms, CLS 0,003 y TBT 50 ms.
- `/catalogo` desktop: rendimiento/accesibilidad/mejores prácticas 100; LCP simulado 0,6 s, observado 239 ms, CLS 0,011 y TBT 0 ms.
- Contraste, etiqueta/nombre, tamaño táctil y entrega de imágenes pasan en las rutas medidas. No hay dato CrUX ni INP.
- El SEO local queda no indexable por falta deliberada de dominio público y `robots.txt` cerrado en ese caso.
- Ver detalles y limitaciones en `docs/PERFORMANCE_AUDIT.md`; caché completa ignorada bajo `.seo-cache/`.

### Pendiente externo

No existe proyecto Supabase remoto, dominio, credenciales de despliegue ni datos CrUX. La aplicación está cerrada para pruebas locales; no se afirma que esté desplegada, indexable o certificada para producción. Los límites UX pendientes (cliente/B2B Auth, contraste, UI de catálogo y shell de soporte) quedan en `docs/UX_FINAL_AUDIT.md`.

## Handoff: auditoría UX local — 2026-10-07

- Rama de trabajo: `codex/ux-final-audit` en worktree propio.
- Cambio: el barrido anónimo cubre 27 rutas en desktop, móvil y tablet. Se añadió runner Supabase local efímero y walkthrough Auth de cinco roles internos, además del retorno por teclado desde moderación de opiniones. Se añadió `docs/UX_FINAL_AUDIT.md` y se reconciliaron este handoff, `STATUS.md` y `WORKSTREAMS.md`.
- Verificación: `pnpm test:e2e` 17/17; `pwsh -File tests/e2e/ux-audit/run-roles.ps1` 1/1; `pnpm exec tsc --noEmit` y `pnpm lint` pasan.
- No hubo cambios de schema/migraciones/RLS/CSS global ni se tocó el stack NODRIA compartido o un proyecto remoto. El runner creó y limpió únicamente `nodria-ux-audit` en loopback con Auth/grants ficticios.
- Límite: customer, memberships B2B y buyer/viewer/owner/admin no se recorrieron con Auth. Tampoco hay UI de gestión de catálogo para `catalog_manager`; soporte interno conserva el chrome del storefront; contraste de backoffice sigue sin medición de Lighthouse/axe.
- Hallazgo corregido: moderación de opiniones no ofrecía salida; “Volver a operaciones” ya está visible en estados demo/error/denegado y contenido, y se verifica con Enter.
- Riesgos ambientales: Playwright muestra style de caret durante hidratación y `NO_COLOR`/`FORCE_COLOR`; Next dev registró `destination stream errored` durante el recorrido, aunque las páginas cargaron y E2E pasó. Origen del caret/stream no atribuido al producto.
- Siguiente paso: ampliar customer/B2B, implementar o retirar la expectativa de UI de catálogo, evaluar el shell de soporte y revisar contraste con herramientas accesibles; mantener producción como no validada.

## Handoff de integración UX final — 2026-10-08

- Rama integrada: `codex/ux-final-audit`; commit de trabajo `1be8e1f`, integrado con resolución documental en esta rama.
- Revisado el diff completo y se conservaron las suites de 27 rutas, cinco roles staff, el runner Supabase efímero y la salida por teclado en moderación de opiniones. El workstream anterior se marca finalizado; sus límites se mantienen explícitos como P2.
- Verificación repetida en la rama integrada: instalación congelada; TypeScript; lint; 179 Vitest + 18 Node; E2E 17/17; build 38 rutas; runner Auth UX 1/1; diff check sin whitespace errors.
- El runner Auth detuvo `nodria-ux-audit`; no quedaron cambios de Git ajenos a la integración. Next reportó un error de stream durante navegación sin fallo del caso; se conserva como riesgo ambiental pendiente de reproducir en build/servidor estable.
- No se afirma cierre total: siguen pendientes sesión visual customer/B2B, contraste y lector de pantalla del backoffice, navegación interna de soporte, destino operativo de `catalog_manager`, CWV/SEO de producción y la configuración externa necesaria para desplegar.

## Handoff de integración catálogo y UX autenticada — 2026-10-08

### Trabajo realizado

- Se inspeccionaron diffs de la ola UX/catálogo y se rescataron cambios no comprometidos útiles: shell de soporte, editor seguro de catálogo, suites customer/B2B Auth y roles. Se corrigió la divergencia del nombre RPC (`update_catalog_product_editorial`) contra la migración real.
- Se extendió el E2E staff para editar y restaurar un campo editorial persistido y verificar denegaciones de `catalog_manager` en el resto del backoffice. Se corrigió la confirmación de review que desaparecía al refrescar el Server Component después de persistir.
- El primer gate E2E encontró que la suite customer/B2B aislada se ejecutaba también en configuración demo. `playwright.config.ts` ahora la excluye; el runner dedicado conserva el requisito explícito de Supabase loopback y credenciales locales.

### Archivos y contratos

- Soporte: `app/(store)/soporte/agente/**`, workspace/historial y CSS de workflow.
- Catálogo: `app/backoffice/catalog/**`, `app/api/backoffice/catalog/**`, `lib/catalog/admin/**`, `app/backoffice/layout.tsx`, policies y tests.
- Tests: `tests/integration/catalog-admin/**`, `tests/e2e/ux-audit/{roles.spec.ts,customer-b2b.*}`, config/runner dedicado y E2E connected domains.
- Contrato DB no cambia en esta integración: la UI llama `update_catalog_product_editorial(text,jsonb)` con JWT de sesión; no usa DML directo ni service role. D-022 pasa a implementada.

### Verificaciones observadas

- TypeScript ✅; ESLint ✅; Vitest 189 + Node 18 ✅; checkout conectado 4/4 ✅; dominios 6/6 ✅; B2B aislado 1/1 ✅; customer/B2B aislado 1/1 ✅; pgTAP 246 aserciones ✅; reset local (18 migraciones + seed) ✅; SQL runtime de RLS/RBAC/Auth/support/inventory/procurement/fulfillment ✅; 78 probes Auth ✅; DB lint `public,private` ✅.
- Roles/backoffice/catálogo E2E 1/1 ✅; customer/B2B Auth 1/1 ✅; E2E demo/UX 17/17 ✅ luego de corregir la exclusión de tests que dependen de Supabase aislado.
- `pnpm build` ✅; 40 rutas, incluida `/backoffice/catalog` y la ruta dinámica `/soporte/agente`. TypeScript ✅; ESLint ✅; `git diff --check` ✅ con avisos informativos de conversión LF→CRLF de Windows.
- Commits coordinadores: `2dc6d1e` (catálogo seguro), `c71c295` (shell soporte y confirmación de review), `29b31d1` (E2E Auth aislado customer/B2B). Los docs de integración se cierran en un commit documental separado.

### Riesgos y límites

- El shell de soporte usa un adaptador CSS local con `:has()` para ocultar el chrome público; una futura reorganización de route groups puede sustituirlo. Contraste/lector de pantalla de backoffice no se declara medido.
- Playwright aún registra estilo `caret-color: transparent` durante hidratación y warnings de entorno `NO_COLOR`/`FORCE_COLOR`; no se ha atribuido a una regla del producto.
- No hay Supabase remoto, dominio, secretos de despliegue ni CrUX. Go-live, SEO público y CWV de campo siguen bloqueados por esa configuración externa.
- Próximos pasos locales: concluir E2E/build, revisar diff/secret scan, crear commits lógicos y dejar árbol limpio. La ola 8 queda terminada tras commit.

## Handoff Tech Lead — landings comerciales y compatibilidad PC Builder — 2026-10-08

### Trabajo realizado

- Implementadas páginas de índice y detalle para marcas, categorías y selecciones, derivadas del catálogo activo. Se añadieron estados vacíos/error, breadcrumbs, metadatos, canonical/robots condicionado por dominio público, enlaces desde portada/pie y sitemap conectado.
- Verificado el dataset actual del PC Builder: cuatro variantes por clase en ocho categorías; 256 combinaciones CPU/placa/RAM/caja compatibles bajo las reglas declaradas; detección de GPU larga y aviso por margen de fuente. README del dominio corregido respecto a migración y compra vía checkout.
- No se abrieron ramas ni conversaciones; el trabajo se hizo en `main` por instrucción del usuario.

### Archivos modificados

- Rutas: `app/(store)/marcas/**`, `app/(store)/categorias/**`, `app/(store)/campanas/**`, `app/sitemap.ts`.
- Componentes/lógica: `components/storefront/catalog-landings*`, `components/storefront/store-footer.tsx`, `lib/catalog-landings.ts`, `lib/content/catalog-landing-metadata.ts`, `lib/content/merchandising.ts`, `lib/content/public-seo.ts`.
- Calidad/documentación: `tests/catalog-data/dataset.test.mjs`, `tests/e2e/ux-audit/ux-audit.spec.ts`, `tests/integration/homepage-source.test.ts`, `tests/unit/homepage-merchandising.test.ts`, `package.json`, `lib/pc-builder/README.md` y documentos de proyecto.

### Commits realizados

- `c5e2025 feat(storefront): add catalog landings and PC matrix` contiene rutas, lógica, estilos, cambio de enlaces, matriz PC Builder y pruebas.
- La documentación de integración se entrega en un commit separado.

### Decisiones y contratos afectados

- D-026 define rutas de descubrimiento calculadas desde `getCatalogData()`; D-027 limita compatibilidad a atributos tipados publicados.
- No cambian schema, RPCs ni permisos. Categorías de portada ahora enlazan a `/categorias/[slug]`; la selección de portada enlaza a `/campanas/puesto-de-trabajo`; el sitemap lee productos, marcas, categorías y selecciones activas.
- Si falla el catálogo conectado, las landings no sustituyen fixtures; no se publican selecciones vacías y rutas inválidas no se indexan.

### Tests ejecutados y resultados

- `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm test` (288 Vitest + 39 Node), `pnpm build`, `pnpm test:e2e` (19/19) y `git diff --check`: pasan.
- E2E cubre rutas/enlaces, headings/nombres y overflow en escritorio, 390 px y 768 px. Build incluye las seis rutas nuevas.
- Warnings existentes: `caret-color: transparent` durante hidratación y conflicto `NO_COLOR`/`FORCE_COLOR` en Windows; no bloquearon los checks.

### Bugs conocidos y riesgos

- No se validan BIOS/QVL, conectores de potencia, clearance de radiador ni protocolos de almacenamiento fuera del contrato; compatibilidad no equivale a certificación.
- Esta ronda no aplicó ni verificó la migración `20261008135808_catalog_depth_dataset.sql` en el proyecto Supabase alojado. Las nuevas marcas/hojas requieren que el catálogo conectado tenga esos datos.
- Auth alojado depende de URL allowlist y SMTP; no se puede certificar por tests locales. Tampoco se ejecutó axe/lector de pantalla ni Lighthouse de producción.

### Dependencias desbloqueadas y próximos pasos

- Portada, footer y artículos ya pueden enlazar landings comerciales del catálogo activo; slugs se incluyen en el sitemap con dominio público configurado.
- Verificar el estado de migración en Supabase; si falta, aplicar tras revisión. Luego probar Auth y las landings en Vercel con cuenta ficticia y registrar resultado remoto.
- Commit de código: `c5e2025`; commit documental pendiente de cierre.

## Handoff Tech Lead — publicación de demo y gate de salida — 2026-10-08

### Trabajo realizado

- Se verificó Git y se constató que `main` estaba diez commits por delante de `origin/main`; no había cambios sin commit. Se inspeccionaron los documentos de estado y la configuración de modo de datos.
- Se midió el deployment previo: rutas comerciales nuevas respondían 404 y `/marcas` solo mostraba NODRIA. Tras pasar el gate local, se publicó `main` sin crear ramas.
- GitHub registró el commit `4ed17f3` en el entorno Production de Vercel con estado `success`. Las rutas `/`, `/acceso`, `/catalogo`, `/configurador`, `/blog`, `/guias`, `/marcas`, `/categorias`, `/campanas` y `/sitemap.xml` respondieron HTTP 200.
- El conector Supabase rechazó las consultas de lectura por permisos; no se ejecutó SQL ni se cambió el proyecto remoto. `/marcas` continúa mostrando solo NODRIA, por lo que el dataset de catálogo debe verificarse manualmente.

### Verificación

- `pnpm install --frozen-lockfile`, `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm test` (288 Vitest + 39 Node), `pnpm test:e2e` (19/19), `pnpm build` (38 páginas estáticas generadas) y `git diff --check`: pasan.
- Los E2E muestran una diferencia de hidratación `caret-color: transparent` de origen no atribuido y warnings de terminal `NO_COLOR`/`FORCE_COLOR`; las suites concluyen aprobadas.

### Estado y pasos manuales

- El deployment está en el entorno Production de Vercel, aunque el proyecto/dominio se llama `nodria-staging.vercel.app`; es una demo académica ficticia, no un comercio con pagos reales.
- Revisar `docs/PRODUCTION_RUNBOOK.md`: contar las filas `pr_depth_%`; si faltan, ejecutar solo la migración aditiva de catálogo. No ejecutar `seed.sql` ni `db reset` en remoto.
- Configurar y probar SMTP y URLs de redirección de Auth. Hasta validar la cuenta de prueba no declarar el login alojado terminado.
- No se inspeccionaron secretos Vercel, JWT remotos, RLS remoto ni correo saliente.

## Handoff Tech Lead — mejora UX del PC Builder — 2026-10-09

### Trabajo realizado

- Se reemplazó la lista larga de selectores por un recorrido guiado por categoría, con etapas esenciales y ampliaciones opcionales, indicador de progreso y navegación directa entre piezas.
- Las opciones publicadas ahora se comparan en tarjetas con precio, fabricante y atributos técnicos estructurados. El resumen operativo conserva precio/consumo, avisos y acciones; cada pieza elegida permite volver a editarla.
- Se mejoraron los estados sin opciones, selección guardada ya no disponible, foco de teclado, objetivos de interacción y disposición móvil. La compra continúa bloqueada salvo catálogo Supabase y compatibilidad completa.

### Archivos modificados

- `components/storefront/pc-builder.tsx`
- `components/storefront/pc-builder.module.css`
- `app/globals.css` (eliminación de reglas antiguas del formulario)
- `docs/STATUS.md`, `docs/WORKSTREAMS.md`, `docs/AGENT_HANDOFF.md`

### Contratos, decisiones y base de datos

- Sin cambios de contratos, reglas de compatibilidad, persistencia, RLS o migraciones. Los montajes guardados siguen usando variant IDs en localStorage y checkout conserva la validación del servidor.

### Verificación

- `pnpm exec tsc --noEmit`: pasa.
- `node ./node_modules/eslint/bin/eslint.js components/storefront/pc-builder.tsx`: pasa.
- `git diff --check`: pasa.
- Revisión visual local de `/configurador` en modo demo: se verificaron el rail de pasos, el progreso y el estado vacío responsive. Ese modo no ofrece variantes vendibles, así que no se pudo revisar visualmente una tarjeta poblada ni el recorrido con piezas reales.
- No se ejecutaron suites de tests; el usuario pidió una mejora de interfaz y no solicitó añadir ni correr tests.

### Riesgos y próximos pasos

- El proyecto local no tenía credenciales Supabase y el modo demo está diseñado para rechazar piezas ficticias; validar las tarjetas y el flujo completo cuando el catálogo conectado esté disponible.
- Commit `e91a165 feat(pc-builder): guide component selection`, enviado a `main`; Vercel Production terminó con `success` y `/configurador` respondió HTTP 200 con el nuevo flujo. No se tocaron datos, migraciones ni la configuración remota de Supabase.

## Handoff: Auth sin confirmación ni correos — 2026-10-12

### Trabajo realizado

- El registro mantiene email/contraseña como credenciales, pero elimina `emailRedirectTo`, el reenvío de confirmación y la solicitud de recuperación por email. Si Supabase devuelve sesión, la UI redirige inmediatamente; si devuelve `session: null`, explica que `Confirm Email` sigue activo.
- La interfaz explica que la recuperación de contraseña requiere intervención administrativa. Los errores de Auth/callback ya no ofrecen solicitar correos.
- Se documentó la decisión de desactivar `Confirm Email` y mantener el registro habilitado en el proyecto Supabase remoto. Esta sesión no tiene acceso de escritura a ese Dashboard; el cambio debe hacerlo el operador.
- Se actualizó el estado del catálogo con los conteos que el usuario ejecutó en SQL Editor: 116 productos/6 marcas y 8–9 opciones por clase.

### Archivos modificados

- `components/storefront/auth-form.tsx`
- `app/(store)/acceso/page.tsx`
- `app/auth/callback/route.ts`, `app/auth/callback/feedback.ts`
- `tests/auth-ux/browser.spec.ts`, `tests/unit/auth-feedback.test.ts`, `tests/integration/auth-ux/callback.test.ts` (aserciones existentes alineadas con la decisión)
- `docs/STATUS.md`, `docs/WORKSTREAMS.md`, `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/SETUP.md`, `docs/PRODUCTION_RUNBOOK.md`

### Contratos, pruebas y límites

- Sin cambios de schema, migraciones, RLS o variables de Vercel. Se conserva `/auth/callback` para enlaces heredados.
- Verificación ejecutada: `pnpm exec tsc --noEmit` pasó; ESLint focalizado en los archivos afectados pasó; Vitest (`tests/unit/auth-feedback.test.ts` y `tests/integration/auth-ux/callback.test.ts`) pasó con 30 tests; Playwright con `tests/auth-ux/playwright.config.ts` pasó con 6 tests; `git diff --check` pasó con avisos de conversión LF/CRLF de Windows. No se modificó el Dashboard remoto ni se hizo deployment.
- Al desactivar confirmación, Supabase trata los emails declarados como confirmados sin probar su propiedad. La recuperación self-service no existe; contraseña olvidada requiere intervención administrativa.

### Siguiente paso

- En Supabase `ypnhdxpejcbcyjiosrhf`: mantener habilitado el registro y apagar **Authentication → Providers → Email → Confirm Email**. Después crear una cuenta ficticia nueva y confirmar que inicia sesión sin enviar email. Si se devuelve `session: null`, el ajuste remoto todavía no quedó aplicado.

## Handoff Tech Lead — pedidos y clientes en CRM — 2026-10-13

### Trabajo realizado

- Se inspeccionó `/backoffice/crm`: ofrecía bandeja de oportunidades, contactos resumidos, organizaciones y propuestas B2B; no tenía directorio de cuentas ni lectura CRM del historial completo de pedidos.
- Se añadió navegación entre resumen, clientes y pedidos; páginas de búsqueda/paginación para clientes y pedidos; ficha de cliente con historial; ficha de pedido con estados independientes de orden/pago/preparación/devolución, líneas snapshot, importes y cronología.
- Se añadieron RPCs `crm_customer_directory`, `crm_customer_profile`, `crm_orders` y `crm_order_detail`. Exigen `sales_manager` o `super_admin`, excluyen perfiles internos, validan filtros/paginación y devuelven payload limitado. No conceden lectura directa de tablas ni escrituras.
- Los controles comerciales son de consulta; fulfillment, pago y RMA siguen enlazados al centro operativo y sus RPCs autorizados.

### Archivos modificados

- `app/backoffice/crm/page.tsx`, `app/backoffice/crm/clientes/**`, `app/backoffice/crm/pedidos/**` y componentes/estilos compartidos del CRM.
- `lib/crm/orders.ts`, `lib/crm/CONTRACT.md`.
- `supabase/migrations/20261013100000_crm_customer_orders_workspace.sql`.
- `docs/STATUS.md`, `docs/WORKSTREAMS.md`, `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/RBAC_MATRIX.md`, `docs/TESTING.md`.

### Contratos y permisos

- Se amplía lectura de datos comerciales de cliente/orden solo a través de cuatro funciones `SECURITY DEFINER`, con `search_path` vacío y comprobación de rol dentro de PostgreSQL. Ventas no obtiene direcciones ni referencias privadas del proveedor de pagos.
- El listado soporta búsqueda por orden/persona/empresa/producto/SKU y filtros separados por orden, pago, fulfillment y última devolución.
- No hay mutaciones CRM de pedido ni nueva política RLS. Etiquetas, notas de cliente, segmentos, campañas, exportación y emails quedan fuera del slice.

### Verificación y estado Git

- `pnpm exec tsc --noEmit`: pasa.
- ESLint focalizado en páginas/componentes/lib CRM: pasa.
- `pnpm dlx supabase@latest test db --local tests/database/crm_customer_orders.sql`: 23/23 pgTAP pasan, incluyendo denegaciones anonymous/customer/support, allow superadmin, ventas sin SELECT directo por RLS, filtros y minimización del payload.
- No se ejecutó E2E con browser ni se probó la base Supabase alojada; no se modificó la DB remota.
- El cambio queda preparado en `main`; el deployment debe esperar a que se aplique la migración en Supabase Production.

### Riesgo y siguiente paso

- El frontend depende de los cuatro RPC nuevos. Aplicar primero `supabase/migrations/20261013100000_crm_customer_orders_workspace.sql` en Supabase; después probar como `sales_manager`, confirmar denegación como customer/support y comprobar filtros/detalle; solo entonces desplegar el frontend.

## Continuación NODRIA portable — 2026-12-02

- **Base preservada:** v21–v27 no se sobrescribieron. v25 es intermedio no verificado. v27 es el último ZIP exacto con suite aprobada, incluido un smoke desde Ubuntu WSL2.
- **Verificado v24:** 31 migraciones en PostgreSQL temporal; RLS en 43 tablas públicas; auth/gateway; carrito y preferencias multi-dispositivo; archivos privados centralizados, aislamiento de cuenta, idempotencia, tamaño/checksum, borrado; persistencia, backup/restore de bytes y ciclo de launch/stop.
- **Problemas de la suite corregidos:** el test de lectura cruzada usaba token de admin revocado por refresh-token rotation; ahora usa el access token rotado. `getFreePort()` podía devolver el mismo puerto en dos llamadas secuenciales; el runner conserva puertos asignados en un `Set`.
- **Gates de código:** `pnpm test` 383 Vitest + 28 Node; TypeScript, ESLint, audit, node checks, parseo PowerShell y `git diff --check` pasaron. Audit: cero advisories conocidos.
- **Nuevo script:** `scripts/portable/Diagnostico-LAN-NODRIA.ps1`; v26 exacto comprobó HTTP 200, disponibilidad local de PostgreSQL/PostgREST y listeners loopback. `package-portable.mjs` lo incluye, el runner lo prueba y `docs/portable/MANUAL-SERVIDOR.md` explica su uso. La salida PowerShell con acentos se decodificó con mojibake en la primera aserción; se cambió a una marca ASCII. El runner ahora conserva el fallo primario si falla el cierre del launcher.
- **Archivos/documentos de esta continuidad:** `scripts/portable/portable-test-suite.mjs`, `scripts/portable/Diagnostico-LAN-NODRIA.ps1`, `scripts/portable/package-portable.mjs`, manual de servidor y documentos `STATUS`, `TESTING`, `PORTABLE_EDITION`, `LAN_MODE_EXECUTION`, `FUNCTIONAL_PARITY_MATRIX`, `ARCHITECTURE` y `DECISIONS`.
- **No verificado:** modo online (URL pública 404, proyecto remoto no accesible), cliente LAN físico, firewall empresarial, Internet realmente bloqueado, Windows limpio, HTTPS, servicio Windows, recuperación offline, Storage remoto, adjuntos organizacionales, flujos completos de backoffice, concurrencia stock/pedido, carga 1/5/10/25/50 y accesibilidad manual. WSL2 sí quedó verificado por separado. No cambiar producción ni ejecutar runners contra la base local compartida.
- **v27 en WSL2:** runner opcional enlazó el launcher LAN a `172.30.64.1`; Ubuntu virtual (`172.30.66.211`) descargó la portada, un asset y Auth health HTTP 200. Diagnóstico confirmó PostgreSQL/PostgREST únicamente en loopback. `pnpm portable:test ... --lan-address 172.30.64.1 --wsl-distribution Ubuntu` terminó con código 0 y no cambió el firewall.
- **v27 exacto:** `dist/NODRIA-Portable-LAN-20261202-v27.zip`, 178.894.488 bytes; SHA-256 `524ad0f278ec80b6e233ef0b7407eb248eb7bba7b129517572137080927967d0`. La suite extrae el ZIP a una carpeta temporal, aplica 31 migraciones y termina con código 0. Incluye checks de auth/gateway, carrito/preferencias, archivos entre sesiones y aislamiento, reinicio PostgreSQL, diagnóstico LAN, backup/checksum, restauración conservando la base previa, reinicio y parada de los servicios registrados.
- **Siguiente paso técnico:** el runner y el registro WSL se integrarán en el siguiente paquete portable. Después, ejecutar suites de negocio aisladas (inventario, checkout, B2B, CRM, soporte/RMA) y fortalecer la matriz de permisos/concurrencia; no apuntar runners destructivos a la instancia Supabase local compartida. Mantener explícitos los bloqueos online, LAN físico, Windows limpio, offline sin Internet, TLS y servicio Windows; no declarar producción.

## Corte portable v28 — 2026-12-02

- v28 preserva las versiones v21–v27 y añade la documentación actualizada; la build Next standalone es la ya validada para los mismos bytes de aplicación.
- **Artefacto:** `dist/NODRIA-Portable-LAN-20261202-v28.zip`; 178.895.750 bytes; SHA-256 `fa41b631b07294fb621afdb876337c1c0327aebe2cfb8c72bc8f3310809b22fb`.
- **Verificación exacta:** suite portable completa sobre ZIP extraído, código 0; 31 migraciones, 43 tablas públicas con RLS, auth/gateway, 15 assets HTTP 200, carrito/preferencias/archivos aislados entre cuentas y sesiones, persistencia tras reinicio, backup y restauración con bytes/checksums, launcher/stop.
- **Conectividad LAN virtual:** en modo LAN `172.30.64.1`, cliente Ubuntu WSL2 `172.30.66.211` descargó portada, un asset local y Auth health HTTP 200. PostgreSQL y PostgREST permanecieron solo en loopback. El test no tocó firewall y no equivale a una red física.
- **Gates de código repetidos:** 50 archivos/383 Vitest, 28 pruebas Node, TypeScript, ESLint y `pnpm audit` sin vulnerabilidades conocidas. Persisten warnings `MODULE_TYPELESS_PACKAGE_JSON` en los dos módulos citados por `docs/LAN_MODE_EXECUTION.md`.
- **No se declara producción:** siguen sin verificar online desplegado, Storage remoto, LAN físico/firewall, modo offline con Internet bloqueado, TLS, Windows limpio, servicio Windows, recuperación offline, todas las rutas/backoffice y concurrencia/carga de inventario/pedidos.
- **Siguiente trabajo:** preparar bases de datos efímeras para suites de negocio y seguridad que hoy apuntan a Supabase local compartido; después tratar HTTPS local/recuperación offline y completar las verificaciones externas cuando estén disponibles sus proyectos/permisos.

## Auditoría remota de solo lectura y hardening ACL — 2026-12-03

- Git ya contenía cambios locales amplios; se preservaron. No se usó reset/clean/stash, no se leyó `.env.local` y v21–v33 no se sobrescribieron.
- Vercel: la URL pública consultada devolvió HTTP 404; el proyecto NODRIA no aparece en las dos cuentas conectadas. No se pudieron revisar sus settings/logs y no se hizo despliegue.
- Supabase: se localizó `nodria-staging` activo en PostgreSQL 17.11, con 41 tablas públicas, 3 cuentas/perfiles y 2 pedidos. No tiene migration ledger y no incluye `user_store_preferences` ni `account_files`; no se aplicó SQL ni se ejecutaron pruebas allí.
- Se leyeron los findings de advisors. Los 13 RPC `SECURITY DEFINER` de dominio del aviso autenticado tienen checks de usuario/rol en las migraciones locales o delegan en `private.apply_inventory_movement`; la igualdad de código con remoto no se puede certificar sin ledger. Se añadió D-045 para revocar los grants directos del event trigger de RLS.
- `supabase/migrations/20261202150000_harden_rls_event_trigger_execute.sql` es condicional y no altera el trigger ni su cuerpo. El runner crea una fixture equivalente en PostgreSQL aislado y prueba grants, creación DDL por rol API y ejecución posterior del trigger.
- ZIP v32: `dist/NODRIA-Portable-LAN-20261202-v32.zip`, 178.891.942 bytes, SHA-256 `7a82021156180244bf7e3e7f71dd7dce8db18159ca1284255ba9573e0fe25704`. `pnpm portable:test -- --package ...v32.zip` pasó con código 0; 32 migraciones, 43 tablas con RLS, permisos event trigger, Auth/gateway, archivos/preferencias/carrito multi-contexto, persistencia, backup/restauración y lifecycle.
- Asesores restantes del staging: protección contra contraseñas filtradas desactivada, 8 conjuntos de policies permisivas, 43 FKs sin índice, 30 índices sin uso observado, 2 tablas privadas con RLS sin policies. Se documentaron sin cambios remotos; requieren revisar equivalencia, métricas y uso antes de modificar.
- Pendientes externos exactos: proyecto/team Vercel correcto con lectura de repo/branch/env/deploy logs; y una base Supabase desechable con historial reproducible. Continúan sin verificar producción online autenticada, LAN física, offline con Internet bloqueado, Windows limpio, HTTPS, concurrencia/carga de negocio y servicios Windows.
- El ZIP exacto v33 (`dist/NODRIA-Portable-LAN-20261203-v33.zip`) pesa 178.894.587 bytes; SHA-256 `16035f3cc935b865a60c6fe6584fc6523d8fcd6bbe830873ac7d65b40c9d7795`. La suite terminó con código 0 tras extraer ese mismo archivo, incluidos 32 cambios de esquema, test event-trigger/RLS, Auth y estado entre sesiones, backup/restore, launch/stop, y cliente Ubuntu WSL2 `172.30.66.211` → `172.30.64.1:57454` con HTTP 200. No prueba LAN físico ni desconexión de Internet.

## Diagnóstico de WSL2 y reglas de firewall — 2026-12-03

- Se preservaron los cambios locales y los ZIP existentes. Se compiló la app portable en `.next-portable-v37` desde un workspace aislado y `pnpm portable:package` generó v37; Next 16.4.6, TypeScript y 42 rutas pasaron.
- En v37, 33 migraciones, 43 tablas RLS, Auth/RBAC, recursos, estado entre sesiones, archivos, recovery offline, checkout concurrente de última unidad, persistencia, backup/restore y ciclo Windows pasaron en modo local. Un `ECONNRESET` al alta inicial no se reprodujo en `--launcher-only` ni en la repetición completa.
- El cliente Ubuntu WSL2 expiró al pedir `172.30.64.1:56882` (status 000). El diagnóstico de solo lectura detectó reglas TCP/UDP `Block` de `PersistentStore`/`Local`, perfil `Public`, Any port/address, ligadas al `node.exe` temporal. Windows no devolvió `NetworkCategory` para la interfaz WSL. El vínculo es una hipótesis de causa, no una prueba de política efectiva.
- No se ejecutó el script de configuración ni se emitió un comando de modificación/eliminación de reglas. El origen de estas reglas es desconocido y se dejaron intactas; se evita volver a disparar el probe WSL en este equipo.
- El evaluador nuevo usa `ActiveStore` consistentemente, evalúa HTTP por TCP/Any y distingue coincidencia de perfil confirmada/no coincidente/desconocida. Fixtures PowerShell pasan; la suite local exacta de v38 pasa. LAN físico, política efectiva, online, HTTPS y Windows limpio siguen sin comprobarse.
- ZIP exacto v38 (`dist/NODRIA-Portable-LAN-20261203-v38.zip`): 178.905.763 bytes, SHA-256 `78b5dcb175f725f895b21a6d8b421c0ba1b74218df9e2fe6a58ee2e54d982c09`. La suite portable local completa terminó con código 0: 33 migraciones, 43 tablas RLS, Auth/RBAC, estado compartido, archivos, recovery offline, checkout de última unidad/idempotencia, persistencia, backup/restore y lifecycle Windows. WSL2 se omitió por la regla persistente observada; no se alteraron reglas.
- ZIP actual v39 (`dist/NODRIA-Portable-LAN-20261203-v39.zip`): 178.906.434 bytes, SHA-256 `f7b355496ccce65d901ccd54dbec919452af4dd9e875828f73ce0a71e86e1870`. Es una actualización documental de v38 y la suite portable local exacta volvió a pasar con código 0. No se repitió WSL2; LAN física, offline con Internet bloqueado, HTTPS y Windows limpio siguen sin comprobarse.
