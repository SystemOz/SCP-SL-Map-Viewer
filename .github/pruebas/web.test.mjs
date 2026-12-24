import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

test('La versión web genera los mismos mapas que la API local', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'web-'));
  const dir = path.join(tmp, 'sitio');
  execFileSync(process.execPath, [path.join(root, '.github/compilar.mjs'), 'web', dir]);
  // El navegador no tiene estas funciones de Node.
  for (const name of fs.readdirSync(path.join(dir, 'motor'), { recursive: true }).filter(file => file.endsWith('.js'))) {
    assert.doesNotMatch(fs.readFileSync(path.join(dir, 'motor', name), 'utf8'), /\bBuffer\b|\bprocess\.|from 'node:/, name);
  }
  process.env.SCPSL_DATA_DIR = path.join(tmp, 'datos');
  const store = await import('../../api/services/template-store.js');
  const { getMapBySeed } = await import('../../api/services/map.service.js');
  store.loadAll();
  globalThis.document = { documentElement: { dataset: { modo: 'web' } } };
  globalThis.location = { origin: 'http://localhost' };
  globalThis.window = { fetch: async url => new Response(fs.readFileSync(fileURLToPath(url))) };
  fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
  await import(pathToFileURL(path.join(dir, 'web-api.js')));
  const { versions } = await (await window.fetch('/api/versions')).json();
  assert.equal(versions.length, store.listVersions().length);
  for (const { version } of versions) for (const holiday of ['None', 'Christmas', 'Halloween']) for (const seed of [1, 231439928, 1939200943, 2147483647]) {
    const web = await (await window.fetch(`/api/maps/${seed}?version=${version}&holiday=${holiday}`)).json();
    const local = JSON.parse(JSON.stringify(getMapBySeed(seed, { version, holiday })));
    delete web.generatedAt; delete local.generatedAt;
    assert.deepEqual(web, local);
  }
  assert.equal((await window.fetch('/api/maps/abc')).status, 400);
  fs.rmSync(tmp, { recursive: true, force: true });
});
