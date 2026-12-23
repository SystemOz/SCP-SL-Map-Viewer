<div align="center">

<img src="public/assets/images/Icono.png" width="96" alt="Icono de SCP-SL Map Viewer">

# SCP-SL Map Viewer

**Escribe una seed de SCP: Secret Laboratory y mira el mapa completo, sin abrir el juego.**

[![Versión](https://img.shields.io/github/v/release/SystemOz/SCP-SL-Map-Viewer?label=versi%C3%B3n&color=52c6bd)](https://github.com/SystemOz/SCP-SL-Map-Viewer/releases/latest)
[![Pruebas](https://github.com/SystemOz/SCP-SL-Map-Viewer/actions/workflows/release.yml/badge.svg)](https://github.com/SystemOz/SCP-SL-Map-Viewer/actions)
[![Descargas](https://img.shields.io/github/downloads/SystemOz/SCP-SL-Map-Viewer/total?label=descargas&color=8f8be8)](https://github.com/SystemOz/SCP-SL-Map-Viewer/releases)
[![Licencia](https://img.shields.io/badge/licencia-MIT-e2a45f)](LICENSE)

### [⬇ Descargar la última versión](https://github.com/SystemOz/SCP-SL-Map-Viewer/releases/latest/download/SCP-SL-Map-Viewer.zip)

<img src="docs/tres-zonas.png" alt="Light, Entrance y Heavy de la seed 231439928">

</div>

## Instalar

1. [Descarga el ZIP](https://github.com/SystemOz/SCP-SL-Map-Viewer/releases/latest/download/SCP-SL-Map-Viewer.zip) y descomprímelo.
2. Abre **`start.bat`**. Si te falta [Node.js](https://nodejs.org), ofrece instalarlo.
3. El visor se abre en tu navegador. Escribe una seed y listo.

En Linux o macOS, instala Node.js 20 o posterior y ejecuta `sh start.sh`.

Después se actualiza solo cada vez que lo abres.

## Qué puedes hacer

- Ver cualquier seed con las salas, los giros y los nombres del mapa del juego.
- Elegir la versión del juego y el evento: normal, Navidad o Halloween.
- Buscar salas y ver sus coordenadas y conexiones.
- Copiar el enlace de un mapa o guardarlo como PNG.

| Una zona, con el detalle de cada sala | Toda la instalación conectada |
| --- | --- |
| ![Light Containment](docs/light.png) | ![Las tres zonas conectadas](docs/instalacion.png) |
| **Inicio** | **Versiones del juego** |
| ![Página de inicio](docs/inicio.png) | ![Panel de versiones](docs/versiones.png) |

## Versiones del juego

| Versión | Estado |
| --- | --- |
| 14.2.9 | ✓ Verificada |
| 15.0.0 beta 2 | ✓ Verificada |

**Verificada** significa que el mapa generado es idéntico al que construyó un servidor real con la misma seed. Las versiones nuevas llegan con las actualizaciones del visor.

¿Ves algo distinto en el juego? [Avísalo aquí](https://github.com/SystemOz/SCP-SL-Map-Viewer/issues/new/choose) con la seed y una captura.

<details>
<summary><b>Añadir una versión del juego desde tu propio servidor</b></summary>

<br>

Los layouts de cada versión están dentro del juego. El plugin SeedDump los exporta una vez y sirven para todas las seeds. Necesitas Windows y el [SDK de .NET](https://dotnet.microsoft.com/download).

Ejecuta **`servidor-beta\servidor-beta.bat`** y usa sus opciones en orden:

1. **Instalar la beta** en su propia carpeta, con SteamCMD.
2. **Instalar SeedDump** en ella.
3. **Iniciarla** y esperar a `Waiting for players`.

Con el visor abierto, la versión aparece sola en unos segundos. Tu servidor estable no cambia: la beta usa otra carpeta y el puerto 7778. No elijas la beta en las propiedades de Steam, porque eso sí cambiaría tu servidor estable.

Para exportar desde un servidor estable, ejecuta `plugin\SeedDump\instalar.bat`. Si alguien te pasa un `mapgen-raw-*.json`, arrástralo a la web.

</details>

<details>
<summary><b>Ajustes y API</b></summary>

<br>

`data/config.json` se crea la primera vez que abres el visor. Las actualizaciones no tocan la carpeta `data/`.

| Ajuste | Para qué sirve |
| --- | --- |
| `instalarAppAutomaticamente` | Con `false`, avisa de las versiones nuevas y decides tú |
| `actualizarPlantillas` | Buscar versiones del juego en GitHub |
| `horasEntreComprobaciones` | Cada cuánto se buscan actualizaciones |
| `carpetasVigiladas` | Carpetas extra con exportaciones de SeedDump |

| Ruta | Respuesta |
| --- | --- |
| `GET /api/maps/805924316` | Mapa con la versión predeterminada |
| `GET /api/maps/805924316?version=14.2.9&holiday=Christmas` | Versión y evento concretos |
| `GET /api/versions` | Versiones instaladas y su verificación |

El visor solo acepta conexiones de tu PC. Para abrirlo a tu red, define `HOST=0.0.0.0`. El puerto se cambia con `PORT`.

</details>

<details>
<summary><b>Estructura del proyecto</b></summary>

```text
api/engine/      Generador de mapas
api/templates/   Layouts de cada versión del juego
api/snapshots/   Mapas reales para comprobarlos
api/services/    Mapas, verificación y actualizaciones
public/          Web
plugin/SeedDump/ Plugin de LabAPI que exporta los layouts
servidor-beta/   Asistente para un servidor beta separado
scripts/         Arranque y publicación
tests/           Pruebas (npm test)
```

Para publicar una versión nueva, ejecuta `publicar.bat` y sube los cambios.

</details>

## Créditos

Creado por **iLxnOz** ([SystemOz](https://github.com/SystemOz)).

El generador y el plugin parten del trabajo de [kldhsh123](https://github.com/kldhsh123). Los detalles y las licencias están en [NOTICE.md](NOTICE.md).

SCP: Secret Laboratory pertenece a Northwood Studios. Este proyecto no es oficial.
