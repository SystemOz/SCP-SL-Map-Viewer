import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR, PKG, ROOT, defaultWatchFolders } from '../config.js';
import { UPSTREAM } from '../engine/upstream.js';
import { compareVersions } from '../utils/versions.js';
import { addSnapshot, getEntry, installTemplate } from './template-store.js';

const RAW = process.env.SCPSL_RAW_BASE || 'https://raw.githubusercontent.com';
const API = process.env.SCPSL_GITHUB_API || 'https://api.github.com';
export const RESTART_CODE = 75;
// Solo se reemplaza el programa. data/ (plantillas, volcados, config) nunca se toca.
const MANAGED = ['api', 'public', 'scripts', 'package.json', 'package-lock.json', 'LICENSE', 'NOTICE.md'];
// Restos de la 2.2.0 y la 2.2.1 que el visor no usa.
const RETIRED = ['README.md', 'plugin', 'servidor-beta', 'tests', 'docs', '.github', 'publicar.bat', 'CHANGELOG.md', 'scripts/publicar.mjs', 'scripts/notas.mjs'];
// Quien edita el proyecto trabaja en un clon de Git: ahí nunca se sobrescribe nada.
const IS_CLONE = fs.existsSync(path.join(ROOT, '.git'));

export const state = {
  lastCheck: null,
  checking: false,
  offline: false,
  engineNotice: false,
  watchFolders: [],
  lastEvent: null,
  app: { version: PKG.version, repo: '', latest: null, available: false, notes: '', error: null }
};

function event(text) {
  state.lastEvent = { id: Date.now(), text };
  console.log(`[auto] ${text}`);
}

async function request(url, type = 'text') {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(20000),
    headers: { 'User-Agent': 'scp-sl-map-viewer', Accept: 'application/vnd.github+json, */*' }
  });
  if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status} en ${new URL(url).host}`), { status: res.status });
  return type === 'buffer' ? Buffer.from(await res.arrayBuffer()) : res.text();
}

/* ---------- 1. Plantillas publicadas en GitHub (solo datos) ---------- */
async function checkTemplates() {
  const base = `${RAW}/${UPSTREAM.repo}/${UPSTREAM.branch}`;
  const manifest = JSON.parse(await request(`${base}/data/manifest.json`));
  let engineChanged = false;
  for (const [file, expected] of Object.entries(UPSTREAM.files)) {
    const text = (await request(`${base}/${file}`)).replace(/\r/g, '');
    if (crypto.createHash('sha256').update(text).digest('hex') !== expected) engineChanged = true;
  }
  state.engineNotice = engineChanged;
  for (const [version, fileName] of Object.entries(manifest.versions ?? {})) {
    if (!/^[\w .()-]+\.json$/.test(fileName)) continue;
    // Lo que salió de tu propio servidor o venía incluido tiene prioridad.
    const current = getEntry(version);
    if (current && current.source !== 'github') continue;
    try {
      const doc = JSON.parse(await request(`${base}/data/${encodeURIComponent(fileName)}`));
      if (String(doc.game?.version) !== version) continue;
      const result = installTemplate(doc, 'github', { engineChanged });
      if (result.status !== 'sin-cambios') event(`Plantillas ${version} ${result.status}s desde GitHub.`);
    } catch (error) {
      console.warn(`[auto] La plantilla ${version} de GitHub no se pudo usar: ${error.message}`);
    }
  }
}

/* ---------- 2. Volcados de tu propio servidor ---------- */
const seen = new Map();
export function scanFolders() {
  for (const folder of state.watchFolders) {
    let names = [];
    try { names = fs.readdirSync(folder).filter(n => /^mapgen-(raw|snapshot)-.*\.json$/i.test(n)); } catch { continue; }
    names.sort((a, b) => Number(/^mapgen-snapshot/i.test(a)) - Number(/^mapgen-snapshot/i.test(b)));
    for (const name of names) {
      const file = path.join(folder, name);
      try {
        const stat = fs.statSync(file);
        const stamp = `${stat.mtimeMs}:${stat.size}`;
        if (seen.get(file) === stamp) continue;
        const doc = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
        seen.set(file, stamp);
        if (/^mapgen-raw/i.test(name)) {
          const result = installTemplate(doc, 'servidor');
          if (result.status !== 'sin-cambios') event(`Versión ${result.version} ${result.status} desde tu servidor.`);
        } else {
          addSnapshot(doc);
        }
      } catch (error) {
        // Un JSON a medio escribir se vuelve a intentar en el siguiente ciclo.
        if (!(error instanceof SyntaxError)) console.warn(`[auto] ${name}: ${error.message}`);
      }
    }
  }
}

/* ---------- 3. Actualización del propio visor ---------- */
function resolveRepo(config) {
  const raw = config.repositorioApp || (typeof PKG.repository === 'string' ? PKG.repository : PKG.repository?.url) || '';
  const match = String(raw).match(/(?:github(?:\.com)?[/:])?([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/);
  return match ? `${match[1]}/${match[2]}` : '';
}

let release = null;
async function checkApp() {
  const app = state.app;
  app.error = null;
  if (!app.repo) return;
  try {
    release = JSON.parse(await request(`${API}/repos/${app.repo}/releases/latest`));
    app.latest = String(release.tag_name || '').replace(/^v/i, '');
    app.available = Boolean(app.latest) && compareVersions(app.latest, PKG.version) > 0;
    app.notes = String(release.body || '').slice(0, 1500);
  } catch (error) {
    app.available = false;
    app.error = error.status === 404 ? `El repositorio ${app.repo} no tiene releases públicas.`
      : [403, 429].includes(error.status) ? 'GitHub pide esperar un rato antes de volver a consultar.' : error.message;
  }
}

export async function applyAppUpdate() {
  if (IS_CLONE) throw new Error('Esta carpeta es tu copia de trabajo de GitHub. Actualízala con «Pull» en GitHub Desktop.');
  if (!state.app.available || !release?.tarball_url) throw new Error('No hay ninguna actualización pendiente.');
  const work = path.join(DATA_DIR, '.actualizacion');
  const backup = path.join(DATA_DIR, '.copia-anterior');
  fs.rmSync(work, { recursive: true, force: true });
  fs.mkdirSync(path.join(work, 'nuevo'), { recursive: true });
  fs.writeFileSync(path.join(work, 'release.tar.gz'), await request(release.tarball_url, 'buffer'));
  // Windows 10+, macOS y Linux incluyen tar. Rutas relativas: evita problemas con "C:".
  const tar = spawnSync('tar', ['-xzf', 'release.tar.gz', '-C', 'nuevo', '--strip-components=1'], { cwd: work, encoding: 'utf8' });
  if (tar.status !== 0) throw new Error(`No se pudo descomprimir la release: ${tar.stderr || tar.error?.message}`);

  const fresh = path.join(work, 'nuevo');
  let pkg;
  try { pkg = JSON.parse(fs.readFileSync(path.join(fresh, 'package.json'), 'utf8')); } catch { throw new Error('La release no contiene package.json.'); }
  if (pkg.name !== PKG.name || !fs.existsSync(path.join(fresh, 'api/server.js')) || !fs.existsSync(path.join(fresh, 'public/index.html'))) {
    throw new Error('La release no corresponde a este proyecto.');
  }
  // Evita un bucle de reinicios si la etiqueta de la release y package.json no coinciden.
  if (compareVersions(pkg.version, PKG.version) <= 0) {
    throw new Error(`La release ${state.app.latest} contiene la versión ${pkg.version} en package.json; no es más nueva que la instalada.`);
  }

  const lock = dir => { try { return fs.readFileSync(path.join(dir, 'package-lock.json'), 'utf8'); } catch { return ''; } };
  const depsChanged = lock(fresh) !== lock(ROOT);
  const items = MANAGED.filter(item => fs.existsSync(path.join(fresh, item)));
  fs.rmSync(backup, { recursive: true, force: true });
  fs.mkdirSync(backup, { recursive: true });
  for (const item of items) {
    if (fs.existsSync(path.join(ROOT, item))) fs.cpSync(path.join(ROOT, item), path.join(backup, item), { recursive: true });
  }
  try {
    for (const item of items) {
      fs.rmSync(path.join(ROOT, item), { recursive: true, force: true });
      fs.cpSync(path.join(fresh, item), path.join(ROOT, item), { recursive: true });
    }
    if (depsChanged) {
      const npm = spawnSync('npm install --omit=dev --no-audit --no-fund', { cwd: ROOT, shell: true, encoding: 'utf8' });
      if (npm.status !== 0) throw new Error(`npm install falló: ${(npm.stderr || '').slice(-300)}`);
    }
  } catch (error) {
    for (const item of items) {
      fs.rmSync(path.join(ROOT, item), { recursive: true, force: true });
      if (fs.existsSync(path.join(backup, item))) fs.cpSync(path.join(backup, item), path.join(ROOT, item), { recursive: true });
    }
    throw new Error(`Se restauró la versión anterior. ${error.message}`);
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
  event(`Visor actualizado a ${pkg.version}.`);
  return pkg.version;
}

/* ---------- Coordinación ---------- */
let running = null;
export function checkAll(config) {
  running ??= (async () => {
    state.checking = true;
    try {
      scanFolders();
      if (config.actualizarPlantillas) {
        try { await checkTemplates(); state.offline = false; } catch (error) {
          state.offline = true;
          console.warn(`[auto] No se pudo consultar GitHub: ${error.message}`);
        }
      }
      await checkApp();
      state.lastCheck = new Date().toISOString();
    } finally {
      state.checking = false;
      running = null;
    }
  })();
  return running;
}

export function startUpdater(config) {
  if (!IS_CLONE) for (const item of RETIRED) fs.rmSync(path.join(ROOT, item), { recursive: true, force: true });
  const extra = Array.isArray(config.carpetasVigiladas) ? config.carpetasVigiladas.filter(f => typeof f === 'string' && f) : [];
  state.watchFolders = process.env.SCPSL_WATCH_DIR ? [path.resolve(process.env.SCPSL_WATCH_DIR)] : [...defaultWatchFolders(), ...extra];
  state.app.repo = resolveRepo(config);
  scanFolders();
  setInterval(scanFolders, 10_000).unref();
  const hours = Math.max(1, Number(config.horasEntreComprobaciones) || 6);
  setInterval(() => checkAll(config), hours * 3_600_000).unref();
}

// Al arrancar: si hay release nueva, se instala antes de abrir la web.
export async function updateOnBoot(config) {
  if (!state.app.repo || !config.instalarAppAutomaticamente || IS_CLONE || !process.send) return false;
  await checkApp();
  if (!state.app.available) return false;
  try { await applyAppUpdate(); return true; } catch (error) {
    state.app.error = error.message;
    console.warn(`[auto] ${error.message}`);
    return false;
  }
}
