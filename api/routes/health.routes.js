import { Router } from 'express';
import { PKG } from '../config.js';
import { defaultVersion, listVersions } from '../services/template-store.js';

const router = Router();
router.get('/', (_req, res) => {
  const current = listVersions().find(v => v.version === defaultVersion());
  res.json({
    ok: Boolean(current),
    app: PKG.version,
    template: current && { gameVersion: current.version, buildType: current.buildType, roomTemplateCount: current.roomTemplates }
  });
});
export default router;
