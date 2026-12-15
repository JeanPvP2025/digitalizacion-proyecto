@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Launch-NODRIA.ps1" %*
set "RESULT=%ERRORLEVEL%"
if not "%RESULT%"=="0" (
  echo [NODRIA] No se pudo iniciar el servidor. Consulta la carpeta logs.
  pause
)
exit /b %RESULT%
