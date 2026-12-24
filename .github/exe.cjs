// Programa principal del .exe: sirve la web incluida solo en este PC y abre el navegador.
const http = require('node:http');
const { spawn } = require('node:child_process');
const { getAsset } = require('node:sea');

const { version, files } = JSON.parse(getAsset('indice.json', 'utf8'));
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', png: 'image/png', txt: 'text/plain; charset=utf-8' };

const server = http.createServer((req, res) => {
  const name = req.url.split('?')[0].replace(/^\/+/, '') || 'index.html';
  if (!files.includes(name)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[name.split('.').pop()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  res.end(Buffer.from(getAsset(name)));
});

function listen(port) {
  server.once('error', error => {
    if (error.code === 'EADDRINUSE' && port < 3020) return listen(port + 1);
    console.error(`No se pudo iniciar: ${error.message}`);
    setTimeout(() => process.exit(1), 15000);
  });
  server.listen(port, '127.0.0.1');
}
server.on('listening', () => {
  const url = `http://localhost:${server.address().port}`;
  console.log(`\n  SCP-SL MAP VIEWER ${version}\n  By: iLxnOz\n\n  Abierto en ${url}\n  Cierra esta ventana para salir.\n`);
  if (!process.env.NO_OPEN) spawn('cmd', ['/c', 'start', '', url], { stdio: 'ignore', windowsHide: true }).on('error', () => {});
});
listen(Number(process.env.PORT) || 3000);
