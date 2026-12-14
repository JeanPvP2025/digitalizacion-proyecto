# Informe de verificación del ZIP portable NODRIA v68
**Fecha:** 14 de diciembre de 2026

**Artefacto:** `NODRIA-Portable-LAN-20261214-v68.zip`

**Tamaño:** 176.819.490 bytes

**SHA-256:** `80731dbeefa0be09676473ca2f62a4b6c7e02c4e814a8d7501d77279689c9973`

**Sidecar:** `NODRIA-Portable-LAN-20261214-v68.zip.sha256`
## Construcción y trazabilidad
- v68 corrige la ubicación interna de los informes v66/v67 y sus enlaces relativos. No cambia la aplicación ni los binarios; reutiliza `.next-portable-v66`.
- Comando: `NODRIA_PORTABLE_OUTPUT_NAME=NODRIA-Portable-LAN-20261214-v68 pnpm portable:package .next-portable-v66`. Terminó con código 0. El empaquetador verificó dos serializaciones de idéntico tamaño y SHA-256, y rechazó el ZIP si faltaba cualquiera de los informes enlazados.
- El manifiesto declara commit fuente `b44de1c632a3bd15688e87a9fe49ed850d3afe8c`, árbol fuente sucio, hash de aplicación `939921b74d271a4ab02de792fa9c82e88f69df4451dfdb9c5a277d396f50c57c`, 3.949 archivos / 112.404.201 bytes y 80 dependencias de producción. `client-only` no contiene un archivo de licencia en la raíz del paquete.
- Se comprobó que el ZIP incluye `docs/portable/VERIFICATION-v66.md` y `docs/portable/VERIFICATION-v67.md`, junto a los documentos que enlazan esas rutas. Una revisión de nombres no encontró entradas `.env`, `.pem`, `.pfx`, `.p12` o `.key`; no equivale a una auditoría de secretos del contenido completo.
## Prueba sobre el ZIP exacto
Comando ejecutado, código de salida 0:
```powershell
pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261214-v68.zip --lan-address 172.30.64.1 --wsl-distribution Ubuntu
```
La prueba extrajo ese ZIP en un directorio aislado nuevo e inicializó PostgreSQL efímero. Aplicó las 36 migraciones; verificó RLS en 43 tablas, controles de ACL/event trigger, integridad de jerarquías y auditoría sensible; recorrió Auth local, bootstrap de administrador de un solo uso, roles, lockout, logout, replay de refresh tokens y rechazo de orígenes/hosts no permitidos. También verificó aislamiento y persistencia compartida de carrito, preferencias y archivos entre sesiones, los 15 recursos JS/CSS, 52 imágenes de producto y 64 del PC Builder, checkout concurrente de la última unidad con un solo comprador e idempotencia, persistencia tras reinicio de PostgreSQL, seed, backup/restauración con checksums y launch/restart/stop de los servicios del paquete.
Ubuntu WSL2 (`172.30.66.211`) obtuvo HTTP 200 para storefront, un asset local y Auth health mediante `172.30.64.1:64475`. PostgreSQL y PostgREST permanecieron en loopback. Esto acredita una interfaz virtual cliente distinta del loopback dentro del mismo equipo, no un segundo dispositivo físico.
## Límites de esta evidencia
- No se repitieron TypeScript, ESLint, Vitest/Node, build online ni auditoría de dependencias en este repaquete documental. El árbol de aplicación es idéntico al de v66/v67 por hash; los gates de fuente documentados allí son evidencia histórica asociada a ese árbol, no una nueva ejecución v68.
- No se probó Windows limpio, CI Windows remoto, servicio de Windows, actualización in-place, cliente LAN físico, HTTPS local, Internet bloqueado, autenticación/operaciones Supabase online ni carga de 1/5/10/25/50 usuarios.
- El sitio público sigue siendo el deployment anterior y no se modificaron Vercel, Supabase, Netlify, producción, firewall o router. No se hicieron escrituras remotas.
- La raíz de NODRIA sigue sin licencia declarada; faltan revisión legal y de procedencia de recursos, además de notices independientes completos para los runtimes.
v68 pasa la suite portable exacta descrita arriba. Este resultado no certifica equivalencia online/LAN/local ni preparación para producción.
