// Texto de cada release de GitHub.
const version = process.argv[2];
const web = 'https://github.com/SystemOz/SCP-SL-Map-Viewer';

console.log(`<img src="${web}/raw/main/docs/portada/portada.png" width="100%" alt="SCP-SL MAP VIEWER">

## 📦 INSTALAR

1. DESCARGA **[SCP-SL-Map-Viewer.zip](${web}/releases/download/v${version}/SCP-SL-Map-Viewer.zip)** Y DESCOMPRÍMELO.
2. ABRE \`start.bat\`.

🔄 SI YA LO TIENES, SE ACTUALIZA SOLO AL ABRIRLO.`);
