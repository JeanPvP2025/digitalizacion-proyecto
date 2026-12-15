@echo off
setlocal
title Generador de NODRIA-Portable.zip
color 0A
cd /d "%~dp0"
if not defined NODRIA_PORTABLE_OUTPUT_NAME set "NODRIA_PORTABLE_OUTPUT_NAME=NODRIA-Portable-LAN"

echo [NODRIA] Generando un paquete nuevo sin sobrescribir entregables existentes...
"portable-runtime\bin\node\node.exe" scripts\portable\package-portable.mjs
if errorlevel 1 goto FAILED

echo [NODRIA] El empaquetador verifico y genero el ZIP indicado en la consola.
pause
exit /b 0

:FAILED
echo [NODRIA] El empaquetado fallo. No se declara exito por la existencia de un ZIP anterior.
pause
exit /b 1
