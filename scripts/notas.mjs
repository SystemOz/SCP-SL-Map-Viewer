// Imprime las notas de una versión del CHANGELOG para la release de GitHub.
import fs from 'node:fs';

const version = process.argv[2];
const web = 'https://github.com/SystemOz/SCP-SL-Map-Viewer';
const log = fs.readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8').replace(/\r/g, '');
const section = log.split(/^## /m).slice(1).find(part => part.split('\n', 1)[0].trim() === version);
// Mayúsculas, salvo el código entre `comillas`.
const upper = text => text.split(/(`[^`]*`)/).map(part => (part.startsWith('`') ? part : part.toUpperCase())).join('');

console.log(`<img src="${web}/raw/main/docs/portada/portada.png" width="100%" alt="SCP-SL MAP VIEWER">

## ✨ NOVEDADES

${section ? upper(section.slice(section.indexOf('\n')).trim()) : `VERSIÓN ${version}`}

## 📦 INSTALAR

1. DESCARGA **[SCP-SL-Map-Viewer.zip](${web}/releases/download/v${version}/SCP-SL-Map-Viewer.zip)** Y DESCOMPRÍMELO.
2. ABRE \`start.bat\`.

🔄 SI YA LO TIENES, SE ACTUALIZA SOLO AL ABRIRLO.`);
