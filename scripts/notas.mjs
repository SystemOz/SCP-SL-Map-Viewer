// Imprime las notas de una versión del CHANGELOG para la release de GitHub.
import fs from 'node:fs';

const version = process.argv[2];
const log = fs.readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8').replace(/\r/g, '');
const section = log.split(/^## /m).slice(1).find(part => part.split('\n', 1)[0].trim() === version);
console.log(`Descarga **SCP-SL-Map-Viewer.zip**, descomprímelo y abre \`start.bat\`. Si ya lo tienes, se actualiza solo al abrirlo.\n`);
if (section) console.log(section.slice(section.indexOf('\n')).trim());
