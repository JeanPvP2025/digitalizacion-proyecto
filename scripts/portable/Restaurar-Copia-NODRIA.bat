@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Restore-NODRIA.ps1"
set "RESULT=%ERRORLEVEL%"
if not "%RESULT%"=="0" (
  echo [NODRIA] No se restauro la copia. Consulta el mensaje de error; el servidor no se ha iniciado.
  pause
)
exit /b %RESULT%
