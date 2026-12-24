import { generateFromTemplate } from '../engine/generator.js';
import { makeViewerPayload } from './map-payload.js';
import { defaultVersion, getEntry, onChange } from './template-store.js';

// Cache FIFO en memoria para evitar regenerar seeds repetidas.
const mapCache = new Map();
const MAX_CACHE_ENTRIES = 100;
onChange(() => mapCache.clear());

export function getMapBySeed(seed, { version = defaultVersion(), holiday = 'None' } = {}) {
  const entry = getEntry(version);
  if (!entry) {
    const error = new Error(`No hay plantillas instaladas para la versión ${version}.`);
    error.status = 404;
    throw error;
  }
  const key = `${version}|${holiday}|${seed}`;
  let payload = mapCache.get(key);
  if (!payload) {
    payload = makeViewerPayload(generateFromTemplate(entry.template, seed, { holiday }));
    mapCache.set(key, payload);
    if (mapCache.size > MAX_CACHE_ENTRIES) mapCache.delete(mapCache.keys().next().value);
  }
  return payload;
}
