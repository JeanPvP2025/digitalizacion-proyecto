# Verificación portable v75

**Fecha:** 2026-12-14. **Estado:** validación parcial; acceso LAN bloqueado por la política del Windows de prueba.

- Artefacto exacto: `dist/NODRIA-Portable-LAN-20261214-v75.zip`.
- Tamaño: 195.227.193 bytes.
- SHA-256: `844aab26c8b8daf57519e8ba9eaf44bb581fa5386283aa9995ad160c41ce5518`.
- Comando: `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261214-v75.zip --lan-address 172.30.64.1 --wsl-distribution Ubuntu`; terminó con código 1 en la petición externa de portada.
- Pasaron antes de ese bloqueo: extracción del ZIP exacto, 36 migraciones, RLS en 43 tablas, invariantes SQL/ACL/event trigger, build y assets locales, Auth/roles/lockout/logout, rechazo de origen no permitido, aislamiento y persistencia de archivos/preferencias/carritos/búsquedas/comparador/PC builds, checkout concurrente e idempotente, persistencia tras reiniciar PostgreSQL, seed, backup/restauración con checksums y flujos de inicio/parada Windows. La parada pasó bajo cultura `es-ES`.
- Windows comprobó HTTPS, CA/hostname, salud de aplicación y base de datos en `172.30.64.1:64352`; las comprobaciones confirmaron PostgreSQL y PostgREST solo en loopback.
- El cliente Ubuntu WSL2 (`172.30.66.211`) llegó por una ruta IPv4 separada, pero la petición HTTPS de `/` expiró a los 15 segundos (curl 28). No se completaron descarga de assets ni autenticación desde WSL2.
- Diagnóstico de solo lectura en `ActiveStore`: había reglas entrantes `Block` vinculadas al `caddy.exe` extraído, TCP y UDP, cualquier puerto/origen, perfiles `Private, Public`. La interfaz virtual no expuso un perfil de red verificable. No se modificó el firewall. La regla coincide con el ejecutable y los perfiles LAN habituales y es una causa probable del timeout; no se atribuye como causa única sin una prueba con una política que permita la conexión.
- El launcher detuvo los servicios registrados en el sandbox. Verificación posterior: cero marcadores de proceso y cero ejecutables activos dentro de esa extracción. El sandbox y sus logs se conservaron para diagnóstico.

**Conclusión:** v75 no acredita el acceso LAN desde otro dispositivo porque la política de firewall impidió completar la conexión. Tampoco acredita instalación Windows limpia, Windows Service Control Manager, hardware LAN físico, funcionamiento con Internet bloqueado, cargas 1/5/10/25/50 ni flujos autenticados online. No está listo para producción.
