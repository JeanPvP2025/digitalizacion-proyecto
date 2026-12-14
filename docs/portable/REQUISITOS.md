# Requisitos de la edición portable
## Runtime incluido
- Windows x64.
- Node.js 24.22.3 (runtime incluido; Windows x64).
- PostgreSQL 16.16.
- PostgREST 16.6.
- Caddy 2.11.9 para HTTPS LAN; WinSW 2.15.0 para el servicio Windows opcional.
- Navegador moderno para cada cliente; los dispositivos clientes no instalan Node.js ni PostgreSQL.
El instalador, las versiones de Windows concretas, consumo bajo carga y requisitos mínimos de CPU/RAM/disco todavía no se han medido en un equipo limpio. Por tanto, no se publican cifras mínimas de hardware como si estuvieran verificadas.
## Red y almacenamiento
- Puerto web configurable; acceso LAN por IPv4 en esta versión.
- Los puertos PostgreSQL y PostgREST se eligen localmente y escuchan en loopback.
- Reserva espacio adicional para la base de datos, registros y copias. Su crecimiento depende del uso y aún no tiene una medición de carga.
- El equipo servidor debe permanecer encendido y en la red para que los clientes accedan.
## Disponibilidad funcional
El checkout y los pagos son simulados. La edición portable incorpora una recuperación de contraseña desde la consola local del servidor; el correo externo y la recuperación self-service no están disponibles. TLS local ya está integrado con Caddy y la instalación de servicio está implementada con WinSW; sus ciclos siguen sujetos a las pruebas exactas del paquete en CI y a la aceptación en un Windows limpio. Restauración en Windows limpio, aceptación física LAN y funcionamiento con salida a Internet bloqueada siguen pendientes.
