<div align="center">

<img src="docs/portada/portada.png" width="100%" alt="SCP-SL MAP VIEWER. ESCRIBE UNA SEED DE SCP: SECRET LABORATORY Y MIRA EL MAPA COMPLETO SIN ABRIR EL JUEGO.">

<br><br>

[![VERSIÓN](https://img.shields.io/github/v/release/SystemOz/SCP-SL-Map-Viewer?style=for-the-badge&label=VERSI%C3%93N&labelColor=0a1118&color=1d6a94&logo=github)](https://github.com/SystemOz/SCP-SL-Map-Viewer/releases/latest)
[![PRUEBAS](https://img.shields.io/github/actions/workflow/status/SystemOz/SCP-SL-Map-Viewer/release.yml?branch=main&style=for-the-badge&label=PRUEBAS&labelColor=0a1118&logo=githubactions&logoColor=white)](https://github.com/SystemOz/SCP-SL-Map-Viewer/actions)
[![DESCARGAS](https://img.shields.io/github/downloads/SystemOz/SCP-SL-Map-Viewer/total?style=for-the-badge&label=DESCARGAS&labelColor=0a1118&color=1d6a94)](https://github.com/SystemOz/SCP-SL-Map-Viewer/releases)
[![LICENCIA](https://img.shields.io/badge/LICENCIA-MIT-1d6a94?style=for-the-badge&labelColor=0a1118)](LICENSE)

<a href="https://systemoz.github.io/SCP-SL-Map-Viewer/"><img src="docs/portada/boton-web.png" width="400" alt="USAR EN LA WEB"></a>
<a href="https://github.com/SystemOz/SCP-SL-Map-Viewer/releases/latest/download/SCP-SL-Map-Viewer.exe"><img src="docs/portada/boton-exe.png" width="400" alt="DESCARGAR EL .EXE PARA WINDOWS"></a>

</div>

<br>

<img src="docs/portada/instalar.png" width="100%" alt="INSTALAR">

<img src="docs/portada/pasos.png" width="100%" alt="EN LA WEB: SIN DESCARGAR NADA. EN WINDOWS: UN SOLO ARCHIVO .EXE. CÓDIGO COMPLETO: ZIP CON START.BAT, SE ACTUALIZA SOLO.">

| OPCIÓN | CÓMO SE USA |
| :--- | :--- |
| 🌐 **WEB** | ABRE **[EL VISOR](https://systemoz.github.io/SCP-SL-Map-Viewer/)** EN CUALQUIER PC O MÓVIL |
| 🪟 **.EXE** | DESCARGA **[SCP-SL-Map-Viewer.exe](https://github.com/SystemOz/SCP-SL-Map-Viewer/releases/latest/download/SCP-SL-Map-Viewer.exe)** Y ÁBRELO |
| 📦 **ZIP** | DESCARGA **[SCP-SL-Map-Viewer.zip](https://github.com/SystemOz/SCP-SL-Map-Viewer/releases/latest/download/SCP-SL-Map-Viewer.zip)**, DESCOMPRÍMELO Y ABRE `start.bat` |

🛡️ **AVISO DE WINDOWS:** EL .EXE AÚN NO TIENE FIRMA DE PAGO, ASÍ QUE WINDOWS PUEDE AVISAR LA PRIMERA VEZ. SE COMPILA EN GITHUB A PARTIR DE ESTE CÓDIGO Y PUEDES COMPROBAR SU ORIGEN CON `gh attestation verify SCP-SL-Map-Viewer.exe --repo SystemOz/SCP-SL-Map-Viewer`. SI PREFIERES NO USARLO, TIENES LA WEB.

🐧 **LINUX Y MACOS:** USA LA WEB, O EL ZIP CON [NODE.JS 20 O POSTERIOR](https://nodejs.org) Y `sh start.sh`.

<br>

<img src="docs/portada/funciones.png" width="100%" alt="FUNCIONES">

<img src="docs/portada/tarjetas.png" width="100%" alt="MAPA FIEL, VARIAS VERSIONES DEL JUEGO, BUSCADOR DE SALAS, TODA LA INSTALACIÓN, ENLACES E IMÁGENES PNG, Y ACTUALIZACIÓN AUTOMÁTICA.">

<br>

<img src="docs/portada/capturas.png" width="100%" alt="CAPTURAS">

![LAS TRES ZONAS DE LA SEED 231439928](docs/tres-zonas.png)

| 🔎 DETALLE DE CADA SALA | 🗺️ TODA LA INSTALACIÓN |
| :---: | :---: |
| ![LIGHT CONTAINMENT](docs/light.png) | ![LAS TRES ZONAS CONECTADAS](docs/instalacion.png) |
| 🏠 **INICIO** | 🔄 **VERSIONES DEL JUEGO** |
| ![PÁGINA DE INICIO](docs/inicio.png) | ![PANEL DE VERSIONES](docs/versiones.png) |

<br>

<img src="docs/portada/versiones.png" width="100%" alt="VERSIONES DEL JUEGO">

| VERSIÓN | CANAL | ESTADO |
| :--- | :--- | :--- |
| **14.2.9** | ESTABLE | ✅ VERIFICADA |
| **15.0.0 BETA 2** | BETA PÚBLICA | ✅ VERIFICADA |

**VERIFICADA:** EL MAPA GENERADO ES IDÉNTICO AL QUE CONSTRUYÓ UN SERVIDOR REAL CON LA MISMA SEED.

🐞 ¿VES ALGO DISTINTO EN EL JUEGO? [REPÓRTALO AQUÍ](https://github.com/SystemOz/SCP-SL-Map-Viewer/issues/new/choose) CON LA SEED Y UNA CAPTURA.

<br>

<img src="docs/portada/avanzado.png" width="100%" alt="AVANZADO">

<details>
<summary>⚙️ <b>AJUSTES</b></summary>

<br>

SON PARA LA VERSIÓN ZIP. ESTÁN EN `data/config.json`, QUE SE CREA AL ABRIR EL VISOR. LAS ACTUALIZACIONES NO TOCAN LA CARPETA `data/`.

| AJUSTE | PARA QUÉ SIRVE |
| :--- | :--- |
| `instalarAppAutomaticamente` | CON `false`, AVISA DE LAS VERSIONES NUEVAS Y DECIDES TÚ |
| `actualizarPlantillas` | BUSCAR VERSIONES DEL JUEGO EN GITHUB |
| `horasEntreComprobaciones` | CADA CUÁNTO SE BUSCAN ACTUALIZACIONES |

EL VISOR SOLO ACEPTA CONEXIONES DE TU PC. PARA ABRIRLO A TU RED, DEFINE `HOST=0.0.0.0`. EL PUERTO SE CAMBIA CON `PORT`.

</details>

<details>
<summary>🔌 <b>API LOCAL</b></summary>

<br>

DISPONIBLE EN LA VERSIÓN ZIP.

| RUTA | RESPUESTA |
| :--- | :--- |
| `GET /api/maps/805924316` | MAPA CON LA VERSIÓN PREDETERMINADA |
| `GET /api/maps/805924316?version=14.2.9&holiday=Christmas` | VERSIÓN Y EVENTO CONCRETOS |
| `GET /api/versions` | VERSIONES INSTALADAS Y SU VERIFICACIÓN |

</details>

<br>

<img src="docs/portada/derechos.png" width="100%" alt="CRÉDITOS Y DERECHOS">

**COPYRIGHT © 2026 ILXNOZ ([SYSTEMOZ](https://github.com/SystemOz)).** CÓDIGO PROPIO BAJO LICENCIA [MIT](LICENSE).

| COMPONENTE | TITULAR | LICENCIA |
| :--- | :--- | :--- |
| **SCP-SL MAP VIEWER** | © 2026 ILXNOZ | [MIT](LICENSE) |
| **[SCPSL-MAP-SEED](https://github.com/kldhsh123/scpsl-map-seed)** · GENERADOR DE MAPAS | © 2026 KLDHSH123 | [APACHE-2.0](api/engine/LICENSE) |

EL GENERADOR FUE MODIFICADO PARA ESTE PROYECTO. LA LICENCIA MIT NO CUBRE EL CONTENIDO DEL JUEGO. EL DETALLE ESTÁ EN [NOTICE.md](NOTICE.md).

SCP: SECRET LABORATORY ES PROPIEDAD DE NORTHWOOD STUDIOS. PROYECTO DE LA COMUNIDAD, NO OFICIAL Y SIN AFILIACIÓN CON NORTHWOOD STUDIOS.
