# Informe de verificación del ZIP portable NODRIA v67
**Fecha:** 14 de diciembre de 2026

**Artefacto:** `NODRIA-Portable-LAN-20261214-v67.zip`

**Tamaño:** 176.813.428 bytes

**SHA-256:** `9ece0c1df357b7c8b1ccd3367714635445eda3be5f424bc1de40fe6d6191e514`

**Sidecar:** `NODRIA-Portable-LAN-20261214-v67.zip.sha256`
## Construcción
- Repaquete documental sobre `.next-portable-v66`; conserva el mismo árbol de aplicación, SHA-256 `939921b74d271a4ab02de792fa9c82e88f69df4451dfdb9c5a277d396f50c57c` (3.949 archivos / 112.404.201 bytes). El manifiesto registra el commit `b44de1c632a3bd15688e87a9fe49ed850d3afe8c` y `sourceWorkingTreeDirty: true`.
- `NODRIA_PORTABLE_OUTPUT_NAME=NODRIA-Portable-LAN-20261214-v67 pnpm portable:package .next-portable-v66`: código 0. La doble serialización del mismo staging produjo el mismo tamaño y SHA-256 antes de publicar v67.
- El paquete contiene documentación actualizada y el informe de pruebas v66. El manifiesto de dependencias registra 80 paquetes de producción y 83 textos encontrados; no contiene rutas locales.
## Pruebas sobre el ZIP exacto
Comando ejecutado desde la raíz del repositorio, con código 0:
```powershell
node scripts/portable/test-portable-runtime.mjs --package "dist/NODRIA-Portable-LAN-20261214-v67.zip" --lan-address 172.30.64.1 --wsl-distribution Ubuntu
```
La suite extrajo v67 en un directorio temporal nuevo e inicializó PostgreSQL aislado. Aplicó las 36 migraciones y seed; verificó RLS en 43 tablas, controles del event trigger, integridad de categorías y auditoría; Auth/roles, código de bootstrap de un solo uso, lockout, logout, replay de refresh tokens, Host/Origin; aislamiento y persistencia multidispositivo de carrito, preferencias y archivos; activos locales (15 recursos JS/CSS, 52 imágenes de producto y 64 del PC Builder); checkout concurrente de última unidad, rechazo del segundo comprador e idempotencia; persistencia tras reiniciar PostgreSQL; backup/restore con checksums y conservación de la base previa; arranque, reinicio y parada segura de los servicios del paquete.
Ubuntu WSL2 (`172.30.66.211`) obtuvo HTTP 200 para storefront, un asset local y Auth health a través de `172.30.64.1:60979`. El diagnóstico confirmó que PostgreSQL y PostgREST solo escuchaban en loopback. Es una conexión real desde una interfaz virtual separada del loopback en el mismo ordenador, no aceptación desde hardware físico.
## Gates de código asociados
- `pnpm test`: 52/52 archivos y 389/389 pruebas Vitest; 34/34 pruebas Node.
- `pnpm exec tsc --noEmit`, `pnpm lint` y `pnpm audit --prod --registry=https://registry.npmjs.org`: código 0. La auditoría no encontró vulnerabilidades conocidas.
- La build `.next-portable-v66` compiló con Next.js 16.5.1, TypeScript y 42 rutas, sin cargar `.env`. El árbol de trabajo fuente estaba sucio; el hash identifica el árbol de aplicación empaquetado, pero no atribuye esos cambios al commit Git por sí solo.
## Límites
- WSL2 no es un segundo dispositivo físico ni una instalación Windows limpia. No se bloqueó Internet, no se verificó HTTPS local ni el servicio/actualizador Windows; no se midió carga de 1/5/10/25/50 usuarios.
- No se validaron Auth, RLS, Storage ni mutaciones del backend contra Supabase alojado. Vercel y Supabase no se modificaron.
- La raíz de NODRIA no declara una licencia. `client-only` no tiene texto de licencia en la raíz del paquete; los textos de Node.js y PostgREST no se incluyen como archivos separados; sigue pendiente revisar jurídicamente runtimes y recursos visuales.
- El smoke online existente es GET público al deployment anterior `b44de1c`; no demuestra que este árbol esté desplegado ni que funcionen las rutas online autenticadas.
El ZIP v67 pasa la suite portable local y virtual descrita. NODRIA no queda certificado para producción ni para distribución pública.
