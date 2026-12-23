@echo off
title SCP-SL Map Viewer
cd /d "%~dp0"
where node >nul 2>nul
if not errorlevel 1 goto iniciar
if exist "%ProgramFiles%\nodejs\node.exe" goto ruta
echo Falta Node.js, el programa gratuito que hace funcionar el visor.
where winget >nul 2>nul
if errorlevel 1 goto manual
set "RESPUESTA="
set /p "RESPUESTA=Instalarlo ahora? (s/n): "
if /i not "%RESPUESTA%"=="s" goto manual
winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements
if not exist "%ProgramFiles%\nodejs\node.exe" goto manual
:ruta
set "PATH=%ProgramFiles%\nodejs;%PATH%"
:iniciar
node scripts\launcher.mjs
pause
exit /b
:manual
echo Instala Node.js desde https://nodejs.org y vuelve a abrir start.bat.
pause
