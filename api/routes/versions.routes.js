import express, { Router } from 'express';
import { addSnapshot, defaultVersion, installTemplate, isSnapshot, isTemplate, listVersions, removeTemplate } from '../services/template-store.js';
import { RESTART_CODE, applyAppUpdate, checkAll, state } from '../services/updater.js';

export default function versionsRoutes(config) {
  const router = Router();
  const overview = () => ({ default: defaultVersion(), versions: listVersions(), updates: { ...state, auto: config.actualizarPlantillas } });

  // Las acciones que modifican algo exigen esta cabecera: otra web abierta en el navegador no puede enviarla.
  const sameApp = (req, res, next) =>
    req.get('X-SCPSL-Viewer') === '1' ? next() : res.status(403).json({ error: 'Petición no permitida.' });

  router.get('/versions', (_req, res) => res.set('Cache-Control', 'no-store').json(overview()));

  router.delete('/versions/:version', sameApp, (req, res) => {
    if (!removeTemplate(req.params.version)) return res.status(404).json({ error: 'Esa versión no se puede quitar.' });
    return res.json(overview());
  });

  router.post('/import', sameApp, express.json({ limit: '40mb' }), (req, res) => {
    try {
      if (isTemplate(req.body)) return res.json({ kind: 'template', ...installTemplate(req.body, 'importada') });
      if (isSnapshot(req.body)) return res.json({ kind: 'snapshot', ...addSnapshot(req.body) });
      return res.status(400).json({ error: 'El archivo no es una plantilla ni un volcado de SeedDump 2.' });
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }
  });

  router.post('/updates/check', sameApp, async (_req, res) => {
    await checkAll(config);
    res.json(overview());
  });

  router.post('/updates/apply', sameApp, async (_req, res) => {
    try {
      const version = await applyAppUpdate();
      const restarting = Boolean(process.send);
      res.json({ version, restarting });
      if (restarting) setTimeout(() => process.exit(RESTART_CODE), 400);
    } catch (error) {
      res.status(409).json({ error: error.message });
    }
  });
  return router;
}
