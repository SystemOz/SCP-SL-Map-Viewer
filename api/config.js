import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Todo lo que pertenece al usuario vive en data/: las actualizaciones nunca tocan esta carpeta.
export const DATA_DIR = path.resolve(process.env.SCPSL_DATA_DIR || path.join(ROOT, 'data'));
export const PKG = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

const DEFAULTS = {
  // Busca plantillas nuevas del mapa en GitHub (solo descarga datos, nunca código).
  actualizarPlantillas: true,
  // Repositorio "usuario/repo" con las releases de este proyecto. Vacío = usa "repository" de package.json.
  repositorioApp: '',
  // true: instala al arrancar las releases nuevas de ese repositorio.
  instalarAppAutomaticamente: true,
  horasEntreComprobaciones: 6,
  // Carpetas extra donde buscar exportaciones del plugin SeedDump.
  carpetasVigiladas: []
};

export function loadConfig() {
  const file = path.join(DATA_DIR, 'config.json');
  fs.mkdirSync(DATA_DIR, { recursive: true });
  let saved = {};
  if (fs.existsSync(file)) {
    try { saved = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch (error) {
      console.warn(`[config] data/config.json no es un JSON válido (${error.message}). Se usan los valores por defecto.`);
      return { ...DEFAULTS };
    }
  } else {
    fs.writeFileSync(file, `${JSON.stringify(DEFAULTS, null, 2)}\n`);
  }
  return { ...DEFAULTS, ...saved };
}

// El plugin SeedDump escribe siempre aquí, tanto en 14.x como en 15.0.
export function defaultWatchFolders() {
  const base = process.platform === 'win32'
    ? (process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'))
    : path.join(os.homedir(), '.config');
  return [path.join(base, 'SCP Secret Laboratory', 'SeedDump')];
}
