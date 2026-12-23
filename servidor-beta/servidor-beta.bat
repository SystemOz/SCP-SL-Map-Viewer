@echo off
setlocal EnableExtensions DisableDelayedExpansion
title Servidor beta de SCP:SL
rem Crea una segunda instancia del servidor dedicado, aislada de la que instala Steam.
rem hoster_policy.txt con "gamedir_for_configs: true" hace que LocalAdmin, el juego y
rem LabAPI guarden config y plugins dentro de esta carpeta y no en %%APPDATA%%.
set "APP=996560"
set "PUERTO=7778"
set "PROYECTO=%~dp0.."
set "BASE=%LOCALAPPDATA%\SCPSL-MapViewer"
set "STEAMCMD=%BASE%\steamcmd"
set "GUARDADO=%BASE%\servidor-beta.txt"
set "DESTINO="
if not exist "%BASE%" mkdir "%BASE%"
if exist "%GUARDADO%" set /p DESTINO=<"%GUARDADO%"
if defined DESTINO goto menu

:carpeta
set "DESTINO=%SystemDrive%\SCPSL-Servidor-Beta"
echo.
echo Carpeta para el servidor beta. Pulsa Enter para usar %DESTINO%
set /p "DESTINO=Carpeta: "
set "DESTINO=%DESTINO:"=%"
if "%DESTINO:~-1%"=="\" set "DESTINO=%DESTINO:~0,-1%"
if not "%DESTINO:steamapps=%"=="%DESTINO%" goto carpeta_steam
if exist "%DESTINO%\LocalAdmin.exe" if not exist "%DESTINO%\hoster_policy.txt" goto carpeta_ajena
>"%GUARDADO%" echo %DESTINO%
goto menu

:carpeta_steam
echo Esa carpeta es de Steam y ahi esta tu servidor estable. Elige otra.
goto carpeta
:carpeta_ajena
echo Ahi ya hay un servidor que no creo este asistente. Elige una carpeta vacia.
goto carpeta

:menu
echo.
echo ================ SERVIDOR BETA ================
echo  Carpeta: %DESTINO%
echo  Puerto:  %PUERTO%   (tu estable sigue en el 7777)
echo.
echo  1. Instalar o actualizar la beta
echo  2. Instalar el plugin SeedDump en la beta
echo  3. Iniciar la beta
echo  4. Abrir la carpeta de plugins de la beta
echo  5. Salir
echo ===============================================
set "OPCION="
set /p "OPCION=Opcion: "
if "%OPCION%"=="1" goto instalar
if "%OPCION%"=="2" goto plugin
if "%OPCION%"=="3" goto iniciar
if "%OPCION%"=="4" goto plugins
if "%OPCION%"=="5" exit /b 0
goto menu

:instalar
if exist "%STEAMCMD%\steamcmd.exe" goto descargar
echo Descargando SteamCMD de Valve...
if not exist "%STEAMCMD%" mkdir "%STEAMCMD%"
curl.exe -fL -o "%STEAMCMD%\steamcmd.zip" https://steamcdn-a.akamaihd.net/client/installer/steamcmd.zip
if errorlevel 1 goto sin_steamcmd
tar.exe -xf "%STEAMCMD%\steamcmd.zip" -C "%STEAMCMD%"
if not exist "%STEAMCMD%\steamcmd.exe" goto sin_steamcmd
echo Preparando SteamCMD...
"%STEAMCMD%\steamcmd.exe" +quit <nul

:descargar
if not exist "%DESTINO%" mkdir "%DESTINO%"
if not exist "%DESTINO%" goto sin_destino
>"%DESTINO%\hoster_policy.txt" echo gamedir_for_configs: true
rem La primera vez SteamCMD suele responder "Missing configuration": aun no tiene los datos
rem de la app. Al repetir ya los tiene.
set "INTENTO=0"
:reintentar
set /a INTENTO+=1
call :bajar public-beta
if not errorlevel 1 if exist "%DESTINO%\SCPSL_Data\Managed\Northwood.SCPSL.dll" goto instalado
if %INTENTO% GEQ 3 goto no_instalado
echo.
echo SteamCMD no termino. Se reintenta (%INTENTO% de 2)...
goto reintentar

:no_instalado
echo.
echo No se instalo la 15.0. Cierra el servidor beta si esta abierto y copia el error de arriba.
goto menu

:bajar
echo.
echo Descargando la rama %1. Puede tardar varios minutos...
"%STEAMCMD%\steamcmd.exe" +force_install_dir "%DESTINO%" +login anonymous +app_info_update 1 +app_update %APP% -beta %1 validate +quit <nul
exit /b %ERRORLEVEL%

:instalado
rem Se escribe otra vez por si la descarga trajo su propio archivo.
>"%DESTINO%\hoster_policy.txt" echo gamedir_for_configs: true
echo.
echo Beta lista. Tu servidor estable no se ha tocado.
goto menu

:plugin
if not exist "%DESTINO%\SCPSL_Data\Managed\LabApi.dll" goto falta
dotnet build "%PROYECTO%\plugin\SeedDump\SeedDump.csproj" -c Release "-p:Servidor=%DESTINO%" "-p:Destino=%DESTINO%\AppData\SCP Secret Laboratory\LabAPI\plugins\%PUERTO%" <nul
if errorlevel 1 goto mal_plugin
echo.
echo SeedDump instalado solo en la beta. Ahora usa la opcion 3.
goto menu

:mal_plugin
echo.
echo No se pudo compilar. Cierra el servidor beta si esta abierto y copia el error de arriba.
goto menu

:iniciar
if not exist "%DESTINO%\LocalAdmin.exe" goto falta
>"%DESTINO%\hoster_policy.txt" echo gamedir_for_configs: true
rem /D es imprescindible: hoster_policy.txt se lee desde la carpeta de trabajo.
rem --skipHomeCheck: con gamedir_for_configs, LocalAdmin cree que falta la carpeta de usuario
rem y se cierra. cmd /k deja la ventana abierta para poder leer cualquier error.
start "SCP:SL BETA %PUERTO%" /D "%DESTINO%" cmd /k LocalAdmin.exe %PUERTO% --skipHomeCheck
goto menu

:plugins
if not exist "%DESTINO%\AppData\SCP Secret Laboratory\LabAPI\plugins\%PUERTO%" mkdir "%DESTINO%\AppData\SCP Secret Laboratory\LabAPI\plugins\%PUERTO%"
explorer "%DESTINO%\AppData\SCP Secret Laboratory\LabAPI\plugins\%PUERTO%"
goto menu

:falta
echo Primero instala la beta con la opcion 1.
goto menu
:sin_steamcmd
echo No se pudo descargar SteamCMD. Revisa tu conexion.
goto menu
:sin_destino
echo No se pudo crear la carpeta %DESTINO%.
del "%GUARDADO%"
goto carpeta
