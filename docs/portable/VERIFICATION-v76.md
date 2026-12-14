# Verificación portable v76

**Fecha:** 2026-12-14. **Estado:** pruebas locales aprobadas; acceso LAN externo bloqueado por la política del Windows de prueba. No declarar listo para producción.

- Artefacto exacto: `dist/NODRIA-Portable-LAN-20261214-v76.zip`.
- Tamaño: 195.231.130 bytes.
- SHA-256: `d4fe955beabe0def23cf3b5edce79f41ffbf6e855b66f74ddbfe431c3f30f250`.
- `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261214-v76.zip`: código 0 sobre una extracción aislada exacta.
- La suite local pasó las 36 migraciones, RLS en 43 tablas, invariantes SQL/ACL/event trigger, aplicación y 15 assets Next, Auth/roles/lockout/logout, rechazo de origen no permitido, aislamiento y persistencia de archivos/preferencias/carritos/búsquedas/comparador/PC builds, checkout concurrente e idempotente, persistencia tras reiniciar PostgreSQL, seed, backup/restauración con checksums y ciclo de launch/stop. La parada pasó bajo cultura `es-ES`.
- `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261214-v76.zip --lan-address 172.30.64.1 --wsl-distribution Ubuntu`: código 1 al solicitar `/` desde el cliente WSL2; curl 28 agotó 15 segundos. Windows sí validó HTTPS con CA/hostname, salud de aplicación y base de datos en `172.30.64.1:57768`, y los servicios PostgreSQL/PostgREST solo escuchaban en loopback.
- El cliente Ubuntu WSL2 (`172.30.66.211`) tenía una ruta IPv4 separada al host. La inspección de solo lectura de `ActiveStore` encontró dos reglas entrantes `Block` para el `caddy.exe` de esa extracción: TCP y UDP, cualquier puerto/origen, perfil `Private, Public`. Windows no expuso el perfil de la interfaz virtual. No se modificó el firewall. Es una causa probable del timeout, no una prueba concluyente mientras no se verifique el perfil efectivo de esa interfaz.
- `Get-NodriaFirewallBlockConflicts` clasificó la regla TCP observada como conflicto para perfil `Private` sin cambiar ajustes. Los fixtures de firewall y el preflight están incluidos; no se ejecutó el configurador elevado ni se borró ninguna regla.
- El runner detuvo los servicios registrados; después quedaron cero marcadores y cero procesos del sandbox. El sandbox WSL2 y sus logs se conservaron. El ZIP no contiene `.env`, bases de datos ni copias de seguridad.
- Gates de source repetidos: TypeScript, ESLint, 389 Vitest en 52 archivos, 35 pruebas Node, audit de producción y fixtures PowerShell: código 0. La build online de 42 rutas y Playwright demo 19/19 corresponden a una ejecución anterior sobre el mismo código de aplicación; esta revisión solo cambió scripts portables, pruebas y documentación.

**No acreditado:** acceso desde hardware LAN, Windows limpio/SCM, ejecución con Internet bloqueado, cargas 1/5/10/25/50, flujos autenticados online o compatibilidad del esquema remoto Supabase. Se requieren esas verificaciones antes de producción.
