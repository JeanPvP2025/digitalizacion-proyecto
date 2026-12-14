@echo off
setlocal
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0Administrar-Recuperacion-NODRIA.ps1"
set "NODRIA_EXIT=%ERRORLEVEL%"
echo.
pause
exit /b %NODRIA_EXIT%
