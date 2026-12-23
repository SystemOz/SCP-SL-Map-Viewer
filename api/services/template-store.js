import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR, ROOT } from '../config.js';
import { generateFromTemplate } from '../engine/generator.js';
import { compileTemplate, validateTemplate } from '../engine/templates.js';
import { compareVersions, isPrerelease, safeToken } from '../utils/versions.js';

const BUNDLED_DIR = path.join(ROOT, 'api', 'templates');
const BUNDLED_SNAPSHOTS = path.join(ROOT, 'api', 'snapshots');
const TEMPLATE_DIR = path.join(DATA_DIR, 'templates');
const SNAPSHOT_DIR = path.join(DATA_DIR, 'snapshots');
const FACILITY_ZONES = ['LightContainment', 'HeavyContainment', 'Entrance'];
const PROBE_SEEDS = [1, 805924316, 1111817889, 2147483647];

const entries = new Map(); // versión -> { version, template, source, hash, ... }
const snapshots = new Map(); // versión -> Map(clave -> snapshot)
const listeners = new Set();

const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
export const nameOf = value => (value && typeof value === 'object' ? value.name : value);

export const isTemplate = doc => Boolean(doc && doc.game?.version && Array.isArray(doc.generators) && Array.isArray(doc.roomTemplates));
export const isSnapshot = doc => Boolean(doc && doc.game?.version && doc.seed && Array.isArray(doc.rooms));

// Ignora la fecha y la seed del volcado: solo cuenta el contenido que afecta al mapa.
function contentHash(doc) {
  const { exportedAtUtc, seedUsedForExport, meta, ...rest } = doc;
  return crypto.createHash('sha256').update(JSON.stringify(rest)).digest('hex');
}

function writeAtomic(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
}

function buildEntry(doc, info) {
  const version = String(doc.game.version);
  const hash = contentHash(doc); // antes de compilar, que añade campos internos
  validateTemplate(doc, version);
  const template = compileTemplate(doc);
  const zones = new Set(template.generators.map(g => nameOf(g.targetZone)));
  const missing = FACILITY_ZONES.filter(zone => !zones.has(zone));
  if (missing.length) throw new Error(`La plantilla ${version} no incluye ${missing.join(', ')}.`);
  // Una plantilla que no puede generar mapas no se instala.
  for (const seed of PROBE_SEEDS) generateFromTemplate(template, seed);
  return { version, hash, template, ...info };
}

function changed() { for (const fn of listeners) fn(); }
export function onChange(fn) { listeners.add(fn); }

export function loadAll() {
  entries.clear();
  snapshots.clear();
  const read = (dir, source) => {
    if (!fs.existsSync(dir)) return;
    for (const name of fs.readdirSync(dir).filter(n => n.endsWith('.json'))) {
      const file = path.join(dir, name);
      try {
        const doc = readJson(file);
        const meta = doc.meta ?? {};
        const entry = buildEntry(doc, {
          source: meta.source ?? source,
          installedAt: meta.installedAt ?? null,
          engineChanged: Boolean(meta.engineChanged),
          file: source === 'incluida' ? null : file
        });
        entries.set(entry.version, entry);
      } catch (error) {
        console.warn(`[plantillas] Se ignora ${name}: ${error.message}`);
      }
    }
  };
  read(BUNDLED_DIR, 'incluida');
  read(TEMPLATE_DIR, 'importada');
  for (const dir of [BUNDLED_SNAPSHOTS, SNAPSHOT_DIR]) {
    if (!fs.existsSync(dir)) continue;
    for (const name of fs.readdirSync(dir).filter(n => n.endsWith('.json'))) {
      try { remember(readJson(path.join(dir, name))); } catch { /* archivo dañado */ }
    }
  }
}

function remember(snapshot) {
  if (!snapshots.has(snapshot.version)) snapshots.set(snapshot.version, new Map());
  snapshots.get(snapshot.version).set(`${snapshot.seed}:${snapshot.holiday}`, snapshot);
  const entry = entries.get(snapshot.version);
  if (entry) entry.verification = null;
}

export function addBundledSnapshots(version, maps) {
  for (const map of maps) remember({ version, seed: map.seed, holiday: 'None', rooms: compactRooms(map.rooms) });
}

function compactRooms(rooms) {
  return rooms
    .filter(room => FACILITY_ZONES.includes(nameOf(room.zone)))
    .map(room => {
      const p = room.position ?? room;
      return [nameOf(room.name) ?? room.type, nameOf(room.zone), Number(p.x), Number(p.y), Number(p.z), Number(room.rotationY ?? room.rotY ?? 0)];
    });
}

const cellKey = ([name, zone, x, y, z, rot]) =>
  [name, zone, Math.round(x * 2), Math.round(y / 5), Math.round(z * 2), ((Math.round(rot) % 360) + 360) % 360].join('|');

// Compara lo que genera el visor con lo que construyó el servidor real para esas mismas seeds.
function verify(entry) {
  const known = [...(snapshots.get(entry.version)?.values() ?? [])];
  if (!known.length) return { status: 'sin-verificar', seeds: 0, seedsOk: 0, roomsOk: 0, rooms: 0 };
  let seedsOk = 0, roomsOk = 0, total = 0;
  for (const snap of known) {
    let matched = 0;
    try {
      const real = new Set(snap.rooms.map(cellKey));
      const generated = compactRooms(generateFromTemplate(entry.template, snap.seed, { holiday: snap.holiday }).rooms);
      matched = generated.filter(room => real.has(cellKey(room))).length;
      if (matched === snap.rooms.length && generated.length === snap.rooms.length) seedsOk += 1;
    } catch { /* cuenta como no coincidente */ }
    roomsOk += matched;
    total += snap.rooms.length;
  }
  return { status: seedsOk === known.length ? 'verificada' : 'no-coincide', seeds: known.length, seedsOk, roomsOk, rooms: total };
}

export function installTemplate(doc, source, extra = {}) {
  if (!isTemplate(doc)) throw new Error('El archivo no es una plantilla de mapa (mapgen-raw-*.json).');
  const version = String(doc.game.version);
  const { meta: _ignored, ...clean } = doc;
  const previous = entries.get(version);
  if (previous && previous.hash === contentHash(clean)) return { version, status: 'sin-cambios' };
  const meta = { source, installedAt: new Date().toISOString(), ...extra };
  const serialized = JSON.stringify({ ...clean, meta });
  const file = path.join(TEMPLATE_DIR, `${safeToken(version)}.json`);
  const entry = buildEntry(clean, { source, installedAt: meta.installedAt, engineChanged: Boolean(extra.engineChanged), file });
  writeAtomic(file, serialized);
  entries.set(version, entry);
  changed();
  return { version, status: previous ? 'actualizada' : 'instalada' };
}

export function addSnapshot(doc) {
  if (!isSnapshot(doc)) throw new Error('El archivo no es un volcado de seed con versión del juego.');
  const snapshot = {
    version: String(doc.game.version),
    seed: Number(doc.seed),
    holiday: ['Christmas', 'Halloween', 'AprilFools'].includes(doc.game.activeHoliday) ? doc.game.activeHoliday : 'None',
    rooms: compactRooms(doc.rooms)
  };
  if (!snapshot.rooms.length || !Number.isSafeInteger(snapshot.seed)) throw new Error('El volcado no contiene salas de la instalación.');
  const file = path.join(SNAPSHOT_DIR, `${safeToken(snapshot.version)}__${snapshot.seed}__${snapshot.holiday}.json`);
  writeAtomic(file, JSON.stringify(snapshot));
  remember(snapshot);
  return { version: snapshot.version, seed: snapshot.seed };
}

export function removeTemplate(version) {
  const entry = entries.get(version);
  if (!entry?.file) return false;
  fs.rmSync(entry.file, { force: true });
  loadBundledAgain(version);
  changed();
  return true;
}

function loadBundledAgain(version) {
  entries.delete(version);
  const bundled = path.join(BUNDLED_DIR, `${safeToken(version)}.json`);
  if (fs.existsSync(bundled)) {
    entries.set(version, buildEntry(readJson(bundled), { source: 'incluida', installedAt: null, engineChanged: false, file: null }));
  }
}

export const getEntry = version => entries.get(version);
export const hasVersion = version => entries.has(version);

// La última versión estable y fiable; las betas solo se usan si se eligen o si no hay otra.
export function defaultVersion() {
  const list = [...entries.values()].sort((a, b) => compareVersions(b.version, a.version));
  const stable = list.filter(e => !isPrerelease(e.version, e.template.game.buildType));
  const trusted = stable.find(e => {
    const { status } = (e.verification ??= verify(e));
    return status === 'verificada' || (status === 'sin-verificar' && !e.engineChanged);
  });
  return (trusted ?? stable[0] ?? list[0])?.version ?? null;
}

export function listVersions() {
  return [...entries.values()].sort((a, b) => compareVersions(b.version, a.version)).map(entry => {
    entry.verification ??= verify(entry);
    return {
      version: entry.version,
      buildType: entry.template.game.buildType ?? 'Release',
      beta: isPrerelease(entry.version, entry.template.game.buildType),
      source: entry.source,
      installedAt: entry.installedAt,
      engineChanged: entry.engineChanged,
      activeHoliday: entry.template.game.activeHoliday ?? 'None',
      layouts: Object.fromEntries(entry.template.generators.filter(g => g.atlases).map(g => [nameOf(g.targetZone), g.atlases.length])),
      roomTemplates: entry.template.roomTemplates.length,
      removable: Boolean(entry.file),
      verification: entry.verification
    };
  });
}
