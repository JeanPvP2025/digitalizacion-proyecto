# Manual del servidor NODRIA para Windows
**Estado:** guía del prototipo portable; todavía no certifica una instalación de producción.
## Instalación
1. Extrae `NODRIA-Portable-LAN.zip` en una carpeta local estable del servidor. No lo ejecutes desde una unidad temporal ni una carpeta sincronizada.
2. Abre `NODRIA.bat`. El equipo servidor necesita Windows x64; los clientes solo necesitan un navegador.
3. Elige `LAN` para compartir la aplicación en la red privada o `local` para limitarla a ese equipo. En LAN, selecciona la IP de Ethernet o Wi-Fi y el puerto HTTPS.
4. En el primer inicio se genera PostgreSQL, se aplican las migraciones y aparece un código temporal para crear la primera cuenta administradora en `/acceso`. Comparte ese código solo con el administrador. Tras reclamarlo, el lanzador lo elimina de su configuración.
5. En modo LAN, Caddy termina TLS en la IP y el puerto que muestra la consola. Next.js, PostgreSQL y PostgREST quedan enlazados a loopback.
6. La primera ejecución LAN crea una autoridad certificadora local. Para que el navegador confíe en el certificado, un administrador debe distribuir el archivo público `data/Caddy/pki/authorities/local/root.crt` e instalarlo explícitamente en cada cliente o sustituirlo por un certificado de una autoridad ya confiable. No copies `root.key`, no desactives la validación TLS y no aceptes advertencias del navegador como solución.
## Servicio de Windows
Para mantener NODRIA ejecutándose al cerrar sesión y arrancarlo automáticamente con Windows:
1. Completa el primer inicio interactivo y reclama la cuenta administradora.
2. Detén NODRIA con `Detener-NODRIA.bat`.
3. Ejecuta `Instalar-Servicio-NODRIA.bat` como administrador. Comprueba los avisos de Windows y la URL que confirme la sonda de salud.
4. Después, `NODRIA.bat` inicia el servicio instalado y valida la disponibilidad de la aplicación y la base de datos. El servicio utiliza `NT AUTHORITY\LocalService`, supervisa sus procesos propios y reinicia tras fallos controlados.
5. Para quitar solo el servicio de esta extracción, detén NODRIA y ejecuta `Desinstalar-Servicio-NODRIA.bat` como administrador. Conserva la carpeta completa: el desinstalador no elimina la base, los archivos, los registros ni los backups.
La instalación modifica el Service Control Manager y añade permisos NTFS limitados a la cuenta `LocalService`; por eso requiere elevación explícita. No abre el firewall, no toca el almacén de certificados y no configura el router. La validación no mutante del XML se incluye en la suite portable; la prueba de instalación real corresponde al runner Windows efímero y a la aceptación física pendiente.
## Datos y operaciones
- PostgreSQL persistente: `data/db/`.
- Secretos y puertos internos: `config/instance.json` y `config/postgrest.conf`; no los publiques ni los compartas.
- Registros: `logs/`.
- Copias de seguridad: `backups/`, mediante `Copia-de-Seguridad.bat`.
- Detención: `Detener-NODRIA.bat`, que verifica las identidades de los procesos registrados antes de pararlos.
- Diagnóstico de solo lectura: `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Diagnostico-LAN-NODRIA.ps1 -Address 192.168.1.100`. Usa la IP que mostró el launcher. Revisa HTTPS con la CA y el nombre de host validados, el bind del proxy y, en el servidor, el estado local de PostgreSQL/PostgREST y que sus listeners permanezcan en loopback. Desde otro cliente indica `-CaCertificatePath` con el `root.crt` público. La prueba WSL separada no sustituye una prueba desde hardware físico.
- Restauración: detén NODRIA y ejecuta `Restaurar-Copia-NODRIA.bat`; verifica el SHA-256, carga en una base aislada y conserva la base anterior con otro nombre para permitir recuperación. El ZIP requiere confirmación escrita `RESTAURAR`.
- Firewall opcional: ejecuta `Configurar-Firewall-NODRIA.bat -Action Enable` en una red de confianza. El helper solicita elevación, toma el puerto web guardado por el launcher y limita la regla al ejecutable Caddy de esta instalación, al puerto, al perfil `Private` y a `LocalSubnet`. Antes de crearla comprueba reglas `Block` superpuestas: Windows da prioridad a `Block`, por lo que el helper se detiene y conserva esas reglas para revisión manual. Para retirar solo la regla Allow de esta instalación, usa `-Action Disable`. No cambia el router ni abre puertos a Internet.
## Recuperación administrativa de una cuenta
La edición portable permite restablecer una contraseña desde la consola del equipo servidor, sin SMTP, Internet ni un endpoint de recuperación accesible por la LAN:
1. La persona operadora inicia sesión en Windows con su cuenta autorizada y ejecuta `Administrar-Recuperacion-NODRIA.bat`.
2. Selecciona la opción de restablecimiento e indica el correo de la cuenta. La contraseña nueva se introduce dos veces en campos ocultos.
3. La herramienta se conecta únicamente a PostgreSQL en `127.0.0.1`. Muestra el ID del evento, revoca las sesiones anteriores y no altera los roles ni los datos de negocio de la cuenta.
4. Entrega la contraseña nueva directamente a la persona titular mediante un canal acordado. No la envíes por correo o mensajería sin protección.
5. Para revisar los últimos 50 eventos, vuelve a ejecutar la herramienta y elige consulta de auditoría. El registro conserva fecha UTC, identidad de Windows, ID de cuenta y un hash SHA-256 del correo normalizado.
El restablecimiento no está disponible por navegador ni por PostgREST. El acceso al sistema operativo y a la base de datos del servidor forma parte de la confianza administrativa; protege las cuentas Windows del servidor y sus copias de seguridad. La herramienta no crea cuentas, no concede roles y no incorpora una contraseña universal.
No borres ni copies una base de datos mientras los servicios estén activos. La copia de seguridad genera un archivo PostgreSQL custom, comprueba que `pg_restore` puede listar su contenido y registra SHA-256. La restauración sustituye la base activa solo después de verificar el archivo y preparar una copia restaurada aislada; detén el servidor antes de restaurar y conserva la carpeta completa hasta comprobar el siguiente arranque.
## Firewall y red
El servidor vincula Caddy a una IP local concreta. Si Windows Firewall bloquea el acceso, el helper puede crear una regla entrante limitada al ejecutable Caddy de esta instalación, al perfil `Private`, al puerto guardado y a `LocalSubnet`; no permitas `Any` ni configures reenvío en el router. La regla necesita privilegios administrativos. Si existe una regla `Block` para ese ejecutable, protocolo, puerto y perfil, Windows la prioriza: el helper informa del conflicto y no modifica ni elimina la regla existente. Revísala manualmente con el administrador de Windows; no desactives el firewall completo. Si la red está marcada como pública, cambia su perfil solo si corresponde a una red privada de confianza.
La edición LAN usa HTTPS con una CA local por instalación. HTTP queda limitado al modo individual de loopback. Siguen pendientes la confianza de la CA en clientes, el acceso desde un dispositivo físico y completar la validación del ciclo del servicio Windows en CI y en una instalación limpia.
