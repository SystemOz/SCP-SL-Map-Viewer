// Prepara una versión nueva: incluye las versiones del juego exportadas por tu servidor,
// sube el número de versión, escribe el CHANGELOG y ejecuta las pruebas.
// Después solo queda hacer Commit y Push en GitHub Desktop.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { DATA_DIR, ROOT } from '../api/config.js';

const at = (...parts) => path.join(ROOT, ...parts);
const pkgFile = at('package.json'), lockFile = at('package-lock.json'), logFile = at('CHANGELOG.md');
const files = dir => (fs.existsSync(dir) ? fs.readdirSync(dir).filter(name => name.endsWith('.json')) : []);
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const lines = rl[Symbol.asyncIterator]();
const ask = async question => { process.stdout.write(question); return ((await lines.next()).value ?? '').trim(); };
const yes = async question => /^s/i.test(await ask(`${question} (s/n): `));

const undo = [];
const write = (file, content) => {
  const before = fs.existsSync(file) ? fs.readFileSync(file) : null;
  undo.push(() => (before ? fs.writeFileSync(file, before) : fs.rmSync(file, { force: true })));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
};

const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
console.log(`\nVersión actual del visor: ${pkg.version}\n`);

const notes = [];
const included = files(at('api', 'templates'));
const added = files(path.join(DATA_DIR, 'templates')).filter(name => !included.includes(name));
for (const name of added) {
  const game = name.replace(/\.json$/, '');
  if (!files(path.join(DATA_DIR, 'snapshots')).some(file => file.startsWith(`${game}__`))) {
    console.log(`SCP:SL ${game}: falta un mapa real para comprobarla. Inicia el servidor con SeedDump, deja abierto el visor y repite.`);
    continue;
  }
  if (!await yes(`Tu servidor exportó SCP:SL ${game}. ¿Incluirla para todos?`)) continue;
  write(at('api', 'templates', name), fs.readFileSync(path.join(DATA_DIR, 'templates', name)));
  included.push(name);
  notes.push(`Añadida la versión ${game} del juego.`);
}
const proofs = files(at('api', 'snapshots'));
for (const name of files(path.join(DATA_DIR, 'snapshots'))) {
  if (!proofs.includes(name) && included.includes(`${name.split('__')[0]}.json`)) {
    write(at('api', 'snapshots', name), fs.readFileSync(path.join(DATA_DIR, 'snapshots', name)));
  }
}

console.log('Escribe qué cambió, una línea por cambio. Deja una línea vacía para terminar.');
for (;;) {
  const line = await ask('- ');
  if (!line) break;
  notes.push(line);
}

let ok = notes.length > 0;
if (!ok) console.log('\nNo escribiste ningún cambio.');
if (ok) {
  const [major, minor, patch] = pkg.version.split('.').map(Number);
  const small = `${major}.${minor}.${patch + 1}`, big = `${major}.${minor + 1}.0`;
  const next = await ask(`\n¿Qué fue?  1 = arreglo (${small})   2 = novedad (${big}): `) === '2' ? big : small;
  const setVersion = (file, count) => {
    let left = count;
    write(file, fs.readFileSync(file, 'utf8').replace(/"version": "[^"]+"/g, match => (left-- > 0 ? `"version": "${next}"` : match)));
  };
  setVersion(pkgFile, 1);
  setVersion(lockFile, 2);
  const log = fs.readFileSync(logFile, 'utf8').replace(/\r/g, '');
  write(logFile, log.replace(/^# Cambios\n/, () => `# Cambios\n\n## ${next}\n\n${notes.map(note => `- ${note}`).join('\n')}\n`));

  console.log('\nEjecutando las pruebas...');
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const tests = spawnSync(process.execPath, ['--test', ...fs.readdirSync(at('tests')).map(name => path.join('tests', name))], { cwd: ROOT, encoding: 'utf8', env });
  ok = tests.status === 0;
  if (ok) {
    console.log(`\nLista la versión ${next}. En GitHub Desktop:\n  1. Summary: Versión ${next}\n  2. Commit to main\n  3. Push origin\nEn unos 2 minutos GitHub publica la release y los usuarios la reciben al abrir el visor.`);
  } else {
    console.log(`${tests.stdout.slice(-3000)}\nLas pruebas fallaron.`);
  }
}
if (!ok) {
  undo.reverse().forEach(restore => restore());
  console.log('No se cambió nada.');
}
rl.close();
process.exitCode = ok ? 0 : 1;
