@echo off
setlocal
cd /d "%~dp0"
title Instalar SeedDump
set "SERVIDOR=C:\Program Files (x86)\Steam\steamapps\common\SCP Secret Laboratory Dedicated Server"
if exist "%SERVIDOR%\SCPSL_Data\Managed\LabApi.dll" goto compilar
:pedir
set /p "SERVIDOR=Escribe la carpeta donde esta LocalAdmin.exe: "
if not exist "%SERVIDOR%\SCPSL_Data\Managed\LabApi.dll" (
  echo Ahi no esta el servidor dedicado. Prueba otra vez.
  goto pedir
)
:compilar
dotnet build SeedDump.csproj -c Release "-p:Servidor=%SERVIDOR%"
if errorlevel 1 (
  echo.
  echo No se pudo compilar. Cierra el servidor si esta abierto y copia el error de arriba.
  pause
  exit /b 1
)
echo.
echo Plugin instalado. Inicia LocalAdmin.exe y espera a "Waiting for players".
pause
