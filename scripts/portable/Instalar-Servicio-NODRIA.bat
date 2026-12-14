@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Install-Service-NODRIA.ps1" -Install -StartAfterInstall
set "RESULT=%ERRORLEVEL%"
if not "%RESULT%"=="0" (
  echo [NODRIA] No se pudo instalar y verificar el servicio. Consulta logs y ejecuta el desinstalador solo si Windows confirma que el servicio no esta instalado.
  pause
)
exit /b %RESULT%
