import { Router } from 'express';
import { getMapBySeed } from '../services/map.service.js';
import { parseSeed } from '../utils/seed.js';

const HOLIDAYS = ['None', 'Christmas', 'Halloween', 'AprilFools'];
const router = Router();
router.get('/:seed', (req, res) => {
  const parsed = parseSeed(req.params.seed);
  if (parsed.error) return res.status(400).json({ error: parsed.error });
  const holiday = String(req.query.holiday || 'None');
  if (!HOLIDAYS.includes(holiday)) return res.status(400).json({ error: 'El evento debe ser None, Christmas, Halloween o AprilFools.' });
  const version = req.query.version ? String(req.query.version) : undefined;
  try {
    const payload = getMapBySeed(parsed.seed, { version, holiday });
    res.set('Cache-Control', 'no-store');
    return res.json(payload);
  } catch (error) {
    if (error.status === 404) return res.status(404).json({ error: error.message });
    console.error(`[SCP-SL API] Error generando la seed ${parsed.seed}:`, error);
    return res.status(422).json({
      error: `No se pudo generar la seed ${parsed.seed}. ${error.message || 'Error interno del generador.'}`
    });
  }
});
export default router;
