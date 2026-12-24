import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.SCPSL_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'scpsl-test-'));
const store = await import('../../api/services/template-store.js');
const { getMapBySeed } = await import('../../api/services/map.service.js');
const { compareVersions, isPrerelease } = await import('../../api/utils/versions.js');
const { DEMO_SEEDS } = await import('../../public/assets/js/demo-seeds.js');
const bundled = () => JSON.parse(fs.readFileSync(new URL('../../api/templates/14.2.9.json', import.meta.url), 'utf8'));

store.loadAll();
store.addBundledSnapshots('14.2.9', DEMO_SEEDS);

test('El generador reproduce exactamente los volcados de un servidor real', () => {
  const versions = store.listVersions();
  assert.ok(versions.some(v => v.version === '14.2.9') && versions.some(v => v.version.startsWith('15.0.0-public-beta-2')));
  for (const v of versions) {
    assert.equal(v.verification.status, 'verificada', v.version);
    assert.ok(v.verification.rooms > 0);
    assert.equal(v.verification.roomsOk, v.verification.rooms, v.version);
  }
});

// Imita el cambio de la 15.0: una sala nueva desplaza los números del enum RoomName.
function shiftedTemplate() {
  const doc = bundled();
  doc.game = { version: '15.0.0-public-beta-1', buildType: 'Release', activeHoliday: 'None' };
  const shift = room => { if (room?.value >= 5) room.value += 1; };
  doc.roomTemplates.forEach(r => shift(r.name));
  for (const g of doc.generators) for (const a of g.atlases ?? []) for (const c of a.cells) {
    c.specificRooms.forEach(shift);
    c.candidateKey = `${c.roomShape.value ?? c.roomShape}:${c.specificRooms.map(r => r.value ?? r).join(',')}`;
  }
  doc.generators.find(g => g.targetZone.name === 'Surface').kind = 'unknown';
  return doc;
}

test('Una versión 15.0 se instala, genera los mapas y no pasa a ser la predeterminada por ser beta', () => {
  assert.equal(store.installTemplate(shiftedTemplate(), 'servidor').status, 'instalada');
  assert.equal(store.installTemplate(shiftedTemplate(), 'servidor').status, 'sin-cambios');
  assert.equal(store.defaultVersion(), '14.2.9');
  const cells = v => getMapBySeed(777, { version: v }).rooms.filter(r => r.zone === 'Entrance').map(r => [r.type, r.x, r.z, r.rotY]);
  assert.deepEqual(cells('15.0.0-public-beta-1'), cells('14.2.9'));
});

test('Avisa cuando los mapas generados no coinciden con el juego', () => {
  const rooms = structuredClone(DEMO_SEEDS[0].rooms);
  rooms[0].x += 15;
  store.addSnapshot({ game: { version: '15.0.0-public-beta-1' }, seed: DEMO_SEEDS[0].seed, rooms });
  assert.equal(store.listVersions().find(v => v.version === '15.0.0-public-beta-1').verification.status, 'no-coincide');
});

test('Rechaza plantillas dañadas', () => {
  const doc = shiftedTemplate();
  doc.game.version = '15.0.1';
  doc.roomTemplates = doc.roomTemplates.slice(0, 5);
  assert.throws(() => store.installTemplate(doc, 'importada'));
  assert.equal(store.hasVersion('15.0.1'), false);
});

test('Ordena versiones y reconoce betas', () => {
  assert.ok(compareVersions('15.0.0', '15.0.0-public-beta-2') > 0);
  assert.ok(compareVersions('15.0.0-public-beta-10', '15.0.0-public-beta-2') > 0);
  assert.ok(compareVersions('14.10.0', '14.2.9') > 0);
  assert.ok(isPrerelease('15.0.0', 'PublicBeta'));
  assert.equal(isPrerelease('14.2.9', 'Release'), false);
});
