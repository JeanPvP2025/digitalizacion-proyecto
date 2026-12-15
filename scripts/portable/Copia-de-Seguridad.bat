@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Backup-NODRIA.ps1"
set "RESULT=%ERRORLEVEL%"
if not "%RESULT%"=="0" (
  echo [NODRIA] No se completo ni valido la copia de seguridad.
  pause
)
exit /b %RESULT%
