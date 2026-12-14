@echo off
setlocal
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0Firewall-NODRIA.ps1" %*
set "RESULT=%ERRORLEVEL%"
if not "%RESULT%"=="0" (
  echo [NODRIA] No se cambio el firewall. Revisa la ventana administrativa y la categoria de red Private.
  pause
)
exit /b %RESULT%
