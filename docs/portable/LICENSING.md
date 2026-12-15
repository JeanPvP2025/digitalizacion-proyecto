# Licencias y procedencia del paquete portable

## NODRIA

El proyecto no declara un campo `license` en `package.json` ni contiene un archivo de licencia raíz en la revisión auditada. Este paquete no concede por sí mismo derechos de redistribución sobre NODRIA. La persona titular debe elegir y aprobar la licencia del producto antes de distribuirlo públicamente o conceder derechos adicionales.

## Dependencias de la aplicación

`DEPENDENCIES.json` registra el grafo de dependencias de producción informado por `pnpm licenses list --prod --json`, incluidas versiones, licencia declarada por cada paquete y enlaces HTTPS de origen disponibles. Los avisos `LICENSE`, `LICENCE`, `COPYING` y `NOTICE` encontrados en la raíz de cada paquete se copian bajo `third-party-licenses/` y se acompañan de su SHA-256. Cuando no aparece un texto en la raíz del paquete, el manifiesto lo indica como `not-found-in-package-root`; esto no significa que la dependencia carezca de licencia.

El inventario es evidencia de metadatos declarados y avisos recogidos, no una revisión jurídica ni una conclusión de compatibilidad de licencias. Revisa expresamente las licencias compuestas o con condiciones antes de redistribuir.

## Runtimes incluidos

`runtime-manifest.json` y los manifiestos dentro de `bin/` identifican versiones, fuentes oficiales y hashes fijados para Node.js, PostgreSQL, PostgREST, Caddy y WinSW. El paquete incluye el SBOM y la licencia publicada por Caddy, la licencia de WinSW y los directorios `share` del runtime de PostgreSQL. El runtime de Node.js y el ejecutable de PostgREST se distribuyen como binarios seleccionados; sus textos de licencia no se incorporan actualmente como archivos separados en esta edición. WinSW requiere .NET Framework 4.6.2 o posterior, normalmente incluido en Windows 10/11 mantenido.

La procedencia y el hash de un binario no sustituyen la inclusión y revisión de sus condiciones de licencia. Añadir los avisos de Node.js, PostgREST y los recursos visuales empaquetados al inventario completo sigue siendo un requisito antes de declarar cerrada la revisión jurídica de distribución.

## Estado de distribución

Este material documenta el contenido que genera el pipeline. No debe interpretarse como autorización para revender, publicar o relicenciar NODRIA ni como certificación jurídica del paquete.
