import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseSeed } from '../../api/utils/seed.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

test('El HTML referencia CSS y JavaScript externos', () => {
  const html = read('public/index.html');
  assert.doesNotMatch(html, /<style\b|<script(?![^>]*src=)/i);
  for (const file of ['base.css', 'map.css', 'viewer.css']) {
    assert.ok(fs.existsSync(path.join(root, 'public/assets/css', file)));
  }
  assert.ok(fs.existsSync(path.join(root, 'public/assets/js/app.js')));
  assert.match(html, /type="module"/);
});

test('La demo, el mapa y el icono mantienen rutas correctas', () => {
  const js = read('public/assets/js/app.js');
  assert.match(js, /DEMO_SEEDS/);
  assert.match(js, /\/assets\/textures\//);
  assert.ok(fs.existsSync(path.join(root, 'public/assets/images/Icono.png')));
  assert.ok(fs.existsSync(path.join(root, 'public/assets/textures/Heavy/HCZ_Crossing.png')));
});

test('La validación de seeds conserva los límites de la API', () => {
  assert.equal(parseSeed('805924316').seed, 805924316);
  assert.ok(parseSeed('abc').error);
  assert.ok(parseSeed('2147483648').error);
});

test('Los .bat conservan los finales de línea de Windows al pasar por GitHub', { skip: !fs.existsSync(path.join(root, '.gitattributes')) }, () => {
  assert.match(read('.gitattributes'), /^\*\.bat text eol=crlf$/m);
});
