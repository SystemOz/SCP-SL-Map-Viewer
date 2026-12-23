import express from 'express';
import path from 'node:path';
import { DEMO_SEEDS } from '../public/assets/js/demo-seeds.js';
import { DATA_DIR, PKG, ROOT, loadConfig } from './config.js';
import healthRoutes from './routes/health.routes.js';
import mapRoutes from './routes/maps.routes.js';
import versionsRoutes from './routes/versions.routes.js';
import { addBundledSnapshots, listVersions, loadAll } from './services/template-store.js';
import { RESTART_CODE, checkAll, startUpdater, state, updateOnBoot } from './services/updater.js';

const publicDir = path.join(ROOT, 'public');
const config = loadConfig();
const PORT = Number(process.env.PORT || 3000);
// Solo accesible desde este PC. Para abrirlo a tu red: HOST=0.0.0.0
const HOST = process.env.HOST || '127.0.0.1';

loadAll();
// Volcados reales de un servidor 14.2.9: comprueban que el motor sigue siendo exacto.
addBundledSnapshots('14.2.9', DEMO_SEEDS);
startUpdater(config);
if (await updateOnBoot(config)) process.exit(RESTART_CODE);

const app = express();
app.disable('x-powered-by');
app.use('/api/health', healthRoutes);
app.use('/api/maps', mapRoutes);
app.use('/api', versionsRoutes(config));
app.use('/api', (_req, res) => res.status(404).json({ error: 'Ruta de API desconocida.' }));
app.use((error, req, res, next) => {
  if (!req.path.startsWith('/api')) return next(error);
  return res.status(error.status || 500).json({ error: error.type === 'entity.too.large' ? 'El archivo es demasiado grande.' : 'JSON inválido.' });
});
app.use(express.static(publicDir, { extensions: ['html'], setHeaders: res => res.set('Cache-Control', 'no-cache') }));

// Conserva la URL utilizada por versiones antiguas del proyecto.
app.get('*', (_req, res) => res.sendFile(path.join(publicDir, 'index.html')));

function listen(port, attempts) {
  const server = app.listen(port, HOST, () => {
    const url = `http://localhost:${port}`;
    console.log('==============================================');
    console.log(` SCP-SL · MAP VIEWER ${PKG.version} + LOCAL API`);
    console.log(' By: iLxnOz');
    console.log(` WEB: ${url}`);
    for (const v of listVersions()) {
      const check = v.verification;
      console.log(` MAPAS: SCP:SL ${v.version}${v.beta ? ' (beta)' : ''} · ${v.source} · ${check.status}${check.seeds ? ` ${check.seedsOk}/${check.seeds}` : ''}`);
    }
    console.log(` DATOS: ${DATA_DIR}`);
    console.log(` VIGILANDO: ${state.watchFolders.join(' | ')}`);
    console.log(' Pulsa Ctrl+C para detener el servidor.');
    console.log('==============================================');
    process.send?.({ type: 'ready', url });
    checkAll(config);
  });
  server.on('error', error => {
    if (error.code === 'EADDRINUSE' && attempts > 0) {
      console.warn(`El puerto ${port} está ocupado; se prueba el ${port + 1}.`);
      listen(port + 1, attempts - 1);
      return;
    }
    console.error(`No se pudo iniciar el servidor: ${error.message}`);
    process.exit(1);
  });
}
listen(PORT, process.env.PORT ? 0 : 5);
