// node .github/compilar.mjs web <carpeta>          web para GitHub Pages
// node .github/compilar.mjs exe <archivo.exe> [node.exe]  programa para Windows
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (...parts) => path.join(ROOT, ...parts);
const [target, output, localNode] = process.argv.slice(2);
if (!['web', 'exe'].includes(target) || !output) throw new Error('Uso: compilar.mjs web|exe <salida>');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'visor-'));
const pkg = JSON.parse(fs.readFileSync(at('package.json'), 'utf8'));

async function buildWeb(dir, modo) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.cpSync(at('public'), dir, { recursive: true });
  const motor = path.join(dir, 'motor');
  for (const file of ['engine/generator.js', 'engine/random.js', 'engine/errors.js', 'engine/base64.js', 'engine/templates.js', 'services/map-payload.js', 'utils/versions.js', 'utils/seed.js']) {
    fs.cpSync(at('api', file), path.join(motor, file));
  }
  // Solo se incluyen versiones comprobadas con mapas reales.
  process.env.SCPSL_DATA_DIR = path.join(tmp, 'datos');
  const store = await import('../api/services/template-store.js');
  const { DEMO_SEEDS } = await import('../public/assets/js/demo-seeds.js');
  store.loadAll();
  store.addBundledSnapshots('14.2.9', DEMO_SEEDS);
  const versions = store.listVersions();
  if (!versions.length || versions.some(v => v.verification.status !== 'verificada')) throw new Error('Hay versiones del juego sin verificar.');
  const files = {};
  for (const name of fs.readdirSync(at('api', 'templates'))) {
    const doc = JSON.parse(fs.readFileSync(at('api', 'templates', name), 'utf8'));
    files[doc.game.version] = name;
    fs.cpSync(at('api', 'templates', name), path.join(motor, 'templates', name));
  }
  const info = { app: pkg.version, repo: pkg.repository.replace(/^github:/, ''), default: store.defaultVersion(), versions, files };
  fs.writeFileSync(path.join(motor, 'info.js'), `export const INFO = ${JSON.stringify(info)};\n`);
  fs.cpSync(at('.github', 'web-api.js'), path.join(dir, 'web-api.js'));
  const index = path.join(dir, 'index.html');
  const html = fs.readFileSync(index, 'utf8');
  const next = html.replace('<html lang="es">', `<html lang="es" data-modo="${modo}">`)
    .replace('<script type="module" src="assets/js/app.js">', '<script type="module" src="web-api.js"></script>\n$&');
  if (!next.includes('data-modo') || !next.includes('web-api.js')) throw new Error('index.html cambió: revisa compilar.mjs.');
  fs.writeFileSync(index, next);
  const legal = path.join(dir, 'licencias');
  fs.cpSync(at('LICENSE'), path.join(legal, 'LICENSE.txt'));
  fs.cpSync(at('NOTICE.md'), path.join(legal, 'NOTICE.txt'));
  fs.cpSync(at('api', 'engine', 'LICENSE'), path.join(legal, 'APACHE-2.0.txt'));
  fs.cpSync(at('api', 'engine', 'CAMBIOS.md'), path.join(legal, 'CAMBIOS.txt'));
}

const download = async url => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${url}`);
  return Buffer.from(await res.arrayBuffer());
};

async function nodeForWindows() {
  if (localNode) return fs.readFileSync(localNode);
  const base = `https://nodejs.org/dist/${process.version}`;
  const sums = (await download(`${base}/SHASUMS256.txt`)).toString();
  const exe = await download(`${base}/win-x64/node.exe`);
  const expected = sums.split('\n').find(line => line.endsWith('win-x64/node.exe'))?.split(/\s+/)[0];
  if (crypto.createHash('sha256').update(exe).digest('hex') !== expected) throw new Error('node.exe no coincide con su suma oficial.');
  return exe;
}

if (target === 'web') {
  await buildWeb(path.resolve(output), 'web');
} else {
  const { NtExecutable, NtExecutableResource, Data, Resource } = await import('resedit');
  const web = path.join(tmp, 'web');
  await buildWeb(web, 'exe');
  const nodeLicense = path.join(path.dirname(process.execPath), '..', 'LICENSE');
  fs.writeFileSync(path.join(web, 'licencias', 'NODE.txt'), fs.existsSync(nodeLicense) ? fs.readFileSync(nodeLicense) : await download(`https://raw.githubusercontent.com/nodejs/node/${process.version}/LICENSE`));
  const files = fs.readdirSync(web, { recursive: true, withFileTypes: true }).filter(e => e.isFile())
    .map(e => path.relative(web, path.join(e.parentPath, e.name)).split(path.sep).join('/'));
  fs.writeFileSync(path.join(tmp, 'indice.json'), JSON.stringify({ version: pkg.version, files }));
  const blob = path.join(tmp, 'visor.blob');
  fs.writeFileSync(path.join(tmp, 'sea.json'), JSON.stringify({
    main: at('.github', 'exe.cjs'), output: blob, disableExperimentalSEAWarning: true, useCodeCache: false, useSnapshot: false,
    assets: { 'indice.json': path.join(tmp, 'indice.json'), ...Object.fromEntries(files.map(name => [name, path.join(web, name)])) }
  }));
  execFileSync(process.execPath, ['--experimental-sea-config', path.join(tmp, 'sea.json')], { stdio: 'inherit' });

  // Icono y datos del programa. La firma de node.exe deja de ser válida al cambiarlo, así que se quita.
  const node = await nodeForWindows();
  // Marca que le indica a Node que lleva un programa dentro.
  const fuse = Buffer.from('NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2:0');
  const mark = node.indexOf(fuse);
  if (mark < 0 || node.indexOf(fuse, mark + 1) >= 0) throw new Error('Este node.exe no admite programas incluidos.');
  node[mark + fuse.length - 1] = 49; // "1"
  const exe = NtExecutable.from(node, { ignoreCert: true });
  const res = NtExecutableResource.from(exe);
  const icon = Data.IconFile.from(fs.readFileSync(at('.github', 'icono.ico')));
  const group = Resource.IconGroupEntry.fromEntries(res.entries)[0];
  Resource.IconGroupEntry.replaceIconsForResource(res.entries, group?.id ?? 1, group?.lang ?? 1033, icon.icons.map(item => item.data));
  const info = Resource.VersionInfo.fromEntries(res.entries)[0];
  const [major, minor, patch] = pkg.version.split('.').map(Number);
  info.setFileVersion(major, minor, patch, 0);
  info.setProductVersion(major, minor, patch, 0);
  for (const lang of info.getAllLanguagesForStringValues()) {
    info.setStringValues(lang, {
      ProductName: 'SCP-SL Map Viewer', FileDescription: 'SCP-SL Map Viewer', CompanyName: 'iLxnOz', LegalCopyright: '© 2026 iLxnOz. Licencia MIT.',
      InternalName: 'SCP-SL-Map-Viewer', OriginalFilename: 'SCP-SL-Map-Viewer.exe', FileVersion: pkg.version, ProductVersion: pkg.version
    });
  }
  info.outputToResourceEntries(res.entries);
  const data = fs.readFileSync(blob);
  res.entries.push({ type: 10, id: 'NODE_SEA_BLOB', lang: 1033, codepage: 0, bin: data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) });
  res.outputResource(exe);
  fs.mkdirSync(path.dirname(path.resolve(output)), { recursive: true });
  fs.writeFileSync(output, Buffer.from(exe.generate()));
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`Listo: ${output}`);
