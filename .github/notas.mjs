// Texto de cada release de GitHub.
const version = process.argv[2];
const web = 'https://github.com/SystemOz/SCP-SL-Map-Viewer';
const files = `${web}/releases/download/v${version}`;

console.log(`<img src="${web}/raw/main/docs/portada/portada.png" width="100%" alt="SCP-SL MAP VIEWER">

## 📦 INSTALAR

- 🌐 **WEB:** [ABRE EL VISOR](https://systemoz.github.io/SCP-SL-Map-Viewer/) SIN DESCARGAR NADA.
- 🪟 **WINDOWS:** DESCARGA [SCP-SL-Map-Viewer.exe](${files}/SCP-SL-Map-Viewer.exe) Y ÁBRELO.
- 📦 **ZIP:** DESCARGA [SCP-SL-Map-Viewer.zip](${files}/SCP-SL-Map-Viewer.zip), DESCOMPRÍMELO Y ABRE \`start.bat\`. SE ACTUALIZA SOLO.`);
