# Verificación fallida del ZIP portable NODRIA v73
**Fecha:** 14 de diciembre de 2026

**Artefacto:** `NODRIA-Portable-LAN-20261214-v73.zip`

**Tamaño:** 195.222.871 bytes

**SHA-256:** `230892a9e63c13f3a3dc7527d3574aff546d32a13ce552089a2a8f12b1ba2cff`
## Resultado
La suite se ejecutó sobre el ZIP exacto extraído en un directorio aislado y terminó con código 1. Pasaron 36 migraciones, RLS en 43 tablas, recursos locales, autenticación, permisos, aislamiento, archivos/preferencias/carrito compartidos, checkout concurrente e idempotente, persistencia, backup/restauración y los launchers Windows.
La comprobación HTTPS local confirmó una cadena de CA y hostname válidos, el proxy Caddy ligado a la IP LAN seleccionada, Next.js ligado a loopback y PostgreSQL/PostgREST solo en loopback. La suite se detuvo antes de enviar peticiones desde Ubuntu WSL2 porque el runner no reconoció esas líneas del diagnóstico.
## Causa raíz y corrección
La segunda aserción del runner también comparaba textos con tildes generados por PowerShell; el proceso los decodificó como UTF-8 aunque usaba la página de códigos de Windows. La revisión siguiente comprueba identificadores ASCII estables (`NODRIA HTTPS`, `Next.js solo escucha en loopback`) además de los estados y listeners de PostgreSQL/PostgREST. El ZIP v73 no se acepta como entregable validado; su fallo permanece registrado.
## Límites
No se modificaron firewall, router ni servicios externos. La parte de WSL2 no se alcanzó en esta ejecución; por tanto, el resultado no acredita conectividad desde otro entorno virtual ni desde un cliente físico.
