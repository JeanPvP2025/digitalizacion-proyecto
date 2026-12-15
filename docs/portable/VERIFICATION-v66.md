# Verificación exacta de NODRIA portable v66
**Fecha:** 14 de diciembre de 2026

**Artefacto:** `NODRIA-Portable-LAN-20261214-v66.zip`

**Tamaño:** 176.809.134 bytes

**SHA-256:** `0ddef05c0b165645a990b2c3a0740b9a2e6cb362d7cc705b56001aafbfaed4a0`

**Código fuente:** commit `b44de1c632a3bd15688e87a9fe49ed850d3afe8c`, árbol sucio (`sourceWorkingTreeDirty: true`).

**Árbol de aplicación:** `.next-portable-v66`, SHA-256 `939921b74d271a4ab02de792fa9c82e88f69df4451dfdb9c5a277d396f50c57c`, 3.949 archivos / 112.404.201 bytes.
## Construcción y trazabilidad
- `NODRIA_PORTABLE_BUILD_DIR=.next-portable-v66 pnpm portable:build`: código 0; Next.js 16.5.1, TypeScript y 42 rutas. El build aislado no cargó archivos `.env`.
- `NODRIA_PORTABLE_OUTPUT_NAME=NODRIA-Portable-LAN-20261214-v66 pnpm portable:package .next-portable-v66`: código 0. El empaquetador verificó Node.js 24.22.3 y su firma Authenticode de OpenJS Foundation, PostgreSQL 16.16, PostgREST 16.6 y los hashes fijados de los artefactos.
- Se crearon dos ZIP del mismo staging, se normalizaron las marcas de tiempo ZIP extendidas y sus tamaños/SHA-256 coincidieron antes de publicar el archivo.
- `runtime-manifest.json` registra versión, nombre del artefacto, commit, estado sucio, build de origen y hash del árbol de aplicación.
- `DEPENDENCIES.json` contiene 80 paquetes de producción y no revela rutas locales; se incluyeron 83 textos de licencia encontrados. `client-only` no tenía un texto de licencia en la raíz del paquete.
## Prueba sobre el ZIP exacto
Comando ejecutado desde la raíz del repositorio, con código de salida 0 (se omite el prefijo absoluto del directorio local):
```powershell
node scripts/portable/test-portable-runtime.mjs --package "dist/NODRIA-Portable-LAN-20261214-v66.zip" --lan-address 172.30.64.1 --wsl-distribution Ubuntu
```
La suite extrajo ese ZIP en un directorio temporal nuevo e inicializó PostgreSQL aislado. Verificó las 36 migraciones, seed, RLS en 43 tablas, controles del event trigger, integridad de categorías y auditoría; Auth/roles, código de bootstrap de un solo uso, lockout, logout, replay de refresh tokens, Host/Origin; aislamiento y persistencia multidispositivo de carrito, preferencias y archivos; activos locales (15 recursos JS/CSS, 52 imágenes de producto y 64 del PC Builder); checkout concurrente de última unidad, rechazo del segundo comprador e idempotencia; persistencia tras reiniciar PostgreSQL; backup/restore con checksums y conservación de la base previa; arranque, reinicio y parada segura de los servicios del paquete.
El cliente Ubuntu WSL2 (`172.30.66.211`) obtuvo HTTP 200 para storefront, un asset local y Auth health a través de `172.30.64.1:59065`. El diagnóstico confirmó que PostgreSQL y PostgREST solo escuchaban en loopback. Es una conexión real desde una interfaz virtual separada del loopback en el mismo ordenador, no aceptación desde hardware físico.
## Gates de código de esta revisión
- `pnpm test`: 52/52 archivos y 389/389 pruebas Vitest; 34/34 pruebas Node, incluidas las regresiones de metadatos de licencia y normalización reproducible de ZIP.
- `pnpm exec tsc --noEmit`, `pnpm lint` y `pnpm audit --prod --registry=https://registry.npmjs.org`: código 0. La auditoría no encontró vulnerabilidades conocidas.
- La build portable generó 42 rutas y el manifiesto del runtime no contiene secretos. El árbol de trabajo de origen estaba sucio; el hash identifica el árbol de aplicación empaquetado, pero este artefacto no corresponde exclusivamente al commit Git indicado.
## Limitaciones
- La prueba WSL2 no demuestra acceso desde otro equipo físico ni desde Windows limpio. No se bloqueó Internet, no se probó HTTPS local ni se instaló un servicio Windows; tampoco se ejecutó carga de 1/5/10/25/50 usuarios.
- No se validaron Auth, RLS, Storage ni mutaciones del backend contra Supabase alojado. Vercel/Supabase de producción no se modificaron.
- El proyecto no declara una licencia raíz. Los avisos de Node.js y PostgREST no están incluidos como textos independientes; la procedencia de recursos visuales y la revisión jurídica de redistribución siguen pendientes.
- El smoke online previo es solo GET público y corresponde al deployment anterior `b44de1c`; no acredita que el árbol local esté desplegado ni que las rutas autenticadas online funcionen.
El ZIP v66 pasa la suite portable local y virtual descrita. NODRIA no queda certificado para producción ni para distribución pública.
