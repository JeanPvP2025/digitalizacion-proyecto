# Informe de verificación del ZIP portable NODRIA v69
**Fecha:** 14 de diciembre de 2026

**Artefacto:** `NODRIA-Portable-LAN-20261214-v69.zip`

**Tamaño:** 176.822.762 bytes

**SHA-256:** `e40f2d50d07f4c5e4855ec14362d29fe5cb8d5b699eb6d2fa796bfa4de269ecb`

**Sidecar:** `NODRIA-Portable-LAN-20261214-v69.zip.sha256`
## Construcción y trazabilidad
- v69 corrige el último enlace relativo roto en la documentación portable y empaqueta los informes v66, v67 y v68 bajo `docs/portable/`.
- Comando: `NODRIA_PORTABLE_OUTPUT_NAME=NODRIA-Portable-LAN-20261214-v69 pnpm portable:package .next-portable-v66`. Código 0. El empaquetador verificó dos serializaciones de idéntico tamaño/SHA y la presencia de los tres informes.
- Una revisión de los nueve documentos Markdown del ZIP resolvió todos sus enlaces relativos a archivos existentes: 0 enlaces rotos.
- El manifiesto declara commit `b44de1c632a3bd15688e87a9fe49ed850d3afe8c`, árbol fuente sucio, hash de aplicación `939921b74d271a4ab02de792fa9c82e88f69df4451dfdb9c5a277d396f50c57c`, 3.949 archivos / 112.404.201 bytes y 80 dependencias de producción. No cambió el árbol de aplicación frente a v66-v68.
## Prueba local sobre el ZIP exacto
Comando, código de salida 0:
```powershell
pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261214-v69.zip
```
El runner extrajo el ZIP exacto en un sandbox nuevo, aplicó las 36 migraciones y comprobó RLS en 43 tablas, controles ACL/event trigger, integridad de datos, Auth local y roles, bootstrap de administrador, lockout, logout y replay de refresh tokens; recursos locales; aislamiento y persistencia compartida de carrito, preferencias y archivos; concurrencia del checkout de última unidad e idempotencia; persistencia tras reinicio de PostgreSQL; seed; backup/restore con checksums; diagnóstico LAN local; y arranque, reinicio y parada segura de los servicios portables. La suite terminó con `Portable isolated test suite passed.`
## Conectividad virtual WSL2: fallo reproducido
- Se ejecutó dos veces la suite exacta con `--lan-address 172.30.64.1 --wsl-distribution Ubuntu`; ambas terminaron con código 1 por timeout de `curl` desde WSL2 al puerto web (`64390` y `49796`).
- El runner confirmó que Next.js estaba escuchando en la IP elegida (`172.30.64.1`), que el diagnóstico HTTP desde Windows respondía y que PostgreSQL/PostgREST estaban en loopback. `ip route get 172.30.64.1` en Ubuntu informó ruta por `eth0`, origen `172.30.66.211`. Aun así, el cliente WSL no recibió bytes en 15 segundos.
- La evidencia localiza el fallo en el trayecto de red WSL2 → interfaz host después de la comprobación local; no determina si la causa exacta es firewall efectivo, HNS/Hyper-V o el entorno WSL. No se modificaron reglas de firewall ni red. La prueba v68 había logrado ese smoke una vez, pero v69 no se declara verificado por WSL2.
- Los dos sandboxes fallidos se conservaron para diagnóstico y los servicios de prueba se detuvieron. No se dejó un proceso NODRIA activo.
## Límites
- TypeScript, ESLint, Vitest/Node completos, build online y auditoría de dependencias no se reejecutaron en este ciclo documental; los gates asociados al mismo hash de aplicación son resultados históricos de v67, no ejecuciones v69.
- No se verificaron Windows limpio/CI, segundo dispositivo físico, HTTPS local, Internet bloqueado, autenticación/operaciones Supabase online ni carga 1/5/10/25/50.
- No se modificaron Vercel, Supabase, Netlify, producción, firewall ni router. El deployment público sigue en la revisión anterior.
- La raíz de NODRIA continúa sin licencia declarada; siguen pendientes revisión legal, procedencia de recursos y notices completos de runtimes.
La prueba local v69 pasó. La conectividad WSL2 falló dos veces y la aceptación física/remota sigue abierta; NODRIA no está certificado para producción.
