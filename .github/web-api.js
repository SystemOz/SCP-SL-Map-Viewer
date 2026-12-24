// Sustituye a la API local: genera los mapas dentro del navegador.
import { generateFromTemplate } from './motor/engine/generator.js';
import { compileTemplate } from './motor/engine/templates.js';
import { makeViewerPayload } from './motor/services/map-payload.js';
import { compareVersions } from './motor/utils/versions.js';
import { parseSeed } from './motor/utils/seed.js';
import { INFO } from './motor/info.js';

const modo = document.documentElement.dataset.modo;
const app = { version: INFO.app, repo: INFO.repo, latest: null, available: false, error: null };
const templates = new Map();
const nativeFetch = window.fetch.bind(window);

function template(version) {
  if (!templates.has(version)) {
    const url = new URL(`./motor/templates/${INFO.files[version]}`, import.meta.url);
    const loading = nativeFetch(url).then(res => {
      if (!res.ok) throw new Error('No se pudieron descargar los datos de esta versión. Revisa tu conexión.');
      return res.json();
    }).then(compileTemplate);
    loading.catch(() => templates.delete(version));
    templates.set(version, loading);
  }
  return templates.get(version);
}

async function checkApp() {
  if (modo !== 'exe') return;
  try {
    const res = await nativeFetch(`https://api.github.com/repos/${INFO.repo}/releases/latest`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    app.latest = String((await res.json()).tag_name || '').replace(/^v/i, '');
    app.available = compareVersions(app.latest, INFO.app) > 0;
    app.error = null;
  } catch (error) { app.error = error.message; }
}
const checked = checkApp();

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const overview = () => json({ default: INFO.default, versions: INFO.versions, updates: { modo, app } });

async function api(url, method) {
  const map = url.pathname.match(/^\/api\/maps\/([^/]+)$/);
  if (map) {
    const { seed, error } = parseSeed(map[1]);
    if (error) return json({ error }, 400);
    const version = url.searchParams.get('version') || INFO.default;
    if (!Object.hasOwn(INFO.files, version)) return json({ error: `No está disponible la versión ${version}.` }, 404);
    try {
      return json(makeViewerPayload(generateFromTemplate(await template(version), seed, { holiday: url.searchParams.get('holiday') || 'None' })));
    } catch (failure) { return json({ error: failure.message }, 422); }
  }
  if (url.pathname === '/api/versions') return overview();
  if (url.pathname === '/api/updates/check' && method === 'POST') { await checked; await checkApp(); return overview(); }
  return json({ error: 'Esta función solo está en la versión descargable.' }, 404);
}

window.fetch = (input, options = {}) => (typeof input === 'string' && input.startsWith('/api/')
  ? api(new URL(input, location.origin), options.method || 'GET')
  : nativeFetch(input, options));
