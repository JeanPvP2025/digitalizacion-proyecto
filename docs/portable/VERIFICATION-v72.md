# Verificación fallida del ZIP portable NODRIA v72
**Fecha:** 14 de diciembre de 2026

**Artefacto:** `NODRIA-Portable-LAN-20261214-v72.zip`

**Tamaño:** 195.220.547 bytes

**SHA-256:** `4326b85b41ccaa23dcda00ca47b0adc9d3161fbb729b998f79870b3d1a63d922`
## Resultado
La suite se ejecutó contra el ZIP exacto extraído en un directorio aislado y terminó con código 1. Las 36 migraciones, las 43 tablas RLS, los recursos locales, la autenticación, los roles, el aislamiento de cuentas, los archivos y preferencias compartidos, la compra concurrente de la última unidad, idempotencia, persistencia y seed pasaron.
## Causa raíz y corrección
El diagnóstico LAN de v72 terminó correctamente y reportó HTTP 200 en la aplicación, PostgreSQL y PostgREST disponibles en loopback, ambos servicios de datos limitados a loopback y que la prueba no acreditaba un cliente físico. La aserción del runner falló porque comparaba el texto localizado `Aplicación` con salida de PowerShell decodificada como UTF-8 aunque Windows había escrito con otra página de códigos. No era un fallo de disponibilidad de los servicios.
El runner ahora comprueba el segmento ASCII estable `NODRIA: HTTP 200 en 127.0.0.1:` y conserva las comprobaciones de ambos servicios y del límite físico. La siguiente suite exacta debe confirmar esta corrección sobre el artefacto que la contiene.
## Límites
v72 no se acepta como entregable validado. El runner conservó el sandbox fallido para diagnóstico; no se cambiaron firewall, router ni bases de datos externas. Esta prueba no equivale a LAN física, Windows limpio ni red aislada de Internet.
