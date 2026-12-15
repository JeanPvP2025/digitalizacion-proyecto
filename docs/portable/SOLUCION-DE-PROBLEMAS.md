# Diagnóstico de NODRIA portable
## No aparece la página
1. Comprueba que la consola indique que PostgreSQL, PostgREST y la aplicación están listos.
2. Comprueba la IP elegida con `ipconfig` y que el dispositivo cliente siga conectado a la misma LAN.
3. Verifica que el puerto web no esté ocupado y que Windows Firewall permita TCP solo desde `LocalSubnet` en el perfil privado.
4. Consulta `logs/nodria-error.log`, `logs/postgrest-error.log` y `logs/postgresql.log`. No compartas `config/instance.json` ni `config/postgrest.conf`.
## El servidor responde en su consola, pero el cliente agota el tiempo de espera
1. Ejecuta `Diagnostico-LAN-NODRIA.ps1` con la IP y el puerto elegidos. Comprueba el bind HTTPS y lee los avisos de Windows Firewall.
2. Si el diagnóstico encuentra una regla entrante `Block` para el `caddy.exe` de esta instalación, su puerto o el perfil privado, esa regla puede prevalecer sobre una regla `Allow`. `Configurar-Firewall-NODRIA.bat -Action Enable` informa del conflicto y no elimina ni cambia reglas existentes.
3. Pide al administrador de Windows que revise solo la regla conflictiva y su alcance. No desactives el firewall completo, no permitas cualquier programa/dirección/puerto y no abras el router.
4. Después vuelve a probar desde un dispositivo distinto, valida el certificado HTTPS y repite el diagnóstico. Un HTTP 200 obtenido desde el propio servidor no prueba conectividad desde la LAN.
## La autenticación falla
- En el primer inicio, usa el código temporal mostrado por la consola para crear la primera cuenta administradora.
- Revisa que el equipo cliente esté accediendo a la IP del servidor y no a `localhost`.
- La recuperación por correo no está disponible en modo portable. Pide a la persona operadora del servidor que ejecute `Administrar-Recuperacion-NODRIA.bat` localmente. El procedimiento pide una contraseña nueva, revoca las sesiones existentes y registra la acción; no envíes credenciales por correo o mensajería.
## El servidor no inicia
- Comprueba espacio libre y que la carpeta extraída permita escritura.
- Si hay un archivo PID sospechoso o un puerto privado ocupado, detén el diagnóstico y conserva los datos. No borres `postmaster.pid`, `data/db` ni procesos manualmente.
- Usa `Detener-NODRIA.bat` para detener procesos registrados. Si la identidad no coincide, el script deja el proceso intacto.
- No cambies ni retires migraciones ya aplicadas; el lanzador valida su checksum y se detiene ante una discrepancia.
## Copias
`Copia-de-Seguridad.bat` crea un archivo `.dump`, verifica su estructura y genera un archivo `.json` con el hash. La suite aislada del ZIP v29 probó backup y restauración, conservó la base anterior y comprobó los bytes de archivos restaurados. Aún falta repetir el procedimiento en una máquina Windows limpia.
