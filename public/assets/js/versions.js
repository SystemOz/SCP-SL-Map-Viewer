// Versiones del juego instaladas, evento de temporada y actualizaciones automáticas.
const STORE_KEY = 'scpsl.version.v1';
const HOLIDAY_LABEL = { None: 'NORMAL', Christmas: 'NAVIDAD', Halloween: 'HALLOWEEN', AprilFools: 'APRIL FOOLS' };
const SOURCE_LABEL = { incluida: 'INCLUIDA', servidor: 'DE TU SERVIDOR', github: 'DE GITHUB', importada: 'IMPORTADA' };
const FALLBACK = { default: '14.2.9', versions: [{ version: '14.2.9', beta: false, source: 'incluida', verification: { status: 'sin-verificar', seeds: 0 } }], updates: null };

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// "15.0.0-public-beta-2-78f82a89" -> "15.0.0 beta 2"
export const shortVersion = version => String(version ?? '').replace(/^(\d+(?:\.\d+)*)-public-beta-(\d+).*$/, '$1 beta $2');

export function createVersions({ toast, onChange }) {
  const $ = id => document.getElementById(id);
  const selects = [$('homeVersion'), $('viewerVersion')];
  const panel = $('versionsPanel'), backdrop = $('versionsBackdrop'), toggle = $('versionsToggle');
  let data = FALLBACK;
  let online = false;
  let lastEvent = null;
  let firstLoad = true;
  let version = null;
  let holiday = 'None';
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
    if (typeof saved.version === 'string') version = saved.version;
    if (HOLIDAY_LABEL[saved.holiday]) holiday = saved.holiday;
  } catch { /* sin almacenamiento */ }

  const has = v => data.versions.some(item => item.version === v);
  const info = v => data.versions.find(item => item.version === v);
  const save = () => { try { localStorage.setItem(STORE_KEY, JSON.stringify({ version, holiday })); } catch { /* sin almacenamiento */ } };

  async function api(path, options = {}) {
    const res = await fetch(`/api${path}`, { cache: 'no-store', ...options, headers: { 'X-SCPSL-Viewer': '1', ...(options.headers || {}) } });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
    return body;
  }

  function badge(v) {
    const c = v.verification || {};
    if (c.status === 'verificada') return `<span class="ver-badge ok">✓ VERIFICADA CON ${c.seedsOk} SEED${c.seedsOk === 1 ? '' : 'S'}</span>`;
    if (c.status === 'no-coincide') return `<span class="ver-badge bad">✕ NO COINCIDE CON EL JUEGO</span>`;
    return '<span class="ver-badge warn">SIN VERIFICAR</span>';
  }

  function versionCard(v) {
    const c = v.verification || {};
    let note = '';
    if (c.status === 'no-coincide') note = `Coinciden ${c.roomsOk} de ${c.rooms} salas con los volcados reales. Esta versión del juego genera los mapas de otra forma: no te fíes de sus resultados.`;
    else if (v.engineChanged) note = 'Todavía no se ha comparado con un mapa real del juego.';
    else if (c.status !== 'verificada') note = 'Todavía no se ha comparado con un mapa real del juego.';
    return `<article class="ver-card ${v.version === version ? 'active' : ''}">
      <div class="ver-card-head"><strong title="${esc(v.version)}">${esc(shortVersion(v.version))}</strong>${v.beta ? '<span class="ver-badge beta">BETA</span>' : ''}${badge(v)}</div>
      <small>${SOURCE_LABEL[v.source] || esc(v.source)}${v.installedAt ? ` · ${new Date(v.installedAt).toLocaleDateString()}` : ''}${v.layouts ? ` · LAYOUTS ${Object.values(v.layouts).join(' / ')}` : ''}</small>
      ${note ? `<p>${note}</p>` : ''}
      <div class="ver-actions">${v.version === version ? '' : `<button type="button" class="small-button light" data-use="${esc(v.version)}">USAR</button>`}${v.removable ? `<button type="button" class="small-button" data-remove="${esc(v.version)}">QUITAR</button>` : ''}</div>
    </article>`;
  }

  function guideNew() {
    return `<details class="ver-help"><summary>¿Salió una versión nueva del juego?</summary><p>No tienes que hacer nada: cuando esté lista, llegará con una actualización del visor.</p></details>`;
  }

  function appSection() {
    const app = data.updates?.app;
    if (!app) return '<p class="ver-muted">INICIA EL SERVIDOR LOCAL PARA VER LAS ACTUALIZACIONES.</p>';
    if (data.updates.modo === 'web') return `<div class="ver-app"><strong>MAP VIEWER ${esc(app.version)} · WEB</strong><p>Siempre usas la última versión. También puedes <a href="https://github.com/SystemOz/SCP-SL-Map-Viewer/releases/latest" target="_blank" rel="noopener">descargarlo</a>. <a href="licencias/NOTICE.txt" target="_blank">Licencias</a>.</p></div>`;
    if (data.updates.modo === 'exe') return `<div class="ver-app"><strong>MAP VIEWER ${esc(app.version)} · EXE</strong><p>${app.available ? `Hay una versión nueva: <b>${esc(app.latest)}</b>. <a href="https://github.com/SystemOz/SCP-SL-Map-Viewer/releases/latest" target="_blank" rel="noopener">Descargarla</a>.` : app.error ? 'No se pudo buscar actualizaciones.' : 'Tienes la última versión.'} <a href="licencias/NOTICE.txt" target="_blank">Licencias</a>.</p></div>`;
    let text;
    if (app.available) text = `Hay una versión nueva: <b>${esc(app.latest)}</b>.`;
    else if (app.error) text = `No se pudo comprobar: ${esc(app.error)}`;
    else if (!app.repo) text = 'Las actualizaciones automáticas están desactivadas.';
    else text = `Tienes la última versión. Se actualiza solo desde <a href="https://github.com/${esc(app.repo)}" target="_blank" rel="noopener">GitHub</a>.`;
    return `<div class="ver-app"><strong>MAP VIEWER ${esc(app.version)}</strong><p>${text}</p>${app.available ? '<button type="button" class="small-button light" data-apply>INSTALAR Y REINICIAR</button>' : ''}</div>`;
  }

  function render() {
    const options = data.versions.map(v => `<option value="${esc(v.version)}">${esc(shortVersion(v.version))}${v.beta && !/beta/.test(v.version) ? ' · BETA' : ''}</option>`).join('');
    for (const select of selects) {
      if (select.dataset.options !== options) { select.innerHTML = options; select.dataset.options = options; }
      select.value = version;
    }
    $('viewerHoliday').value = holiday;
    toggle.classList.toggle('has-news', Boolean(data.updates?.app?.available));
    if (panel.classList.contains('is-open')) renderPanel();
  }

  function renderPanel() {
    const u = data.updates;
    $('versionsList').innerHTML = data.versions.map(versionCard).join('') + guideNew()
      + (u?.engineNotice ? '<p class="ver-muted">EL GENERADOR DE ORIGEN TIENE CAMBIOS QUE ESTE PROGRAMA AÚN NO INCLUYE.</p>' : '');
    $('versionsApp').innerHTML = appSection();
    $('versionsStatus').textContent = !online ? 'SERVIDOR LOCAL NO DISPONIBLE'
      : u?.checking ? 'BUSCANDO…'
        : u?.offline ? 'SIN CONEXIÓN CON GITHUB'
          : u?.lastCheck ? `COMPROBADO A LAS ${new Date(u.lastCheck).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : '';
  }

  function accept(next) {
    const before = JSON.stringify(info(version) ?? null);
    data = next;
    online = true;
    const wanted = version;
    if (!has(version)) version = data.default;
    const event = data.updates?.lastEvent;
    if (event && event.id !== lastEvent) {
      lastEvent = event.id;
      if (!firstLoad) toast(event.text);
    }
    render();
    if (!firstLoad && (wanted !== version || before !== JSON.stringify(info(version) ?? null))) onChange({ auto: true });
    firstLoad = false;
  }

  async function refresh() {
    try { accept(await api('/versions')); } catch {
      online = false;
      if (!has(version)) version = data.default;
      render();
    }
  }

  function select(next) {
    if (!has(next) || next === version) { render(); return; }
    version = next;
    save(); render();
    onChange({});
  }

  function open() {
    backdrop.hidden = false; panel.inert = false;
    panel.setAttribute('aria-hidden', 'false'); panel.classList.add('is-open');
    toggle.setAttribute('aria-expanded', 'true');
    renderPanel(); $('versionsClose').focus();
  }
  function close() {
    panel.classList.remove('is-open'); panel.inert = true;
    panel.setAttribute('aria-hidden', 'true'); backdrop.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
  }

  async function waitForRestart(target) {
    for (let i = 0; i < 60; i += 1) {
      await new Promise(resolve => setTimeout(resolve, 1000));
      try { if ((await api('/versions')).updates.app.version === target) { location.reload(); return; } } catch { /* reiniciando */ }
    }
    toast('El servidor no volvió a arrancar. Ábrelo con start.bat.');
  }

  selects.forEach(s => s.addEventListener('change', () => select(s.value)));
  $('viewerHoliday').addEventListener('change', e => { holiday = e.target.value; save(); onChange({}); });
  toggle.addEventListener('click', () => (panel.classList.contains('is-open') ? close() : open()));
  $('versionsClose').addEventListener('click', close);
  backdrop.addEventListener('click', close);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && panel.classList.contains('is-open')) close(); });
  $('versionsCheck').addEventListener('click', async e => {
    e.target.disabled = true; $('versionsStatus').textContent = 'BUSCANDO…';
    try { accept(await api('/updates/check', { method: 'POST' })); toast('Comprobación terminada.'); } catch (error) { toast(error.message); }
    e.target.disabled = false;
  });
  panel.addEventListener('click', async e => {
    const button = e.target.closest('button');
    if (!button) return;
    if (button.dataset.use) { select(button.dataset.use); renderPanel(); }
    if (button.dataset.remove) {
      if (button.dataset.sure !== '1') { button.dataset.sure = '1'; button.textContent = '¿SEGURO?'; return; }
      try { accept(await api(`/versions/${encodeURIComponent(button.dataset.remove)}`, { method: 'DELETE' })); } catch (error) { toast(error.message); }
    }
    if ('apply' in button.dataset) {
      button.disabled = true; button.textContent = 'INSTALANDO…';
      try {
        const result = await api('/updates/apply', { method: 'POST' });
        if (result.restarting) waitForRestart(result.version);
        else { button.textContent = 'REINICIA EL SERVIDOR'; toast(`Versión ${result.version} instalada. Reinicia el servidor.`); }
      } catch (error) { toast(error.message); button.disabled = false; button.textContent = 'REINTENTAR'; }
    }
  });
  setInterval(refresh, 15000);

  return {
    ready: refresh(),
    current: () => ({ version, holiday }),
    info: () => info(version),
    has,
    open,
    setFromLink(nextVersion, nextHoliday) {
      if (nextHoliday && HOLIDAY_LABEL[nextHoliday]) holiday = nextHoliday;
      if (nextVersion && has(nextVersion)) version = nextVersion;
      render();
      return !nextVersion || version === nextVersion;
    },
    holidayLabel: value => HOLIDAY_LABEL[value] || value,
    async importDoc(doc) {
      const result = await api('/import', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(doc) });
      await refresh();
      if (result.kind === 'template') select(result.version);
      return result;
    }
  };
}
