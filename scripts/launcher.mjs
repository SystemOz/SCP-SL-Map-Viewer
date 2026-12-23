// Instala dependencias si faltan, inicia el servidor, abre el navegador
// y vuelve a arrancar solo cuando se instala una actualización.
import { fork, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RESTART_CODE = 75;
let opened = Boolean(process.env.NO_OPEN);
let restarts = 0;

if (Number(process.versions.node.split('.')[0]) < 20) {
  console.error(`Necesitas Node.js 20 o posterior (tienes ${process.version}). Descárgalo de https://nodejs.org`);
  process.exit(1);
}
if (!fs.existsSync(path.join(root, 'node_modules', 'express'))) {
  console.log('Primera ejecución: instalando dependencias...');
  const result = spawnSync('npm install --omit=dev --no-audit --no-fund', { cwd: root, shell: true, stdio: 'inherit' });
  if (result.status !== 0) {
    console.error('No se pudieron instalar las dependencias. Revisa tu conexión a Internet.');
    process.exit(1);
  }
}

function openBrowser(url) {
  if (opened) return;
  opened = true;
  const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]]
    : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  spawn(cmd, args, { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
}

function start() {
  const child = fork(path.join(root, 'api', 'server.js'), { cwd: root });
  child.on('message', message => { if (message?.type === 'ready') openBrowser(message.url); });
  child.on('exit', code => {
    if (code === RESTART_CODE && restarts < 3) {
      restarts += 1;
      console.log('Reiniciando con la versión nueva...');
      start();
    } else process.exit(code ?? 0);
  });
}
start();
