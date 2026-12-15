# Verificación portable v77

**Fecha:** 2026-12-14. **Estado:** suite exacta aprobada en Windows de desarrollo y cliente WSL2 virtual; no equivale a aceptación LAN física ni a preparación para producción.

- Artefacto exacto: `dist/NODRIA-Portable-LAN-20261214-v77.zip`.
- Tamaño: 195.233.277 bytes.
- SHA-256: `eb263ecc70bacf31130346c3fa57bfd5fba0f7ae0a0ddf5112956b45a66c1326`.
- Comando: `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261214-v77.zip --lan-address 172.30.64.1 --wsl-distribution Ubuntu`; código de salida 0.
- El empaquetador completó su comprobación de reproducibilidad por doble serialización. La inspección del inventario del ZIP no encontró rutas `.env`, datos de instalación, bases de datos ni copias de seguridad.
- En una extracción aislada se aplicaron 36 migraciones, se verificó RLS en 43 tablas, invariantes de jerarquía/auditoría/ACL, arranque de la aplicación y sus 15 assets Next, imágenes locales del catálogo y PC Builder, Auth/RBAC/lockout/logout, rotación y replay de refresh tokens, aislamiento por cuenta, carrito/preferencias/archivos compartidos, checkout concurrente e idempotente, persistencia tras reiniciar PostgreSQL y restauración con checksums.
- El ciclo Windows validó inicio desde una ruta con espacios, código de primer administrador de un solo uso, reset administrativo auditado, backup/restauración, retención de datos posteriores al backup, reinicio y parada bajo cultura `es-ES`. La configuración de servicio se validó sin modificar SCM ni ACL; no se instaló un servicio real.
- Cliente Ubuntu WSL2 `172.30.66.211` → interfaz host `172.30.64.1:55948`: TLS verificó CA y hostname; el cliente descargó storefront y un asset local, registró el primer administrador, consultó su identidad autenticada y recibió 403 ante una mutación con origen cruzado. PostgreSQL y PostgREST permanecieron ligados a loopback.
- El diagnóstico avisó de una regla `Allow` TCP de Caddy más amplia que los puertos/perfiles/direcciones necesarios. Fue una lectura diagnóstica; no se modificó ninguna regla de firewall, interfaz de red ni router.
- La primera ejecución exacta falló porque el runner reutilizó el estado de la instalación local, cuyo código de administrador ya estaba consumido. La segunda detectó que el launcher LAN mantiene abierta la consola hasta completar el registro. Se corrigió el runner para usar una instalación limpia independiente y registrar el administrador WSL antes de cerrar la consola; la ejecución exacta final terminó con código 0.

**Límites:** WSL2 es una interfaz virtual del mismo ordenador y no representa una máquina física ni una VM Windows limpia. No se verificaron salida a Internet bloqueada, el ciclo real del Service Control Manager, cargas 1/5/10/25/50, flujos autenticados en Vercel/Supabase ni compatibilidad del esquema remoto. El build online y los gates generales corresponden a ejecuciones anteriores sobre el mismo código de aplicación. No se desplegó ni se escribieron datos remotos.
