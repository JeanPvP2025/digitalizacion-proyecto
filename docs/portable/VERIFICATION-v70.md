# Informe de verificación del ZIP portable NODRIA v70
**Fecha:** 14 de diciembre de 2026

**Artefacto:** `NODRIA-Portable-LAN-20261214-v70.zip`

**Tamaño:** 176.826.528 bytes

**SHA-256:** `6dc1be7d44ded25b2621dba7123035119082acc14769904e7b9183e3ed28832e`

**Sidecar:** `NODRIA-Portable-LAN-20261214-v70.zip.sha256`
## Construcción y trazabilidad
- v70 incorpora el informe detallado v69 (incluyendo el fallo WSL reproducido) y el estado actualizado en los diez documentos Markdown del paquete. Los cuatro informes v66-v69 están en `docs/portable/`.
- Comando: `NODRIA_PORTABLE_OUTPUT_NAME=NODRIA-Portable-LAN-20261214-v70 pnpm portable:package .next-portable-v66`. Código 0. El empaquetador verificó dos serializaciones de idéntico tamaño/SHA y la presencia de los informes v66-v69.
- Auditoría de enlaces Markdown en los diez documentos del ZIP: 0 enlaces relativos rotos.
- El manifiesto declara commit `b44de1c632a3bd15688e87a9fe49ed850d3afe8c`, árbol fuente dirty, hash de aplicación `939921b74d271a4ab02de792fa9c82e88f69df4451dfdb9c5a277d396f50c57c`, 3.949 archivos / 112.404.201 bytes y 80 dependencias de producción. v70 solo cambia documentación/empaquetado frente a v66-v69.
## Prueba sobre el ZIP exacto
Comando, código de salida 0:
```powershell
pnpm portable:test -- --package dist/NODRIA-Portable-LAN-20261214-v70.zip --lan-address 172.30.64.1 --wsl-distribution Ubuntu
```
El runner extrajo v70 en un sandbox aislado, aplicó las 36 migraciones, confirmó RLS en 43 tablas y comprobó ACL/event trigger, integridad de categorías y auditoría sensible; Auth/roles/bootstrap de un solo uso, lockout, logout y rechazo de replay; aislamiento y persistencia de carrito, preferencias y archivos entre sesiones; recursos JS/CSS e imágenes locales; checkout concurrente de última unidad con un ganador e idempotencia; persistencia tras reinicio PostgreSQL; seed; backup/restore con checksums; y lifecycle de procesos Windows.
Ubuntu WSL2 (`172.30.66.211`) obtuvo HTTP 200 para storefront, un asset local y Auth health a través de `172.30.64.1:53763`. El diagnóstico comprobó que PostgreSQL y PostgREST permanecían en loopback.
## Interpretación y límites
- v69 había expirado dos veces al probar WSL2, tras verificar el listener LAN desde Windows. En la repetición v70 la ruta virtual funcionó sin cambios de firewall/red. El comportamiento fue intermitente; no se atribuye una causa concreta. WSL2 sigue siendo un cliente virtual dentro del mismo ordenador, no un dispositivo físico ni una instalación Windows limpia.
- TypeScript, ESLint, Vitest/Node completos, build online y auditoría de dependencias no se repitieron en este repaquete documental; los gates de fuente asociados al mismo hash de aplicación son evidencia histórica de v67, no ejecuciones v70.
- No se verificaron Windows limpio/CI, segundo dispositivo físico, HTTPS local, Internet bloqueado, autenticación/operaciones Supabase online ni carga 1/5/10/25/50.
- No se modificaron Vercel, Supabase, Netlify, producción, firewall o router. El deployment público sigue en la revisión anterior y el árbol fuente está sucio.
- La raíz de NODRIA continúa sin licencia declarada; faltan revisión legal, procedencia de recursos y notices completos de runtimes.
El ZIP v70 pasa su suite portable exacta en Windows de desarrollo y cliente WSL2 virtual. Esto no certifica equivalencia online/LAN física/offline ni preparación para producción.
