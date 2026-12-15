# NODRIA — ejecución y readiness

## Corte del 15 de diciembre de 2026

El [candidato `a198c0f`](https://github.com/JeanPvP2025/digitalizacion-proyecto/actions/runs/49540761543) superó la suite del ZIP exacto en Windows Server 2022. El [gate de calidad](https://github.com/JeanPvP2025/digitalizacion-proyecto/actions/runs/49540760771) y la [preview Vercel](https://vercel.com/prueba-46fd/nodria-academico/BjKN97kLafGkYjYxNExBNoKnDiYC) pasaron. El instalador exige una ubicación de máquina para LocalService después de observar `EPERM` en `lstat` bajo perfiles privados.

La promoción sigue bloqueada. El esquema Supabase conectado carece de las nuevas tablas y RPC, no dispone de un historial fiable de migraciones y requiere una copia restaurable y ensayo de reconciliación. Falta configurar la credencial privada de servidor en Vercel. El acceso físico LAN, Windows limpio independiente y el aislamiento completo de Internet no se han acreditado. El [runbook](PRODUCTION_RUNBOOK.md) describe la secuencia segura. No se modificó producción.

**Corte:** 14 de diciembre de 2026. **Estado:** gates locales ampliados; cliente WSL2 bloqueado por política de firewall en el entorno de prueba; **no declarar listo para producción**.

## v78 exacto: bloqueo LAN del entorno de prueba — 2026-12-14

- La suite local exacta v78 pasó; el cliente WSL2 agotó 15 s al solicitar `/`. ActiveStore mostró una regla `Block` TCP para el Caddy de esa extracción, cualquier puerto y origen y perfiles `Private, Public`. No se cambió el firewall. Informe y hash: `dist/NODRIA-Portable-LAN-20261214-v78-VERIFICATION.md`.
- v77 pasó el recorrido WSL2 completo en otro intento: storefront/assets, registro y autenticación por HTTPS, rechazo cross-origin y DB/PostgREST loopback. Esa evidencia no convierte el ZIP v78 en pase LAN. v74 fue interrumpido; v75 corrigió el parseo regional; v76 añadió el preflight de reglas `Block`.
- Tras corregir el runner se repitieron TypeScript, ESLint, 52/389 Vitest, 35 Node, `pnpm audit`, build de producción de 42 rutas, Playwright 19/19, parsing PowerShell de 13 scripts, sintaxis Node de 19 scripts, fixture de firewall y `git diff --check`; todos pasaron. El warning `caret-color: transparent` reapareció en Playwright y sigue sin origen atribuido.
- Primer CI del PR: calidad y portable fallaron en la instalación con un error de múltiples documentos, aunque el lockfile del commit contiene uno. La causa probable es el defecto de `pnpm/action-setup@v6` que coincide con el mensaje. Ambos workflows fijan la release firmada v5.0.0 y comprueban versión 10.32.1 más el checksum del lockfile antes/después del setup. La repetición encontró que Next 16 necesita generar `PageProps` con `next typegen` antes de `tsc`; ambos workflows ya lo hacen. También aisló que el build temporal offline no heredaba de forma explícita el store pnpm poblado. El builder ahora resuelve el store en el entorno del repositorio y lo fija para la instalación aislada; `pnpm portable:build` terminó localmente con código 0, instalación offline de 395 dependencias y build Next standalone de 42 rutas. `next typegen` y `tsc` pasan localmente. El CI de la revisión final sigue pendiente.
- No se hizo deploy ni se escribió en Supabase remoto. El deployment de Production continúa en `b44de1c`; el repositorio cambió desde entonces. El `engines.node` del proyecto fija 24.x y Vercel documenta que el campo `package.json` prevalece sobre la selección 26.x del proyecto ([documentación oficial de versiones Node](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions)). La compatibilidad del build Vercel del PR aún requiere una Preview real.
- Bloqueos de aceptación: el schema Supabase remoto no tiene un ledger confiable ni las tablas nuevas de preferencias/archivos; no se corrieron Auth/Storage/mutaciones contra una base aislada online. No hay prueba Windows limpio, hardware LAN físico, Internet bloqueado, ciclo real SCM fuera de CI, carga progresiva ni acceso WSL/LAN bajo una política de firewall permisiva comprobada.

## Repaquete y prueba exacta v70 — 2026-12-14

- ZIP exacto `dist/NODRIA-Portable-LAN-20261214-v70.zip`: 176.826.528 bytes; SHA-256 `6dc1be7d44ded25b2621dba7123035119082acc14769904e7b9183e3ed28832e`. Sidecar e informe exacto acompañan al ZIP; informe en `dist/NODRIA-Portable-LAN-20261214-v70-VERIFICATION.md`.
- Incluye los informes previos v66-v69; los diez documentos Markdown empaquetados tienen enlaces relativos resueltos. Reutiliza el hash de aplicación `939921b74d271a4ab02de792fa9c82e88f69df4451dfdb9c5a277d396f50c57c`.
- La suite exacta v70 terminó con código 0 tras extracción aislada, con migraciones/RLS, Auth/roles, estado compartido, checkout concurrente, persistencia, backup/restore, lifecycle y WSL2. Ubuntu obtuvo HTTP 200 para storefront, asset y Auth health por `172.30.64.1:53763`; DB services solo loopback.
- La misma conectividad WSL falló dos veces en v69 y pasó en v70 sin cambios de red. Se registra como intermitente y no sustituye a LAN física. No se repitieron TypeScript, ESLint, Vitest/Node completos, build online ni audit en este ciclo documental.

## Repaquete v69 y cierre seguro — 2026-12-14

- ZIP exacto `dist/NODRIA-Portable-LAN-20261214-v69.zip`: 176.822.762 bytes; SHA-256 `e40f2d50d07f4c5e4855ec14362d29fe5cb8d5b699eb6d2fa796bfa4de269ecb`. Sidecar e informe detached acompañan al ZIP.
- v69 conserva la aplicación de v66-v68 por el mismo hash de árbol; incluye los informes v66, v67 y v68 y corrige el último enlace relativo externo. La auditoría de los nueve Markdown empaquetados encontró 0 enlaces relativos rotos.
- `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261214-v69.zip` pasó con código 0 sobre extracción aislada. Dos ejecuciones con WSL2 pasaron todas las comprobaciones locales, pero expiraron en el último acceso TCP desde WSL2 a la interfaz host; ambas acabaron con código 1. El informe exacto describe los resultados por separado. v68 sí logró un smoke WSL2 una vez, pero no se toma como aceptación de v69.
- No se modificaron firewall, WSL, router, Vercel o Supabase. Se preservaron los dos sandboxes fallidos sin procesos NODRIA activos.

## Repaquete y prueba exacta v68 — 2026-12-14

- ZIP exacto `dist/NODRIA-Portable-LAN-20261214-v68.zip`: 176.819.490 bytes; SHA-256 `80731dbeefa0be09676473ca2f62a4b6c7e02c4e814a8d7501d77279689c9973`. Sidecar e informe detached acompañan al ZIP; el informe está también en `docs/portable/VERIFICATION-v68.md` en el repositorio.
- v68 corrige la ruta de los informes v66/v67 que se incluyen en el paquete. Reutiliza el hash del árbol de aplicación de v66/v67; el empaquetador comprobó enlaces a los dos informes, doble serialización idéntica y el test verificó el ZIP exacto extraído.
- La suite exacta v68 terminó con código 0: 36 migraciones, 43 tablas RLS, Auth/roles, preferencias/carrito/archivos compartidos, checkout concurrente e idempotente, persistencia, backup/restore, lifecycle Windows y smoke WSL2 por interfaz virtual. No es aceptación en hardware LAN físico.
- Este ciclo no repitió TypeScript, ESLint, Vitest/Node, build online ni auditoría de dependencias; los resultados de v67 corresponden al mismo hash del árbol de aplicación, pero siguen siendo ejecuciones previas. Continúan pendientes todos los bloqueos P0/P1/P2 de abajo.

## Repaquete documental v67 verificado — 2026-12-14

- ZIP exacto `dist/NODRIA-Portable-LAN-20261214-v67.zip`: 176.813.428 bytes; SHA-256 `9ece0c1df357b7c8b1ccd3367714635445eda3be5f424bc1de40fe6d6191e514`. El sidecar y el informe detached exacto acompañan al artefacto; el informe también está incluido en `docs/portable/VERIFICATION-v67.md`.
- Es un repaquete documental de `.next-portable-v66`; conserva el hash de aplicación `939921b74d271a4ab02de792fa9c82e88f69df4451dfdb9c5a277d396f50c57c`. La build no se recompiló; el ZIP exacto v67 sí se extrajo y probó nuevamente.
- La suite exacta terminó con código 0, incluyendo 36 migraciones, 43 tablas RLS, Auth/roles/lockout, recursos locales, aislamiento y estado compartido, checkout concurrente/idempotente, persistencia, backup/restore, launch/restart/stop y cliente Ubuntu WSL2. WSL2 obtuvo HTTP 200 para storefront, asset y Auth health en `172.30.64.1:60979`; PostgreSQL/PostgREST quedaron en loopback.
- Ningún cambio de aplicación ocurrió entre v66 y v67; ambos ZIP tienen test exacto. Los gates de source ejecutados para este ciclo fueron 389 Vitest + 34 Node, TypeScript, ESLint y audit de producción, todos con código 0.
- Siguen bloqueando producción las pruebas online autenticadas y la reconciliación Supabase, HTTPS local, aceptación Windows limpio, LAN física, offline con Internet bloqueado, cargas 1/5/10/25/50 y revisión de licencia/notices. El paquete no confiere derechos de redistribución.

## Paquete portable reproducible v66 — 2026-12-14

- El ZIP exacto `dist/NODRIA-Portable-LAN-20261214-v66.zip` mide 176.809.134 bytes y su SHA-256 es `0ddef05c0b165645a990b2c3a0740b9a2e6cb362d7cc705b56001aafbfaed4a0`. El informe exacto está en [VERIFICATION-v66.md](portable/VERIFICATION-v66.md).
- Se generó `.next-portable-v66` desde un workspace aislado sin `.env`; Next.js 16.5.1 compiló TypeScript y produjo 42 rutas. El manifiesto registra el commit `b44de1c`, `sourceWorkingTreeDirty: true` y el hash del árbol de aplicación (3.949 archivos).
- El empaquetador genera inventario de 80 dependencias de producción, incluye 83 textos de licencia disponibles y falla si los dos ZIP del mismo staging no tienen el mismo tamaño y SHA-256. `pnpm test` pasó 52/52 archivos y 389/389 Vitest + 34/34 Node; `pnpm lint`, TypeScript y `pnpm audit --prod` terminaron con código 0.
- La prueba del ZIP exacto pasó en Windows y con cliente Ubuntu WSL2. Aplicó las 36 migraciones, confirmó RLS en 43 tablas, recursos locales, aislamiento/Auth, carrito/preferencias/archivos compartidos, checkout concurrente idempotente, persistencia, backup/restore y lifecycle de procesos. WSL2 recibió HTTP 200 para storefront, asset local y Auth health por `172.30.64.1:59065`; servicios de datos solo en loopback.
- Este avance mejora la trazabilidad y la reproducción del ZIP desde un mismo staging. **No** demuestra una build bit a bit idéntica desde otra máquina ni resuelve la aceptación online, Windows limpio, LAN física u offline con salida a Internet bloqueada.
- La raíz de NODRIA sigue sin licencia declarada; el paquete advierte que no concede derechos de redistribución, informa de `client-only` sin texto de licencia en su raíz y aún no incorpora los textos independientes de Node.js y PostgREST.

## Revalidación de checkout y entrega portable v65 — 2026-12-14

- El release documental v65 se empaquetó desde la build de aplicación `.next-portable-v64` ya probada; solo cambian los documentos incluidos. El ZIP exacto mide 176.664.572 bytes, SHA-256 `f78d589adea5fb5804d13023a0e68c1b5cf1a0966b7909e41708ff70b187e67f`; su suite local y la prueba WSL2 pasaron con código 0. El informe detached y sidecar v65 son la evidencia de hash y validación del ZIP distribuido.
- Se corrigió la recuperación del checkout cuando el pedido pudo confirmarse en servidor pero la respuesta se perdió: la pestaña conserva una clave idempotente opaca y un resumen mínimo de artículos, sin guardar datos personales ni hashes derivados de ellos. Un conflicto conserva la misma clave para impedir un pedido duplicado; el servidor valida el payload, precio y stock. La regresión conectada cubre respuesta perdida, payload distinto, reintento y un solo pedido.
- `pnpm install --frozen-lockfile`, TypeScript, ESLint, `pnpm test` (52 archivos/389 Vitest y 28 Node), `pnpm test:e2e` (19/19 en 2,1 min), build web (42 rutas) y `pnpm audit --registry=https://registry.npmjs.org` terminaron con código 0; el audit no encontró vulnerabilidades conocidas.
- En proyectos Supabase efímeros: connected-domains 6/6, checkout-connected 4/4, B2B conectado 1/1, roles 1/1 y cliente/B2B 1/1. La regresión de checkout incluye payload cambiado, persistencia de la clave y ausencia de datos personales/hashes en `sessionStorage`. Se aplicaron las 36 migraciones y seed en cada proyecto y los runners limpiaron sus recursos. La guarda Windows de runners también pasó. El registro previo de SQL/pgTAP/DB lint permanece en el bloque anterior.
- El standalone portable v64 se compiló desde un workspace temporal/offline sin `.env`; Next.js 16.5.1 generó 42 rutas y pasó TypeScript. El ZIP v64 exacto mide 176.663.832 bytes, SHA-256 `9a915b6c22f1530bfca944ed7cead80ef52774e27b1761b42eabe599625199c9`; las suites local y WSL2 pasaron con código 0. Node.js 24.22.3 Authenticode, PostgreSQL 16.16, PostgREST 16.6 y hashes de procedencia fueron verificados por el empaquetador.
- La suite v64 aplicó 36 migraciones, confirmó RLS en 43 tablas, revisó Auth/roles/lockout, activos locales (15 recursos JS/CSS, 52 imágenes de catálogo y 64 de PC Builder), preferencias/carrito/archivos compartidos e aislamiento, checkout concurrente/idempotente, persistencia tras reinicio PostgreSQL, backup/restauración con checksums y launch/restart/stop Windows. Ubuntu WSL2 (`172.30.66.211`) obtuvo HTTP 200 para storefront, asset y Auth health en `172.30.64.1:57815`; PostgreSQL/PostgREST permanecieron en loopback. No se modificó el firewall.
- El informe detached `dist/NODRIA-Portable-LAN-20261214-v64-VERIFICATION.md` y el sidecar SHA-256 acompañan al ZIP. v63 continúa intacto como artefacto histórico.
- Smoke de solo lectura al deployment Vercel: `/`, `/catalogo`, `/acceso`, `/configurador`, `/checkout` y `/api/search?q=pc` devolvieron HTTP 200; la búsqueda informó `source=supabase`, `total=4`. El deployment sigue en el commit `b44de1c`; no se publicó este árbol y no se escribieron datos remotos. Esto no valida Auth/RLS/Storage/pedidos remotos ni incluye las correcciones locales.
- El warning de hidratación `caret-color: transparent` reapareció en `/empresas`; `rg` no encuentra esa regla en el código de ejecución. No se ocultó ni se atribuye a NODRIA. Los informes detached de cada ZIP con hash y prueba exacta acompañan los artefactos en `dist/`.
- Aún bloquean producción: reconciliar el esquema remoto sin ledger de migraciones (faltan tablas de preferencias/archivos), probar Auth/RLS/Storage y flujos de negocio online, cliente físico, Internet bloqueado, HTTPS local confiable, Windows limpio/servicio y carga progresiva de negocio. No se declara producción.

## Revalidación de inventario y gates — 2026-12-14

- Hallazgo confirmado y corregido en el árbol local: el rol `anon` podía consultar directamente las filas físicas/reservadas de `public.inventory`. La migración `20261214100000_restrict_public_inventory_access.sql` retira esa policy y el grant anónimo; el catálogo conserva una RPC de disponibilidad agregada y el acceso de staff autenticado sigue con RLS. El configurador usa la RPC en lugar de consultar inventario.
- PostgreSQL efímero `nodria-qa-fad25ede`: 36 migraciones + seed; DB lint `public,private` sin errores; 8 suites pgTAP/305 aserciones; 11 SQL planos; concurrencia RMA vía dos conexiones `dblink`; todos pasaron.
- Fuente local: TypeScript, ESLint, 52 archivos/388 Vitest + 28 Node, Next.js 16.5.1 build (42 rutas), demo E2E 19/19 y audit de producción sin vulnerabilidades conocidas pasaron. Se mantiene warning `caret-color: transparent` sin atribución y warnings `NO_COLOR`/`FORCE_COLOR`.
- El cambio está sin commit y no se desplegó. La migración no está aplicada a Supabase alojado. Vercel Production continúa en `b44de1c`; v59 es anterior al cambio. No se presentan estas pruebas locales como validación online/LAN/Windows limpio. El ZIP v60 exacto y su prueba ya están registrados abajo; cualquier repaquete posterior requiere su propia prueba exacta.
- Los ZIP exactos v60 y v61 pasaron sus suites desde extracciones temporales limpias; v61 es repaquete documental desde la misma build de aplicación. Se comprobaron 36 migraciones, 43 tablas RLS, Auth/roles, activos JS/CSS e imágenes, estado multi-contexto de preferencias/carrito/archivos, checkout concurrente, persistencia, backup/restore y lifecycle Windows. v61: 176.659.032 bytes, SHA-256 `ccdce496fa6116068f0640f4b394cfcec98040e1a11c6cdf3ca7cee5d24c6518`. La aceptación de modos remotos/ambientales sigue pendiente.
- v62 es un repaquete documental desde la misma build de aplicación, que incorpora la matriz corregida y el historial de v21 claramente fechado. El informe de verificación adjunto registra el hash, tamaño y resultado sobre el ZIP v62 exacto.

## Resultado de esta ejecución

- El árbol de trabajo continúa en `feat/portable-offline-edition`, sobre `b44de1c`; hay cambios locales sin commit. No se hizo push ni se desplegó este árbol.
- Instalación congelada con `pnpm install --frozen-lockfile`: código 0.
- `pnpm exec tsc --noEmit`: código 0.
- `pnpm lint`: código 0.
- `pnpm test`: 52 archivos y 388 pruebas Vitest, más 28 pruebas Node, aprobados en esta revisión. El mensaje de error de persistencia de cotizaciones se emite deliberadamente por un caso que verifica el fallo; la prueba pasó.
- `pnpm audit --registry=https://registry.npmjs.org`: código 0, sin vulnerabilidades conocidas reportadas.
- Build portable aislado `.next-portable-v55`: Next.js 16.5.1, TypeScript y 42 rutas generadas; sin cargar archivos `.env`.
- Build web de producción aislado tras la corrección de imports JSON ESM: compiló, TypeScript pasó y generó 42 rutas. El entorno fue demo sin URL/clave de Supabase; no demuestra la conexión remota.
- E2E demo en copia temporal aislada: 19/19 aprobados después de corregir los imports JSON ESM. Se observó el mismatch de hidratación `caret-color: transparent`; no se encontró esa declaración en código del proyecto y la fuente de la mutación sigue sin atribuirse.
- Inventario actual de `tests/`: 109 archivos, incluidos 20 SQL, 6 runners PowerShell y 65 fuentes `test/spec`. `pnpm test`, el E2E demo y el runner portable cubren subconjuntos concretos; no se afirma que todas las suites especializadas se hayan ejecutado.
- Los runners de límites Auth/RLS, checkout conectado, dominios conectados y bootstrap de roles apuntaban o podían apuntar al stack local compartido. Se endurecieron para exigir una copia bajo `%TEMP%` y `project_id` efímero `nodria-qa-<8-hex-id>`; las fixtures derivan el contenedor de ese id. La nueva prueba de guarda pasó 3/3; el parseo PowerShell pasó y los cuatro runners rechazaron la raíz normal antes de Docker/API. El flujo completo sigue pendiente porque Docker no está disponible; no se tocó la base compartida.
- `tests/integration/support-flow/concurrent-return-review.sql` ya no borra filas preexistentes con IDs fijos antes de crear datos: aborta si detecta colisión y exige `NODRIA_TEST_SANDBOX=on`. La SQL no se ejecutó en este corte; la variable es una salvaguarda adicional, no reemplaza la comprobación manual de que el destino sea efímero.

## ZIP portable de referencia probado

- `dist/NODRIA-Portable-LAN-20261212-v55.zip`
- Tamaño: 176.648.840 bytes (168,47 MiB).
- SHA-256: `e14b9a484ea388c45facfb2edcdfd2554eca9f69637275098c31cb9c23ee3b9a`.
- La suite se ejecutó sobre el ZIP exacto en una extracción temporal aislada y terminó con código 0. Aplicó 35 migraciones en PostgreSQL efímero; verificó RLS en 43 tablas, gateway local, Auth y aislamiento, carrito/preferencias/archivos compartidos entre sesiones, recuperación offline, checkout concurrente/idempotente, persistencia, backup/restauración con checksums y lifecycle de procesos Windows.
- La comprobación de red desde la suite fue entre contextos/direcciones simuladas en el mismo host. No equivale a una segunda máquina física, Windows limpio ni a Internet bloqueado.

El ZIP generado en esta entrega se prueba después de empaquetarlo y se identifica
por nombre, tamaño, SHA-256 y resultado de la suite exacta en el registro de
entrega. Este informe conserva v55 como referencia anterior y no presenta esa
referencia como el artefacto final.

## Hosting y base de datos remotos

- Proyecto Vercel `nodria-academico`, deployment Production `dpl_8j3av8XsnmeGaT8upD9QCU7nsW8F`, estado `READY`, commit `b44de1c632a3bd15688e87a9fe49ed850d3afe8c` (`main`). El alias `https://nodria-academico.vercel.app` devolvió HTTP 200 en `/`, `/catalogo` y `/api/search?q=pc`; la búsqueda devolvió `source=supabase` y `total=4`.
- Esto prueba únicamente rutas públicas de la versión desplegada en `b44de1c`. No prueba Auth, permisos/RLS, Storage, pedidos ni el árbol local con cambios. La versión local no está publicada.
- El proyecto Supabase configurado (`ypnhdxpejcbcyjiosrhf`) informa cero filas de historial de migraciones. Su esquema ya contiene datos/tablas existentes; la inspección de solo lectura confirma que aún faltan `user_store_preferences` y `account_files`, requeridas por dos migraciones locales recientes. No se aplicaron migraciones nuevas ni se escribieron datos en este corte; primero hace falta reconciliar el esquema existente y establecer una estrategia de backup/rollback comprobable.
- En una ejecución anterior se revocó `EXECUTE` directo a roles API sobre `public.rls_auto_enable()` manteniendo el event trigger registrado. No se cambiaron filas de negocio. El resto de avisos de seguridad de Supabase requiere validación de roles y ajustes de Auth; no se silenció en código.
- El Security Advisor remoto informa cero hallazgos críticos. Mantiene un aviso porque la protección de contraseñas filtradas está desactivada; la organización Supabase está en plan Free y la documentación del proveedor indica que esta opción requiere Pro o superior. No se inició un cambio de facturación.
- El Advisor también mantiene 13 avisos genéricos sobre RPC `SECURITY DEFINER` ejecutables por usuarios autenticados. La inspección SQL remota confirmó `search_path` vacío en esas funciones: las RPC CRM/aprovisionamiento comprueban `auth.uid()` y el helper de rol de staff; las dos RPC de inventario delegan en un helper privado que requiere identidad y rol de almacén; la RPC de reseñas limita la consulta a `auth.uid()`. Son rutas deliberadas del cliente autenticado, no se revocaron a ciegas; queda pendiente la batería de pruebas remotas por rol/tenant.
- El proyecto Vercel aún muestra Node `26.x` en su configuración. El paquete fija `engines.node` en `24.x` y `.node-version` en `24.22.3`; según la documentación oficial de Vercel, `engines.node` prevalece para la siguiente build, pero todavía no se ha verificado con un nuevo deployment.

## Bloqueos de aceptación

1. Reconciliar y validar las migraciones online contra el esquema Supabase existente y sus datos; no desplegar el árbol local hasta demostrar compatibilidad.
2. Validar Auth/RLS/roles y operaciones de negocio online con cuentas de prueba controladas, sin confundir el smoke público con aceptación funcional.
3. Ejecutar el deployment online del commit final tras superar el punto anterior; comparar build y rutas con el ZIP/código entregado.
4. Probar LAN desde una máquina o dispositivo distinto, incluidos móvil y red Wi-Fi/Ethernet.
5. Probar offline bloqueando salida a Internet de forma aislada y demostrar que recursos, navegación y operaciones locales siguen disponibles.
6. Validar HTTPS local con certificado confiable, Windows limpio, instalación/servicio y procedimiento de actualización.
7. Completar las suites SQL/E2E especializadas y flujos de negocio que siguen pendientes en una base efímera. Hay evidencia anterior registrada de 36 migraciones, 8 pgTAP/305 aserciones, 11 SQL planos, DB lint y concurrencia RMA; no asumir que esto cubre todos los runners ni todos los flujos B2B/CRM/procurement/RMA.
8. Revisar la advertencia `caret-color: transparent` y atribuir su origen antes de cerrar el warning de consola/hidratación.

## Pendientes de cierre tras v78

| Prioridad | Pendiente confirmado | Criterio de cierre verificable | Dependencia/bloqueo actual |
|---|---|---|---|
| P0 | Fuente candidata revisada e integrada | Revisar el diff, fijar el commit final, pasar los workflows sobre la revisión remota y asociar build/ZIP/deployment al mismo hash | Rama `codex/nodria-release-candidate`, PR borrador #1. Gates locales pasan; el primer CI falló durante instalación con error de múltiples documentos; se cambió la acción de setup y falta repetir CI. No se ha desplegado. |
| P0 | Compatibilidad del esquema Supabase alojado | Obtener backup restaurable, comparar catálogo/funciones/RLS contra las 36 migraciones, resolver el ledger ausente y ejecutar migraciones únicamente en staging aislado; repetir pgTAP, DB lint y RBAC allí | El remoto tiene datos, no registra migraciones y le faltan `user_store_preferences` y `account_files`; no es un sandbox seguro |
| P0 | Equivalencia online autenticada | Con cuenta de prueba y deployment de la revisión candidata recorrer registro/login/callback/logout, roles, RLS, Storage, carrito, checkout simulado, CRM/B2B/operaciones y recuperación de errores; comprobar los efectos de DB | El deployment público solo tiene smoke GET y sigue en `b44de1c`; no se validó sesión, escritura ni la revisión candidata. No se hicieron escrituras remotas. |
| P0 | Aceptación LAN física y estabilidad WSL | Probar otro ordenador y móvil por IP/hostname LAN, sesiones/roles, cambios compartidos, reconexión y aislamiento de servicios internos. Repetir cliente virtual bajo una política de red permisiva autorizada | No hay segundo dispositivo disponible. El ZIP v77 pasó WSL2; el ZIP exacto v78 expiró por una regla local `Block` coincidente y no se cambió firewall. Esto no demuestra una aceptación LAN estable. |
| P0 | Offline real | Bloquear egress en una VM/namespace aislado, observar solicitudes del navegador/servidor y recorrer Auth, catálogo, operaciones y chatbot; servicios inherentemente externos deben mostrar indisponibilidad | No se bloqueó Internet ni se midió egress; la prueba WSL solo intentó acceder por LAN al host. |
| P0 | Windows limpio y lifecycle SCM | Ejecutar el ZIP exacto en runner Windows efímero, instalar/inicializar, crear admin, reiniciar, detener, backup/restore y validar el servicio sin dependencias de desarrollo | v78 se probó en el Windows de desarrollo; el workflow Windows falló antes del test exacto al instalar dependencias. Se corrigió setup de pnpm y checksum; repetición pendiente. La aceptación física separada sigue pendiente. |
| P1 | TLS y confianza del certificado LAN | Validar HTTPS local con certificado confiable para clientes Windows/móviles, cookies Secure, origen/CSRF y procedimiento de renovación/distribución de CA | v78 validó TLS/CA/hostname desde el host; otro dispositivo y la instalación de una CA de confianza aún no se probaron. |
| P1 | Servicio y actualizaciones Windows | Ejecutar el lifecycle de WinSW en CI Windows y completar instalación/desinstalación; después implementar actualización in-place con backup, migraciones y rollback compatible | Hay scripts opcionales y un gate CI para SCM; no se ha ejecutado el CI. No existe actualizador in-place. |
| P1 | Concurrencia de negocio y carga | Ejecutar con sesiones/roles distintos casos de stock, recepciones, cancelaciones, CRM, presupuestos, devoluciones y RMA; carga progresiva 1/5/10/25/50 con p95/p99, errores, CPU/RAM/DB y consistencia | Hay evidencia de checkout de última unidad y una concurrencia RMA anterior; no hay suite completa ni mediciones de carga/hardware |
| P1 | Cobertura de flujos y paridad | Completar cada fila parcial de la matriz en los tres modos y revisar Admin, CRM, proveedores, compras, picking/packing/envíos, soporte, reviews/moderación, reporting, backups y todos los roles | La prueba portable cubre rutas críticas concretas, no todos los flujos de negocio/UI; la matriz conserva muchos estados parciales |
| P1 | Funciones declaradas ausentes | Diseñar/importar/exportar negocio con permisos y validación; decidir alcance de bandeja persistente de notificaciones y probar cada operación existente | La matriz marca importación/exportación como no implementada; no existe bandeja general de notificaciones identificada |
| P1 | Recuperación/upgrade de datos | Probar backup corrupto, disco lleno, restauración/versiones compatibles, actualización desde versión anterior y rollback con fixtures aislados; documentar retención y custodia | El paquete ya pasó backup/restore de PostgreSQL, pero no upgrade in-place entre versiones ni desastre de almacenamiento |
| P1 | UX, accesibilidad y navegador | Revisar teclado/lector, foco, contraste, responsive, estados vacíos/error/carga, controles y consola en las páginas y roles; atribuir `caret-color: transparent` | La suite portable comprueba assets/HTTP; no hay aceptación completa a11y. El warning de hidratación sigue sin origen atribuido |
| P2 | Licencia, notices y recursos | Titular elige licencia NODRIA; revisar 80 dependencias, binarios Node/PostgREST, PostgreSQL, fuentes, fotos y otros recursos; incluir textos/atribuciones y una SBOM final | `package.json` no declara licencia; `client-only` carece de texto raíz; notices independientes de Node/PostgREST y procedencia visual no cerrados |
| P2 | Reproducción desde fuente limpia | Reproducir build/ZIP en runner Windows efímero desde revisión fuente fijada y comparar inventario/hash; registrar versiones de compresor y asegurar que no dependa de un árbol dirty | Los ZIP v77/v78 se crearon localmente; su test exacto pasó en Windows de desarrollo. CI deberá aportar evidencia desde el commit remoto. |
| P2 | Pipeline de release y evidencia | Automatizar build → ZIP único → test de ese ZIP → SHA-256/reporte, conservar artefactos y enlazar resultados al commit | `.github/workflows/portable-release.yml` ya está publicado en el PR; el primer run falló durante setup de dependencias. La nueva revisión debe producir y adjuntar el ZIP y sus evidencias para cerrar este punto. |

### Orden recomendado

1. Resolver el modelo de staging Supabase y la validación online con una copia aislada; conservar producción fuera de las pruebas.
2. Cerrar HTTPS, offline y aceptación LAN; usar una VM Windows limpia y un segundo cliente físico para las pruebas de aceptación.
3. Implementar los gaps requeridos (servicio/update e import/export), recorrer todos los flujos por roles y completar las pruebas concurrentes/de carga.
4. Resolver accesibilidad/hidratación, licencias y procedencia de recursos; ejecutar la revisión de seguridad posterior.
5. Automatizar el release desde una revisión fuente limpia, ejecutar todos los gates contra el ZIP final exacto y recalcular matriz/hash/informe.

## Veredicto

El ZIP v78 exacto pasó la suite local; su prueba desde WSL2 expiró al acceder al storefront debido a una regla `Block` local confirmada, y no se modificó el firewall. El ZIP v77 anterior sí completó ese recorrido virtual, pero no sustituye una aceptación estable desde otro dispositivo. Los gates generales del código fuente pasan localmente; aún falta ejecutar CI desde el commit candidato y generar un ZIP desde ese runner. El sitio público solo tiene evidencia de rutas GET de una revisión anterior: no se validaron Auth, RLS, Storage ni operaciones autenticadas. Tampoco se verificaron egress bloqueado, aceptación LAN física, esquema remoto aislado, carga completa ni Windows limpio en runner. Por ello, NODRIA no está preparado para producción.
