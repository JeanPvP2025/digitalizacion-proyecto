# Verificación portable v78

**Fecha:** 2026-12-14. **Estado:** pruebas locales aprobadas; prueba de acceso LAN WSL2 bloqueada por la regla de firewall activa para esta extracción. No declarar la suite completa aprobada.

- Artefacto exacto: `dist/NODRIA-Portable-LAN-20261214-v78.zip`.
- Tamaño: 195.235.511 bytes.
- SHA-256: `13eb822dd94baab40a0b6a9855485d6b52a4d801aecd7e6a100dad97dda53753`.
- Inventario: incluidos el informe v77, launchers y servicios; no se encontraron rutas `.env` ni directorios de datos/backups de instalación.
- Comando: `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261214-v78.zip --lan-address 172.30.64.1 --wsl-distribution Ubuntu`; terminó con código 1 en la solicitud HTTPS WSL2.
- Repetición local del mismo ZIP sin cliente LAN: `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261214-v78.zip`; código 0, suite aislada completa.
- Antes del bloqueo pasaron 36 migraciones, RLS en 43 tablas, invariantes SQL/ACL, arranque y assets, Auth/RBAC/lockout, aislamiento de cuenta, archivos/preferencias/carritos compartidos, checkout concurrente e idempotente, persistencia, backup/restauración, reinicio y parada regional `es-ES`. Windows validó TLS/CA/hostname y health del servidor LAN en `172.30.64.1:58787`.
- Cliente Ubuntu WSL2 `172.30.66.211` agotó 15 segundos al descargar `/` (curl 28). El diagnóstico reportó una regla entrante `Block` TCP coincidente para el Caddy de esa extracción, cualquier puerto/origen y perfiles `Private, Public`. La inspección `ActiveStore` de solo lectura confirmó una regla local vinculada al ejecutable exacto, con puertos/orígenes `Any`. No se modificó ninguna regla, interfaz o router.
- Después del fallo, el runner detuvo los servicios y dejó cero marcadores y cero procesos que referenciasen el sandbox. El sandbox de prueba se conservó como diagnóstico; contiene solo los datos efímeros generados por este test.
- La v77 anterior, con el mismo build de aplicación y runtime, sí completó el WSL2 virtual hasta storefront/assets, primer registro/autenticación y rechazo cross-origin. El resultado de v77 no convierte en aprobado este ZIP exacto v78.

**Límites:** v78 no tiene evidencia de acceso desde hardware LAN; el cliente WSL2 no completó la navegación en este intento. No se verificaron Windows limpio/SCM real, salida a Internet bloqueada, cargas 1/5/10/25/50 ni Auth/Storage/mutaciones online. No se desplegó ni se escribieron datos remotos. El resultado se atribuye al bloqueo de firewall observado en el entorno de prueba, sin cambiarlo.
