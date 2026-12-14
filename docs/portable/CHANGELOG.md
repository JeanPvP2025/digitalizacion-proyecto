# Historial de la edición portable

## v70 — 2026-12-14 — registro del resultado de red

- Incluye en el ZIP el informe v69, que distingue la suite local aprobada de los dos timeouts WSL2 reproducidos.
- Empaqueta el backlog actualizado, la matriz y los resultados de aceptación documentados de v69; corrige enlaces relativos del historial para que resuelvan dentro del ZIP.
- v70 reutiliza el árbol de aplicación `.next-portable-v66`; el informe exacto v70 y el sidecar se entregan junto al ZIP.

## v69 — 2026-12-14 — enlaces autocontenidos de evidencia

- Incluye en `docs/portable/` los informes de verificación v66, v67 y v68; el empaquetador falla si falta alguno.
- Sustituye una referencia de `TESTING.md` al informe detached v66 por el informe v66 incluido, para que los enlaces documentales resuelvan también al consultar el ZIP extraído.
- v69 conserva el árbol de aplicación de `.next-portable-v66`; su verificación exacta y sidecar se entregan junto al ZIP.

## v68 — 2026-12-14 — rutas de evidencia dentro del ZIP

- Conserva los informes v66 y v67 en `docs/portable/`, las rutas a las que apuntan los documentos de readiness, pruebas y paridad.
- v68 solo corrige el empaquetado y los enlaces a evidencia; reutiliza el árbol de aplicación de `.next-portable-v66`.
- El informe de verificación del ZIP v68 y su sidecar SHA-256 acompañan al artefacto fuera del ZIP.

## v67 — 2026-12-14 — repaquete de evidencia

- Añade al paquete el informe de la suite del ZIP v66 y actualiza la documentación de estado, pruebas, release-readiness y equivalencia funcional.
- Reutiliza el árbol de aplicación `.next-portable-v66` sin cambiar su contenido; el manifiesto vuelve a registrar su hash y etiqueta el nuevo artefacto.
- La verificación de v67 debe consultarse en el informe detached que acompaña al ZIP de nombre y hash exactos.

## v66 — 2026-12-14 — candidato de empaquetado

- El manifiesto portable identifica la versión de NODRIA, el nombre del artefacto, el commit fuente, si el árbol de trabajo tenía cambios y el SHA-256 del árbol de aplicación empaquetado.
- El ZIP usa marcas de tiempo normalizadas y el empaquetador serializa dos veces el mismo staging; falla si tamaño o SHA-256 difieren.
- El paquete incorpora un manifiesto de dependencias de producción, los textos de licencia disponibles en las raíces de los paquetes y este inventario de límites legales.

Este registro describe cambios del empaquetador. No declara que el candidato haya superado pruebas de aceptación de Windows limpio, LAN física, offline con Internet bloqueado, HTTPS local, autenticación remota o preparación para producción. Consulta `docs/RELEASE_READINESS.md` y el informe de verificación asociado al ZIP exacto.
