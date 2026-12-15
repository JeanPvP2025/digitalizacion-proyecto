# Verificación portable v74

**Fecha:** 2026-12-14. **Estado:** incompleta; no es una aceptación del paquete.

- Artefacto: `dist/NODRIA-Portable-LAN-20261214-v74.zip`.
- Tamaño comprobado: 195.225.620 bytes.
- SHA-256 comprobado: `b74ebc4426faf51c34cb03541bcd8e36cc7c57d3d0e4997f765314a54829ef4f`.
- Comando iniciado: `pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261214-v74.zip --lan-address 172.30.64.1 --wsl-distribution Ubuntu`.
- El runner validó las migraciones/RLS, Auth local y permisos, aislamiento, datos compartidos, checkout concurrente e idempotente, persistencia, backup/restauración y el arranque portable. La fase completa de cliente WSL2 no terminó; el proceso se interrumpió tras 39 minutos sin progreso observable. No se marca como aprobado.
- Desde Ubuntu WSL2 se confirmó por separado una petición HTTPS con validación de CA/hostname al endpoint LAN aislado: HTTP 200 y cuerpo de salud `status=ok`, `database=ok`. Esto no sustituye el flujo completo de aceptación del ZIP.
- Al intentar detener el sandbox exacto, `Stop-NODRIA.ps1` falló al convertir una marca ISO-8601 deserializada como `DateTime` a texto de cultura local y volver a parsearla. No detuvo procesos con ese intento. La corrección posterior validó los PID, ejecutables, argumentos, hora de inicio y directorio de datos, y detuvo únicamente los servicios registrados en ese sandbox temporal.
- El runner v74 fue interrumpido deliberadamente; su código de salida no es un resultado de la suite. El ZIP v74 se preservó sin cambios. La regresión se corrige y se vuelve a validar en v75.

**Alcance no acreditado por v74:** cliente WSL2 completo, instalación Windows limpia, Windows Service Control Manager, LAN física, operación con Internet bloqueado, carga, flujos autenticados online y aceptación de producción.
