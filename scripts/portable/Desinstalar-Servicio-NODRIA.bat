@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Uninstall-Service-NODRIA.ps1" -Uninstall
set "RESULT=%ERRORLEVEL%"
if not "%RESULT%"=="0" (
  echo [NODRIA] No se pudo confirmar una desinstalacion segura. Los datos se han conservado.
  pause
)
exit /b %RESULT%
