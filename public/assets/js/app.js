import { DEMO_SEEDS } from './demo-seeds.js';
import { createVersions, shortVersion } from './versions.js';
import { exportPng } from './export-image.js';
(() => {
  'use strict';
  const API_BASE = '/api';
  const ZONES = [
    {id:'LightContainment',label:'LIGHT CONTAINMENT',short:'LIGHT',color:'#52c6bd',css:'var(--light)'},
    {id:'HeavyContainment',label:'HEAVY CONTAINMENT',short:'HEAVY',color:'#e2a45f',css:'var(--heavy)'},
    {id:'Entrance',label:'ENTRANCE ZONE',short:'ENTRANCE',color:'#8f8be8',css:'var(--entrance)'}
  ];
  const VISIBLE_ZONES = ZONES.map(z=>z.id);
  const cache = new Map();
  const mapKey = (seed,{version,holiday}) => `${version}|${holiday}|${seed}`;
  for (const raw of DEMO_SEEDS) cache.set(mapKey(raw.seed,{version:'14.2.9',holiday:'None'}), normalizeMap({...raw,gameVersion:'14.2.9'},'LOCAL DEMO'));
  let currentMap = null;
  let currentZone = 'all';
  let selectedIndex = -1;
  let zoom = 1;
  let panX=0,panY=0;
  // Orientación del mapa del juego: Heavy y Entrance comparten plano, girado 180°.
  const zoneRotation = {LightContainment:0,HeavyContainment:180,Entrance:180};
  let requestId = 0;
  let dragDepth = 0;
  let isDraggingMap = false;
  let didDragMap = false;
  let dragStartX = 0, dragStartY = 0, dragStartLeft = 0, dragStartTop = 0;
  let viewMode = 'split';
  const $ = id => document.getElementById(id);

  function normalizeMap(raw, source='JSON IMPORT') {
    if (!raw || !Number.isFinite(Number(raw.seed)) || !Array.isArray(raw.rooms)) throw new Error('El archivo o la respuesta no contiene una seed y una lista rooms válida.');

    const rawRooms = raw.rooms;
    const rooms = rawRooms.map((r, index) => {
      const connectorInput = Array.isArray(r.connectors) ? r.connectors : r.connectorInstances;
      const connectors = Array.isArray(connectorInput) ? connectorInput.map((c, connectorIndex) => {
        const pos = c.worldPosition ?? c.position ?? c;
        return {
          index: Number(c.index ?? connectorIndex),
          x: Number(pos.x), y: Number(pos.y), z: Number(pos.z),
          direction: String(c.direction ?? ''),
          connectedRoomIds: Array.isArray(c.connectedRoomIds) ? c.connectedRoomIds.map(String) : []
        };
      }).filter(c => Number.isFinite(c.index) && [c.x,c.y,c.z].every(Number.isFinite)) : null;

      return {
        rawId: String(r.id ?? index),
        type:String(r.type ?? r.name?.name ?? r.name ?? r.roomName ?? 'Unnamed'),
        zone:String(r.zone?.name ?? r.zone ?? ''),
        shape:String(r.shape?.name ?? r.shape ?? 'Undefined'),
        prefab:String(r.prefabName ?? r.spawnableRoomName ?? '').replace(/\s*\(Clone\)$/,''),
        dup:Number.isInteger(r.duplicateId)?r.duplicateId:null,
        x:Number(r.x ?? r.position?.x), y:Number(r.y ?? r.position?.y), z:Number(r.z ?? r.position?.z),
        rotY:Number(r.rotY ?? r.rotationY ?? 0),
        connectors,
        connectedRoomIds:Array.isArray(r.connectedRoomIds) ? r.connectedRoomIds.map(String) : [],
        conn:Array.isArray(r.conn) ? r.conn : (Array.isArray(r.connections) ? r.connections : null)
      };
    }).filter(r => VISIBLE_ZONES.includes(r.zone) && [r.x,r.y,r.z,r.rotY].every(Number.isFinite));

    rooms.forEach((r,i)=>r._id=i);
    const filteredIdToIndex = new Map(rooms.map(room => [room.rawId, room._id]));
    const hasConnectorArrays = rawRooms.every(room => Array.isArray(room.connectors) || Array.isArray(room.connectorInstances));
    let rawEdges = Array.isArray(raw.connectorAdjacency) ? [...raw.connectorAdjacency] : null;

    // Los snapshots de SCPSL_Template_export guardan la relación en
    // connectorInstances[].connectedRoomIds en vez de una lista de edges global.
    // En ese formato reconstruimos los pares usando ambos extremos del conector.
    if (rawEdges === null && hasConnectorArrays) {
      rawEdges = [];
      const sourceRooms = new Map(rawRooms.map((room,index)=>[String(room.id ?? index),room]));
      const emitted = new Set();
      rawRooms.forEach((room,index)=>{
        const roomId=String(room.id ?? index);
        const sourceConnectors=room.connectors ?? room.connectorInstances ?? [];
        sourceConnectors.forEach((connector,connectorIndex)=>{
          const sourcePos=connector.worldPosition ?? connector.position ?? connector;
          for (const targetIdValue of (connector.connectedRoomIds ?? [])) {
            const targetId=String(targetIdValue);
            const targetRoom=sourceRooms.get(targetId);
            if (!targetRoom) continue;
            const targetConnectors=targetRoom.connectors ?? targetRoom.connectorInstances ?? [];
            const targetConnector=targetConnectors.find(candidate=>(candidate.connectedRoomIds ?? []).map(String).includes(roomId));
            if (!targetConnector) continue;
            const sourceIndex=Number(connector.index ?? connectorIndex);
            const targetIndex=Number(targetConnector.index ?? targetConnectors.indexOf(targetConnector));
            const pairKey=[`${roomId}:${sourceIndex}`,`${targetId}:${targetIndex}`].sort().join('|');
            if (emitted.has(pairKey)) continue;
            emitted.add(pairKey);
            const targetPos=targetConnector.worldPosition ?? targetConnector.position ?? targetConnector;
            const distance=Math.hypot(Number(sourcePos.x)-Number(targetPos.x),Number(sourcePos.y)-Number(targetPos.y),Number(sourcePos.z)-Number(targetPos.z));
            rawEdges.push({from:roomId,to:targetId,fromConnectorIndex:sourceIndex,toConnectorIndex:targetIndex,distance});
          }
        });
      });
    }

    const hasExactConnectorData = hasConnectorArrays && (Array.isArray(raw.connectorAdjacency) ||
      rawRooms.some(room=>(room.connectors ?? room.connectorInstances ?? []).some(connector=>Array.isArray(connector.connectedRoomIds))));
    const connectorAdjacency = (rawEdges ?? [])
      .map(edge => ({
        from: filteredIdToIndex.get(String(edge.from)), to: filteredIdToIndex.get(String(edge.to)),
        fromConnectorIndex: Number(edge.fromConnectorIndex), toConnectorIndex: Number(edge.toConnectorIndex),
        distance: Number(edge.distance)
      }))
      .filter(edge => Number.isInteger(edge.from) && Number.isInteger(edge.to) &&
        Number.isFinite(edge.fromConnectorIndex) && Number.isFinite(edge.toConnectorIndex));

    if (!rooms.length) throw new Error('La seed no contiene habitaciones de Light, Heavy o Entrance.');
    return {
      seed:Number(raw.seed), rooms, connectorAdjacency, diagnostics:raw.diagnostics ?? null,
      source, generatedAt:raw.generatedAt ?? null, gameVersion:raw.gameVersion ?? raw.game?.version ?? null,
      holiday:raw.holiday?.name ?? raw.holiday ?? raw.game?.activeHoliday ?? 'None', layouts:raw.layouts ?? null,
      connectionSource:hasExactConnectorData?'exact':(rooms.some(r=>Array.isArray(r.conn))?'api':'estimated')
    };
  }

  const countZone = (rooms,zone) => rooms.filter(r=>r.zone===zone).length;
  const fmt = n => Number(n).toLocaleString('en-US',{maximumFractionDigits:1});
  const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function originalRoomName(type) {
    const names={
      Lcz914:'914 CONT',Lcz173:'173 CONT',Lcz330:'TEST ROOM',LczComputerRoom:'PC-15',
      LczClassDSpawn:'CLASS-D',LczToilets:'WC',LczGreenhouse:'GREENHOUSE',LczGlassroom:'GLASS ROOM',
      LczAirlock:'AIRLOCK',LczCheckpointA:'ELEV A',LczCheckpointB:'ELEV B',LczCheckpointC:'ELEV C',LczGreenhouse2:'GREENHOUSE 2',Hcz953:'953 CONT',HczCheckpointC:'ELEV C',
      Hcz079:'079 CONT',Hcz049:'049/173 CONT',Hcz096:'096 CONT',Hcz106:'106 CONT',Hcz127:'SCP-127',Hcz939:'939 CONT',
      HczWarhead:'WARHEAD',HczMicroHID:'H.I.D',HczTesla:'TESLA',HczServers:'SERVERS',HczTestroom:'TESTROOM',
      HczWaysideIncinerator:'INCINERATOR',HczAcroamaticAbatement:'ABATEMENT',HczRampTunnel:'RAMP',
      HczCheckpointA:'ELEV A',HczCheckpointB:'ELEV B',HczCheckpointToEntranceZone:'CHECKPOINT',
      EzGateA:'GATE A',EzGateB:'GATE B',EzEvacShelter:'SHELTER',EzIntercom:'INTERCOM',EzOfficeLarge:'LARGE OFFICE',
      EzOfficeSmall:'SMALL OFFICE',EzOfficeStoried:'2-STORY OFFICE',EzCollapsedTunnel:'',EzRedroom:'RED ROOM'
    };
    return names[type]||type.replace(/^(Lcz|Hcz|Ez)/,'').replace(/([a-z])([A-Z])/g,'$1 $2').toUpperCase();
  }
  // El mapa del juego no rotula estas salas; se ven con «NOMBRES EXTRA».
  const UNLABELED = new Set(['EzRedroom','EzCollapsedTunnel','Hcz953','Hcz127','HczAcroamaticAbatement','HczWaysideIncinerator','HczRampTunnel','EzOfficeLarge','EzOfficeSmall','EzOfficeStoried']);
  // En Light, los pasillos llevan código: tipo de forma + número de copia del prefab (IT-07, HC-05...).
  const HALL_CODE = {Straight:'HS',Curve:'HC',TShape:'IT',XShape:'IX'};
  const hallCode = r => r.zone==='LightContainment'&&r.type==='Unnamed'&&r.dup!==null&&HALL_CODE[r.shape]?`${HALL_CODE[r.shape]}-${String(r.dup+1).padStart(2,'0')}`:'';
  const shapeDirs = shape => ({
    Straight:[[0,-1],[0,1]],
    Curve:[[0,-1],[1,0]],
    TShape:[[0,-1],[-1,0],[1,0]],
    XShape:[[0,-1],[1,0],[0,1],[-1,0]],
    Endroom:[[0,-1]],
    Undefined:[]
  }[shape] || []);
  const rotateDir = (dir,degrees) => {
    const a=(Number(degrees)||0)*Math.PI/180,x=dir[0],y=dir[1];
    return [Math.round(x*Math.cos(a)-y*Math.sin(a)),Math.round(x*Math.sin(a)+y*Math.cos(a))];
  };
  const keyPos = (x,z) => `${Math.round(Number(x)*10)},${Math.round(Number(z)*10)}`;
  const openings = room => shapeDirs(room.shape).map(d=>rotateDir(d,room.rotY));
  const roomIcon = type => {
    if (/(173|079|049|096|106|939|953|127|914|330)/i.test(type)) return '◈';
    if (/(Checkpoint|Gate)/i.test(type)) return '⇄';
    if (/(Intercom|Warhead|Server|HID|Tesla|Elev|Airlock)/i.test(type)) return '⌁';
    if (/(Office|Greenhouse|Toilets|ClassD|Armory|Testroom|Computer)/i.test(type)) return '▣';
    return '•';
  };
  const toast = msg => {
    $('toast').textContent=msg;$('toast').classList.add('show');
    clearTimeout(toast._t);toast._t=setTimeout(()=>$('toast').classList.remove('show'),2600);
  };
  const versions = createVersions({ toast, onChange: ({auto}) => {
    if (auto && currentMap?.source==='JSON IMPORTADO') return;
    if (currentMap && !$('viewerPage').classList.contains('hidden')) loadSeed(currentMap.seed);
  }});
  // Home only: scale the complete landing layout to the available viewport.
  // This leaves the map scene/zoom and its sidebars untouched.
  function fitHomeToViewport(){
    const home=$('homePage');
    const content=home?.querySelector('.home-content');
    if(!home||!content||home.classList.contains('hidden'))return;
    content.style.setProperty('--home-scale','1');
    const width=Math.max(1,home.clientWidth-24);
    const height=Math.max(1,home.clientHeight-24);
    const box=content.getBoundingClientRect();
    const scale=Math.max(.28,Math.min(1,width/Math.max(1,box.width),height/Math.max(1,box.height)));
    content.style.setProperty('--home-scale',scale.toFixed(4));
  }
  let homeFitFrame=0;
  function scheduleHomeFit(){
    cancelAnimationFrame(homeFitFrame);
    homeFitFrame=requestAnimationFrame(fitHomeToViewport);
  }
  window.addEventListener('resize',scheduleHomeFit,{passive:true});
  if(document.fonts?.ready)document.fonts.ready.then(scheduleHomeFit);
  const setPage = page => {
    $('homePage').classList.toggle('hidden',page!=='home');
    $('viewerPage').classList.toggle('hidden',page!=='viewer');
    $('navHome').classList.toggle('active',page==='home');
    $('navViewer').classList.toggle('active',page==='viewer');
    if (page==='home') { $('homeSeedInput').focus({preventScroll:true}); scheduleHomeFit(); }
  };
  const setBusy = (busy,text='') => {
    $('homeGenerate').disabled=busy;
    $('homeGenerate').innerHTML=busy?'CONSULTANDO… <span>◌</span>':'GENERAR MAPA <span>↗</span>';
    $('homeStatus').textContent=text;
    $('homeStatus').classList.remove('error');
    $('mapArea').innerHTML=busy?`<div class="loading-wrap"><div class="loading-box"><div class="spinner"></div><h2>GENERANDO MAPA LOCAL</h2><p>${esc(text || 'Calculando habitaciones y conectores…')}</p><div class="loading-note">Las seeds nuevas pueden tardar un poco mientras se procesan.</div></div></div>`:$('mapArea').innerHTML;
  };
  async function readJsonResponse(res) {
    let data={};try{data=await res.json();}catch{}
    return data;
  }
  async function fetchMapFromApi(seed,{version,holiday}) {
    let res;
    try {
      res = await fetch(`${API_BASE}/maps/${seed}?version=${encodeURIComponent(version)}&holiday=${holiday}`, {
        method: 'GET',
        cache: 'no-store',
        headers: { 'Accept': 'application/json' }
      });
    } catch (e) {
      throw new Error('No se pudo conectar con SCP-SL Local API. Comprueba que ejecutaste start.bat y que abriste la web desde http://localhost:3000.');
    }
    const body = await readJsonResponse(res);
    if (!res.ok) {
      throw new Error(body.error || `El generador local respondió HTTP ${res.status}.`);
    }
    return body;
  }


  // Historial de las últimas 20 seeds generadas correctamente.
  const SEED_HISTORY_KEY='scpsl.seedHistory.v17';
  const historyPanel=$('seedHistoryPanel');
  const historyBackdrop=$('historyBackdrop');
  let seedHistory=[];
  try{
    const stored=JSON.parse(localStorage.getItem(SEED_HISTORY_KEY)||'[]');
    if(Array.isArray(stored))seedHistory=stored.filter(x=>x&&/^\d{1,10}$/.test(String(x.seed))&&Number(x.seed)>0&&Number(x.seed)<=2147483647).slice(0,20);
  }catch(_){}
  function persistSeedHistory(){
    try{localStorage.setItem(SEED_HISTORY_KEY,JSON.stringify(seedHistory));}catch(_){}
  }
  function renderSeedHistory(){
    const list=$('seedHistoryList');
    list.replaceChildren();
    $('historyCount').textContent=`${seedHistory.length} / 20 SEEDS`;
    $('historyClear').disabled=!seedHistory.length;
    if(!seedHistory.length){
      const empty=document.createElement('div');
      empty.className='history-empty';
      empty.textContent='TODAVÍA NO HAY SEEDS EN TU HISTORIAL. GENERA UN MAPA PARA GUARDARLO AQUÍ.';
      list.append(empty);return;
    }
    seedHistory.forEach(entry=>{
      const item=document.createElement('div');item.className='history-item';
      const open=document.createElement('button');open.type='button';open.className='history-open';
      const icon=document.createElement('span');icon.className='history-item-icon';icon.textContent='▦';
      const copy=document.createElement('span');copy.className='history-item-copy';
      const title=document.createElement('strong');title.textContent=String(entry.seed);
      const sub=document.createElement('small');sub.textContent=[shortVersion(entry.version),entry.holiday&&entry.holiday!=='None'?versions.holidayLabel(entry.holiday):'',entry.savedAt?new Date(entry.savedAt).toLocaleDateString():''].filter(Boolean).join(' · ')||'SEED GUARDADA';
      copy.append(title,sub);open.append(icon,copy);
      open.addEventListener('click',()=>{closeSeedHistory();versions.setFromLink(entry.version,entry.holiday);loadSeed(entry.seed);});
      const del=document.createElement('button');del.type='button';del.className='history-delete';del.textContent='✕';del.setAttribute('aria-label','Eliminar seed '+entry.seed);
      del.addEventListener('click',()=>{seedHistory=seedHistory.filter(x=>String(x.seed)!==String(entry.seed));persistSeedHistory();renderSeedHistory();});
      item.append(open,del);list.append(item);
    });
  }
  function rememberSeed(seed,{version,holiday}){
    seedHistory=seedHistory.filter(x=>String(x.seed)!==String(seed));
    seedHistory.unshift({seed:String(seed),version,holiday,savedAt:Date.now()});
    seedHistory=seedHistory.slice(0,20);
    persistSeedHistory();renderSeedHistory();
  }
  function openSeedHistory(){
    renderSeedHistory();historyBackdrop.hidden=false;historyPanel.inert=false;
    historyPanel.setAttribute('aria-hidden','false');historyPanel.classList.add('is-open');
    $('historyToggle').setAttribute('aria-expanded','true');$('historyClose').focus();
  }
  function closeSeedHistory(){
    historyPanel.classList.remove('is-open');historyPanel.inert=true;
    historyPanel.setAttribute('aria-hidden','true');historyBackdrop.hidden=true;
    $('historyToggle').setAttribute('aria-expanded','false');
  }
  $('historyToggle').addEventListener('click',()=>historyPanel.classList.contains('is-open')?closeSeedHistory():openSeedHistory());
  $('historyClose').addEventListener('click',closeSeedHistory);
  historyBackdrop.addEventListener('click',closeSeedHistory);
  $('historyClear').addEventListener('click',()=>{if(!seedHistory.length)return;if(!confirm('¿BORRAR TODO EL HISTORIAL DE SEEDS?'))return;seedHistory=[];persistSeedHistory();renderSeedHistory();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&historyPanel.classList.contains('is-open'))closeSeedHistory();});
  renderSeedHistory();

  async function loadSeed(seedValue,{recordHistory=true,imported=null}={}) {
    const seedText=String(seedValue??'').trim();
    if (!/^\d{1,10}$/.test(seedText)) { toast('Introduce una seed numérica válida.'); return; }
    const seed=Number(seedText);
    if (!Number.isSafeInteger(seed) || seed<1 || seed>2147483647) { toast('La seed debe estar entre 1 y 2,147,483,647.'); return; }
    const id=++requestId;
    await versions.ready;
    if(id!==requestId)return;
    const target=imported?{version:imported.gameVersion||'JSON',holiday:imported.holiday}:versions.current();
    const samePlace=currentMap&&String(currentMap.seed)===String(seed);
    setPage('viewer');
    $('topSeed').textContent=String(seed);$('sideSeed').textContent=String(seed);
    $('viewerSeedInput').value='';$('homeSeedInput').value=String(seed);
    $('sourceLabel').textContent='CARGANDO';$('topMeta').textContent='Consultando habitaciones…';
    setBusy(true,`Solicitando la seed ${seed}…`);
    $('roomList').innerHTML='';$('roomDetail').innerHTML='<div class="detail-empty">Cargando datos…</div>';
    selectedIndex=-1;
    try {
      // Si hay un dump importado por el usuario, tiene prioridad.
      // Para seeds precargadas, consultar primero la API, que incluye los conectores reales.
      // Las dos seeds de ejemplo funcionan como respaldo si start.bat no está disponible.
      let data=imported||cache.get(`import|${target.version}|${seed}`)||cache.get(mapKey(seed,target));
      if (!data || data.source==='LOCAL DEMO') {
        try {
          const raw=await fetchMapFromApi(seed,target);
          if (id!==requestId) return;
          data=normalizeMap(raw,'GENERADOR LOCAL');
          cache.set(mapKey(seed,target),data);
        } catch (apiError) {
          if (!data) throw apiError;
          toast('API no disponible: mostrando el JSON de ejemplo, sin conectores exactos.');
        }
      }
      if (id!==requestId) return;
      if(!imported)rememberSeed(seed,target);
      currentMap=data;selectedIndex=-1;
      if(!samePlace){currentZone='all';zoom=1;panX=0;panY=0;}$('roomSearch').value='';
      $('homeStatus').textContent='';
      renderSource();
      $('connectionNote').textContent=data.connectionSource==='exact'?'CONECTORES: POSICIONES DE PREFAB Y ENLACES 1:1 DEL GENERADOR.':(data.connectionSource==='api'?'CONECTORES: CONEXIONES ENTRE SALAS; UBICACIÓN DE PUERTAS APROXIMADA.':'CONECTORES: INFERIDOS POR FORMA Y ROTACIÓN; PUEDEN SER APROXIMADOS.');
      render();
      const connectorCount=data.rooms.reduce((sum,room)=>sum+(room.connectors?.length||0),0);
      $('topMeta').innerHTML=`<strong>${data.rooms.length} ROOMS</strong> · ${data.connectorAdjacency?.length||0} ENLACES · ${connectorCount} CONECTORES`;
      if(recordHistory && !imported && location.hash!==routeFor(seed,target)) history.pushState({seed},'',`${location.pathname}${location.search}${routeFor(seed,target)}`);
    } catch (error) {
      if (id!==requestId) return;
      currentMap=null;$('sourceLabel').textContent='SIN DATOS';$('topMeta').textContent='No disponible';
      $('mapArea').innerHTML=`<div class="empty-state"><div class="empty-box"><div class="empty-symbol">!</div><h2>NO SE PUDO CARGAR LA SEED</h2><p>${esc(error.message || 'Error desconocido.')}<br><br>Prueba de nuevo, selecciona una seed de ejemplo o importa un JSON de SeedDump.</p><button class="small-button" id="retrySeed" style="margin-top:15px">REINTENTAR</button></div></div>`;
      $('homeStatus').textContent=error.message||'No se pudo cargar el mapa.';$('homeStatus').classList.add('error');
      $('topMeta').textContent='Error de consulta';
      const retry=$('retrySeed');if(retry)retry.addEventListener('click',()=>loadSeed(seed));
    } finally {
      if (id===requestId) {$('homeGenerate').disabled=false;$('homeGenerate').innerHTML='GENERAR MAPA <span>↗</span>';}
    }
  }

  const routeFor=(seed,{version,holiday})=>`#map/${seed}/${encodeURIComponent(version)}${holiday&&holiday!=='None'?`/${holiday}`:''}`;
  const parseRoute=()=>{
    const m=location.hash.match(/^#map\/(\d+)(?:\/([^/]+))?(?:\/([^/]+))?$/);
    if(!m)return null;
    let version='';try{version=decodeURIComponent(m[2]||'');}catch{}
    return {seed:m[1],version,holiday:m[3]||'None'};
  };
  function openRoute(route){
    return versions.ready.then(()=>{
      if(!versions.setFromLink(route.version,route.holiday))toast(`No tienes instalada la versión ${route.version}. Se usa ${versions.current().version}.`);
      return loadSeed(route.seed,{recordHistory:false});
    });
  }
  function renderSource(){
    if(!currentMap)return;
    const pill=$('sourceLabel');
    const state=currentMap.source==='GENERADOR LOCAL'?versions.info()?.verification?.status:null;
    pill.textContent=[currentMap.source==='GENERADOR LOCAL'?'':currentMap.source,shortVersion(currentMap.gameVersion),currentMap.holiday&&currentMap.holiday!=='None'?versions.holidayLabel(currentMap.holiday):'',state==='sin-verificar'?'SIN VERIFICAR':state==='no-coincide'?'NO COINCIDE CON EL JUEGO':state==='verificada'?'✓ VERIFICADA':''].filter(Boolean).join(' · ');
    pill.classList.toggle('is-ok',state==='verificada');
    pill.classList.toggle('is-warn',state==='sin-verificar');
    pill.classList.toggle('is-bad',state==='no-coincide');
  }

  function renderSidebar() {
    if (!currentMap) return;
    const rooms=currentMap.rooms;
    $('topSeed').textContent=String(currentMap.seed);$('sideSeed').textContent=String(currentMap.seed);
    $('sideCount').textContent=currentMap.layouts?`${rooms.length} HABITACIONES · ${VISIBLE_ZONES.map(z=>currentMap.layouts[z]).filter(Boolean).join(' · ')}`:`${rooms.length} HABITACIONES · ${currentMap.source.toUpperCase()}`;
    $('zoneSideList').innerHTML=`<button class="zone-side ${currentZone==='all'?'active':''}" data-zone="all" style="--zone:#b1c5d5"><span class="zone-side-main"><i class="zone-dot"></i><b>3 ZONAS</b></span><span class="zone-count">${rooms.length}</span></button>` + ZONES.map(z=>`<button class="zone-side ${currentZone===z.id?'active':''}" data-zone="${z.id}" style="--zone:${z.color}"><span class="zone-side-main"><i class="zone-dot"></i><b>${z.short}</b></span><span class="zone-count">${countZone(rooms,z.id)}</span></button>`).join('');
    const query=$('roomSearch').value.trim().toLowerCase();
    const entries=rooms.map((r,i)=>({...r,_i:i})).filter(r=>{
      if(currentZone!=='all'&&r.zone!==currentZone)return false;
      if(r.type==='Unnamed')return false;
      const searchBase=((originalRoomName(r.type)||r.type)+' '+r.type).toLowerCase();
      return searchBase.includes(query);
    });
    $('directoryCount').textContent=`${entries.length} SALAS`;
    $('roomList').innerHTML=entries.length?entries.map(r=>`<button class="room-entry ${selectedIndex===r._i?'selected':''}" data-room="${r._i}"><span class="room-icon" aria-hidden="true">${roomIcon(r.type)}</span><span class="room-name">${esc(originalRoomName(r.type)||r.type)}</span><small>${r.zone===ZONES[0].id?'L':r.zone===ZONES[1].id?'H':'E'}</small></button>`).join(''):`<div class="micro" style="padding:9px 4px">No hay habitaciones con ese nombre.</div>`;
    renderDetail();
  }
  function renderDetail() {
    const r=currentMap?.rooms[selectedIndex];
    if(!r){$('selectedIndex').textContent='—';$('roomDetail').innerHTML='<div class="detail-empty">Haz clic en una habitación del mapa o en el directorio para ver sus datos.</div>';return;}
    $('selectedIndex').textContent=`#${selectedIndex+1}`;
    const zone=ZONES.find(z=>z.id===r.zone);
    const connectorCount=r.connectors?.length ?? '—';
    const linkedRooms=currentMap.connectionSource==='exact' ? new Set(currentMap.connectorAdjacency.flatMap(e=>e.from===r._id?[e.to]:e.to===r._id?[e.from]:[])).size : (r.connectedRoomIds?.length || r.connectors?.reduce((n,c)=>n+c.connectedRoomIds.length,0) || '—');
    $('roomDetail').innerHTML=`<div class="detail-title">${esc(r.type)}</div><div class="detail-sub">${esc(zone?.label||r.zone)} · ${esc(r.shape)}</div><div class="detail-grid"><div><small>Position X</small><strong>${fmt(r.x)}</strong></div><div><small>Position Y</small><strong>${fmt(r.y)}</strong></div><div><small>Position Z</small><strong>${fmt(r.z)}</strong></div><div><small>Rotation Y</small><strong>${fmt(r.rotY)}°</strong></div><div><small>Conectores prefab</small><strong>${connectorCount}</strong></div><div><small>Rooms conectadas</small><strong>${linkedRooms}</strong></div></div>`;
  }

  function initSidebarCollapses(){
    document.querySelectorAll('.side-section').forEach((section,index)=>{
      if(section.dataset.collapsibleReady==='1'){const btn=section.querySelector('.collapse-btn');if(btn)btn.textContent=section.classList.contains('collapsed')?'▸':'▾';return;}
      if(index===0||index===1)return;
      const head=section.querySelector('.side-head');
      if(!head)return;
      head.classList.add('clickable');
      const btn=document.createElement('button');
      btn.type='button';
      btn.className='collapse-btn';
      btn.textContent=section.classList.contains('collapsed')?'▸':'▾';
      btn.setAttribute('aria-label','Mostrar u ocultar sección');
      head.appendChild(btn);
      const toggle=(ev)=>{
        if(ev)ev.preventDefault();
        section.classList.toggle('collapsed');
        btn.textContent=section.classList.contains('collapsed')?'▸':'▾';
      };
      head.addEventListener('click',toggle);
      btn.addEventListener('click',e=>{e.stopPropagation();toggle(e);});
      section.dataset.collapsibleReady='1';
      if(section.querySelector('#importButton')){section.classList.add('collapsed');btn.textContent='▸';}
    });
  }

  function mapEdges(rooms, visibleZones) {
    const visible = new Set(rooms.map(r=>r._id));
    if(currentMap.connectionSource === 'exact') {
      return currentMap.connectorAdjacency.flatMap(e=>{
        const a=currentMap.rooms[e.from], b=currentMap.rooms[e.to];
        if(!a||!b||!visible.has(a._id)||!visible.has(b._id))return [];
        const ca=a.connectors?.find(c=>c.index===e.fromConnectorIndex);
        const cb=b.connectors?.find(c=>c.index===e.toConnectorIndex);
        return ca&&cb?[{a,b,ca,cb,exact:true}]:[];
      });
    }
    const seen=new Set(), edges=[];
    const byPos=new Map(rooms.map(r=>[`${r.zone}:${keyPos(r.x,r.z)}`,r]));
    for(const a of rooms)for(const [dx,dy] of openings(a)) {
      const b=byPos.get(`${a.zone}:${keyPos(a.x+dx*15,a.z-dy*15)}`);
      if(!b||b===a||!openings(b).some(([x,y])=>x===-dx&&y===-dy))continue;
      const key=[a._id,b._id].sort((x,y)=>x-y).join('-');
      if(!seen.has(key)){seen.add(key);edges.push({a,b,exact:false});}
    }
    return edges;
  }
  function mapCenter(room, origin, cell) {
    // Un único marco de coordenadas para todas las zonas del mismo piso.
    const ox=origin.x, oz=origin.z;
    return {x:(room.x-ox)/15*cell+cell/2, y:(oz-room.z)/15*cell+cell/2};
  }
  function mapConnector(room,conn,origin,cell) {
    const center=mapCenter(room,origin,cell),factor=cell/15;
    return {x:center.x+(conn.x-room.x)*factor,y:center.y-(conn.z-room.z)*factor};
  }
  // Texturas originales con rotación basada en puertos y vecindad de cada seed.
  const ROOM_TEXTURES = {
    LczComputerRoom:'LCZ_PC15',Lcz330:'LCZ_330',
    LczAirlock:'LCZ_Airlock',LczClassDSpawn:'LCZ_ClassD',LczArmory:'LCZ_Armory',LczToilets:'LCZ_Toilets',Lcz173:'LCZ_LargeEnd',LczGlassroom:'LCZ_LargeEnd',LczGreenhouse:'LCZ_Wide',
    LczCheckpointA:'LCZ_Checkpoint',LczCheckpointB:'LCZ_Checkpoint',LczCheckpointC:'LCZ_Checkpoint',LczGreenhouse2:'LCZ_Wide',
    Hcz049:'HCZ_049',Hcz079:'HCZ_EndLarge',Hcz096:'HCZ_EndSmall',Hcz106:'HCZ_EndLarge',Hcz127:'HCZ_127',Hcz939:'HCZ_939',
    HczArmory:'HCZ_Armory',HczMicroHID:'HCZ_Hid',HczTesla:'HCZ_Tesla',HczTestroom:'HCZ_Testroom',
    HczNuke:'HCZ_Nuke',HczWarhead:'HCZ_Nuke',HczServers:'HCZ_ServerRoom',
    HczWaysideIncinerator:'HCZ_Wayside',HczAcroamaticAbatement:'HCZ_CrossingWater',
    HczRampTunnel:'HCZ_ThreeWay',HczCheckpointA:'HCZ_Elevators',HczCheckpointB:'HCZ_Elevators',HczCheckpointC:'HCZ_Elevators',Hcz953:'HCZ_Curve',HczCheckpointToEntranceZone:'HCZ_Tesla',
    EzGateA:'EZ_GateA',EzGateB:'EZ_GateB',EzIntercom:'EZ_Intercom',
    EzCollapsedTunnel:'EZ_Collapsed',EzEvacShelter:'EZ_NonGateEnd',
    EzOfficeLarge:'EZ_Thicc',EzOfficeSmall:'EZ_Asymmetric',EzOfficeStoried:'EZ_Thicc',
    EzRedroom:'EZ_NonGateEnd'
  };
  const ZONE_TEXTURE = {LightContainment:['Light','LCZ'],HeavyContainment:['Heavy','HCZ'],Entrance:['Entrance','EZ']};
  const SHAPE_TEXTURE = {XShape:'Crossing',TShape:'ThreeWay',Straight:'Straight',Curve:'Curve',Endroom:'EndSmall'};
  // Pasillos sin nombre que tienen dibujo propio en el juego.
  const PREFAB_TEXTURE = {HCZ_Straight_PipeRoom:'HCZ_Straight_Pipe',HCZ_Intersection_Junk:'HCZ_ThreeWayJunk'};
  // Todas las texturas están dibujadas con la sala a 0°: el giro es la rotación real, sin suposiciones.
  const roomAngle = r => ((Math.round(r.rotY/90)*90)%360+360)%360;
  const textureFiles = new Set(["Entrance/EZ_Asymmetric.png", "Entrance/EZ_Checkpoint.png", "Entrance/EZ_Collapsed.png", "Entrance/EZ_Crossing.png", "Entrance/EZ_Curve.png", "Entrance/EZ_GateA.png", "Entrance/EZ_GateB.png", "Entrance/EZ_Intercom.png", "Entrance/EZ_NonGateEnd.png", "Entrance/EZ_Straight.png", "Entrance/EZ_Thicc.png", "Entrance/EZ_ThreeWay.png", "Heavy/HCZ_049.png", "Heavy/HCZ_127.png", "Heavy/HCZ_939.png", "Heavy/HCZ_Armory.png", "Heavy/HCZ_Crossing.png", "Heavy/HCZ_CrossingWater.png", "Heavy/HCZ_Curve.png", "Heavy/HCZ_Elevators.png", "Heavy/HCZ_EndLarge.png", "Heavy/HCZ_EndSmall.png", "Heavy/HCZ_Hid.png", "Heavy/HCZ_Nuke.png", "Heavy/HCZ_ServerRoom.png", "Heavy/HCZ_Straight.png", "Heavy/HCZ_Straight_Pipe.png", "Heavy/HCZ_Tesla.png", "Heavy/HCZ_Testroom.png", "Heavy/HCZ_ThreeWay.png", "Heavy/HCZ_ThreeWayJunk.png", "Heavy/HCZ_Wayside.png", "Light/LCZ_330.png", "Light/LCZ_914.png", "Light/LCZ_914_Straight.png", "Light/LCZ_Airlock.png", "Light/LCZ_Armory.png", "Light/LCZ_Checkpoint.png", "Light/LCZ_ClassD.png", "Light/LCZ_Crossing.png", "Light/LCZ_Curve.png", "Light/LCZ_LargeEnd.png", "Light/LCZ_Long.png", "Light/LCZ_PC15.png", "Light/LCZ_Straight.png", "Light/LCZ_ThreeWay.png", "Light/LCZ_Toilets.png", "Light/LCZ_Wide.png"]);
  function textureForRoom(r){
    const [dir,prefix]=ZONE_TEXTURE[r.zone]||[];
    if(!dir)return null;
    const base=r.prefab.replace(/ (Christmas|Halloween)$/,'');
    let name=PREFAB_TEXTURE[base]||ROOM_TEXTURES[r.type];
    if(r.type==='Lcz914')name=r.shape==='Straight'?'LCZ_914_Straight':'LCZ_914'; // la 15.0 la convirtió en sala de paso
    if(r.zone==='Entrance' && r.type==='HczCheckpointToEntranceZone')name='EZ_Checkpoint';
    if(!name || !textureFiles.has(`${dir}/${name}.png`)){
      const shape=SHAPE_TEXTURE[r.shape]||'Straight';
      name=prefix+'_'+shape;
      if(!textureFiles.has(`${dir}/${name}.png`)) name=prefix+(r.shape==='Endroom'?'_LargeEnd':'_Straight');
    }
    if(!textureFiles.has(`${dir}/${name}.png`))return null;
    return {path:`/assets/textures/${dir}/${name}.png`,name};
  }
  function shapeForRoom(r,cell,origin,paired){
    const c=mapCenter(r,origin,cell), selected=selectedIndex===r._id;
    const tex=textureForRoom(r);
    const showNames=$('showNames').checked,showCoords=$('showCoords').checked;
    const extra=$('showExtraNames').checked,code=hallCode(r);
    const label=(r.zone==='Entrance' && r.type==='HczCheckpointToEntranceZone')||(!extra && UNLABELED.has(r.type))?'':r.type==='Unnamed'?code:originalRoomName(r.type);
    const named=Boolean(label);
    const size=cell;let visual='';
    if(tex){
      // Los PNG tienen transparencia; el filtro los tiñe azul como la pantalla de SCP-079.
      const tileSize=size*.95;
      visual=`<image href="${tex.path}" x="${-tileSize/2}" y="${-tileSize/2}" width="${tileSize}" height="${tileSize}" preserveAspectRatio="none" class="original-room-texture"/>`;
      visual=`<g transform="translate(${c.x} ${c.y}) rotate(${roomAngle(r)})">${visual}</g>`;
    }else{
      const arms=openings(r).map(([dx,dy])=>`M ${c.x} ${c.y} L ${c.x+dx*cell*.5} ${c.y+dy*cell*.5}`).join(' ');
      visual=`<path d="${arms}" stroke="#4b9bd3" stroke-width="${cell*.27}" fill="none"/><rect x="${c.x-cell*.14}" y="${c.y-cell*.14}" width="${cell*.28}" height="${cell*.28}" fill="#4b9bd3"/>`;
    }
    const labelSize=cell*(code?.095:.128);
    // El juego centra «096 CONT» sobre el cuerpo de la sala, no sobre su casilla.
    const shift=r.type==='Hcz096'?-.25*cell:0,rad=roomAngle(r)*Math.PI/180;
    const lx=c.x+shift*Math.cos(rad),ly=c.y+shift*Math.sin(rad);
    const text=named&&showNames?`<text class="room-label${code?' hall-code':''}" x="${lx}" y="${ly}" dy="${showCoords?-.1:.35}em" style="font-size:${labelSize}px">${esc(label.length>20?label.slice(0,19)+'…':label)}</text>`:'';
    const coords=showCoords?`<text class="room-coords" x="${c.x}" y="${c.y+(named&&showNames?10:3)}">${fmt(r.x)}, ${fmt(r.z)} · ${fmt(r.rotY)}°</text>`:'';
    const title=`${r.type} · ${r.zone} · ${r.shape} · X ${fmt(r.x)} · Y ${fmt(r.y)} · Z ${fmt(r.z)} · RotY ${fmt(r.rotY)}°`;
    return `<g class="natural-room textured-room ${selected?'selected':''} ${r.zone==='Entrance'?'zone-entrance':'zone-containment'}" data-room="${r._id}" tabindex="0" role="button" aria-label="${esc(title)}"><title>${esc(title)}</title>${visual}<rect class="hit-area" x="${c.x-cell*.5}" y="${c.y-cell*.5}" width="${cell}" height="${cell}" fill="transparent"/>${text}${coords}</g>`;
  }
  function naturalSvg(zoneIds, mode='zone', showStats=true) {
    const all=currentMap.rooms.filter(r=>zoneIds.includes(r.zone));
    const rooms=all; // Los pasillos sin nombre son imprescindibles para mantener la red continua.
    if(!rooms.length)return `<div class="empty-state">No hay salas en esta zona.</div>`;
    const minX=Math.min(...all.map(r=>r.x)),maxX=Math.max(...all.map(r=>r.x));
    const minZ=Math.min(...all.map(r=>r.z)),maxZ=Math.max(...all.map(r=>r.z));
    const cell=(mode==='zone'?72:63),pad=42;
    const origin={x:minX-15*pad/cell,z:maxZ+15*pad/cell};
    const width=(maxX-minX)/15*cell+cell+pad*2, height=(maxZ-minZ)/15*cell+cell+pad*2;
    const edges=mapEdges(rooms,zoneIds),paired=new Set();
    for(const e of edges)if(e.exact){paired.add(`${e.a._id}:${e.ca.index}`);paired.add(`${e.b._id}:${e.cb.index}`);}
    const showLinks=$('showConnectorMarks').checked;
    const paths=showLinks?edges.map(e=>{
      let a,b;
      if(e.exact){a=mapConnector(e.a,e.ca,origin,cell);b=mapConnector(e.b,e.cb,origin,cell);}
      else {a=mapCenter(e.a,origin,cell);b=mapCenter(e.b,origin,cell);}
      return `<line class="seam ${e.exact?'exact':'estimated'}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`;
    }).join(''):'';
    const one=zoneIds.length===1,zone=zoneIds[0],angle=one?(zoneRotation[zone]||0):180;
    const roomLayers=rooms.map(r=>shapeForRoom(r,cell,origin,paired)).join('');
    // Keep SVG labels horizontal when rotating map, and account for orientation when reading coordinates.
    const coords={};
    rooms.forEach(r=>coords[r._id]=mapCenter(r,origin,cell));
    const rotatedAngle=((angle%360)+360)%360;
    const rotated=rotatedAngle===90||rotatedAngle===270;
    const outW=rotated?height:width, outH=rotated?width:height;
    const xOff=outW/2-width/2,yOff=outH/2-height/2;
    // A single rotation on the drawing, and a reverse rotation around each text anchor.
    let output=`<g transform="translate(${xOff} ${yOff}) rotate(${angle} ${width/2} ${height/2})">${paths}${roomLayers}</g>`;
    if(angle) {
      // Text counter-rotation: labels remain horizontally readable.
      output=output.replace(/(<text[^>]*x="([\d.]+)" y="([\d.]+)"[^>]*>)/g, (match,open,x,y)=>open.replace('>',' transform="rotate('+(-angle)+' '+x+' '+y+')">'));
    }
    const status=''; // Se ocultan las dimensiones y las referencias de la vista.
    return `<div class="natural-map-wrap"><svg class="natural-svg" width="${outW}" height="${outH}" viewBox="0 0 ${outW} ${outH}" xmlns="http://www.w3.org/2000/svg">${output}</svg>${status}</div>`;
  }
  function turnControls(zone){
    const angle=zoneRotation[zone]||0;
    return `<span class="zone-turn-group"><button type="button" class="zone-turn" data-turn-zone="${zone}" data-turn-step="-90" aria-label="Girar a la izquierda">↶</button><span>${angle}°</span><button type="button" class="zone-turn" data-turn-zone="${zone}" data-turn-step="90" aria-label="Girar a la derecha">↷</button></span>`;
  }
  function floatingTitle(zone){
    const z=ZONES.find(a=>a.id===zone);
    return `<div class="floating-title" style="--zone:${z.color}"><i></i><strong>${z.label}${zone==='Entrance'?'':' ZONE'}</strong>${turnControls(zone)}</div>`;
  }
  function renderZoneCard(zone, allRooms, compact=false){
    const z=ZONES.find(a=>a.id===zone);
    return `<section class="natural-zone" style="--zone:${z.color}">${floatingTitle(zone)}${naturalSvg([zone], 'zone', !compact)}</section>`;
  }
  function renderJoined(mode,zones){
    // Heavy and Entrance occupy the same Y level and share actual X/Z coordinates;
    // links across checkpoints are rendered from the real adjacency data when present.
    // Light is on another floor. When included, its layout is shown separately and
    // never connected with a fabricated door/line.
    const lower=zones.filter(z=>z!=='LightContainment');
    const includeLight=zones.includes('LightContainment');
    const maps=[];
    if(includeLight)maps.push(`<section class="natural-zone joined-light" style="--zone:var(--light)">${floatingTitle('LightContainment')}${naturalSvg(['LightContainment'],'combined')}</section>`);
    if(lower.length){
      const title=lower.length===2?'HEAVY CONTAINMENT + ENTRANCE ZONE':(ZONES.find(z=>z.id===lower[0])?.label+' ZONE');
      maps.push(`<section class="natural-zone joined-lower" style="--zone:var(--heavy)"><div class="floating-title"><i></i><strong>${title}</strong></div>${naturalSvg(lower,'combined')}</section>`);
    }
    return `<div class="joined-layout ${maps.length===1?'joined-one':''}">${maps.join('')}</div>`;
  }
  function chooseZones(){
    if(viewMode==='pair')return [$('pairFirst').value,$('pairSecond').value].filter((z,i,a)=>a.indexOf(z)===i);
    return VISIBLE_ZONES;
  }
  function applyMapTransform(){
    const scene=$('mapScene');
    if(scene)scene.style.transform=`translate(${panX}px,${panY}px) scale(${zoom})`;
    $('zoomReadout').textContent=`${Math.round(zoom*100)}%`;
  }
  function resetCamera(){zoom=1;panX=0;panY=0;applyMapTransform();}
  function zoomAt(factor,clientX,clientY){
    const area=$('mapArea');
    if(!area||!currentMap)return;
    const rect=area.getBoundingClientRect();
    const cx=(clientX??(rect.left+rect.width/2))-rect.left-rect.width/2;
    const cy=(clientY??(rect.top+rect.height/2))-rect.top-rect.height/2;
    const next=Math.max(.5,Math.min(6,zoom*factor));
    if(next===zoom)return;
    const ratio=next/zoom;
    panX=cx-(cx-panX)*ratio;
    panY=cy-(cy-panY)*ratio;
    zoom=next;
    applyMapTransform();
  }
  // Enlace visual entre los dos pisos: no representa pasillos físicos.
  // Solo se muestra si ambos mapas de Light y Heavy están visibles.
  function drawElevatorLinks(){
    const scene=$('mapScene');
    if(!scene)return;
    scene.querySelector('.elevator-links')?.remove();
    if(viewMode==='split'||!currentMap)return;
    const zones=chooseZones();
    if(!zones.includes('LightContainment')||!zones.includes('HeavyContainment'))return;
    const roomNode=r=>scene.querySelector(`[data-room="${r._id}"]`);
    const sceneRect=scene.getBoundingClientRect();
    const z=zoom||1;
    const pairs=['A','B','C'].map(x=>[`LczCheckpoint${x}`,`HczCheckpoint${x}`,`ELEV ${x}`]);
    const paths=[];
    for(const [aType,bType,label] of pairs){
      const a=currentMap.rooms.find(r=>r.zone==='LightContainment'&&r.type===aType);
      const b=currentMap.rooms.find(r=>r.zone==='HeavyContainment'&&r.type===bType);
      const na=a&&roomNode(a),nb=b&&roomNode(b);
      if(!na||!nb)continue;
      const ra=na.getBoundingClientRect(),rb=nb.getBoundingClientRect();
      const ax=(ra.left+ra.right-2*sceneRect.left)/2/z, ay=(ra.top+ra.bottom-2*sceneRect.top)/2/z;
      const bx=(rb.left+rb.right-2*sceneRect.left)/2/z, by=(rb.top+rb.bottom-2*sceneRect.top)/2/z;
      // El trazado evita pasar visualmente por el interior de las salas.
      const d=`M ${ax} ${ay} C ${ax+50} ${ay-38}, ${bx-50} ${by-38}, ${bx} ${by}`;
      const labelY=Math.min(ay,by)-25;
      paths.push(`<path d="${d}"/><circle cx="${ax}" cy="${ay}" r="4"/><circle cx="${bx}" cy="${by}" r="4"/><text x="${(ax+bx)/2}" y="${labelY}">${label} · ENLACE VERTICAL</text>`);
    }
    if(!paths.length)return;
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('class','elevator-links');
    svg.setAttribute('viewBox',`0 0 ${scene.clientWidth} ${scene.clientHeight}`);
    svg.setAttribute('preserveAspectRatio','none');
    svg.innerHTML=paths.join('');
    scene.appendChild(svg);
  }
  // Barra de rotación fija: queda fuera de #mapScene para que zoom/pan no la muevan.
  // Entrance a la izquierda de Heavy, con los checkpoints enfrentados, como en el juego.
  const SPLIT_ORDER=['LightContainment','Entrance','HeavyContainment'];
  function renderStaticRotationTools(){
    let slots=[];
    if(viewMode==='split'){
      slots=currentZone==='all'?SPLIT_ORDER:[currentZone];
    }else{
      const visible=viewMode==='pair'?chooseZones():VISIBLE_ZONES;
      if(visible.includes('LightContainment'))slots=['LightContainment',''];
      else slots=[''];
    }
    const cols=slots.length;
    return `<div id="mapTools" class="map-static-tools cols-${cols}" aria-label="Controles fijos de rotación">${slots.map(zone=>`<div class="map-static-slot">${zone?turnControls(zone):''}</div>`).join('')}</div>`;
  }
  function renderMap(){
    if(!currentMap)return;
    const all=currentMap.rooms;
    let html='';
    if(viewMode==='pair')html=renderJoined('pair',chooseZones());
    else if(viewMode==='joined-all')html=renderJoined('joined-all',VISIBLE_ZONES);
    else {
      const zones=currentZone==='all'?SPLIT_ORDER:[currentZone];
      html=`<div class="map-grid natural-grid ${zones.length===1?'single-map':''}">${zones.map(z=>renderZoneCard(z,all,zones.length>1)).join('')}</div>`;
    }
    const allCount=viewMode==='split'?(currentZone==='all'?all.length:all.filter(r=>r.zone===currentZone).length):all.filter(r=>chooseZones().includes(r.zone)).length;
    $('mapTitle').innerHTML=`<strong>${viewMode==='pair'?'DOS ZONAS CONECTADAS':viewMode==='joined-all'?'WHOLE FACILITY':currentZone==='all'?'VISTA DE LAS TRES ZONAS':ZONES.find(z=>z.id===currentZone)?.label}</strong>`;
    $('mapSummary').textContent=`${allCount} HABITACIONES · SEED ${currentMap.seed}`;
    $('mapArea').innerHTML=`<div id="mapScene">${html}</div>${renderStaticRotationTools()}`;
    applyMapTransform();
    highlightSearch();
    requestAnimationFrame(drawElevatorLinks);
    $('viewMode').value=viewMode;
    document.querySelectorAll('.pair-only').forEach(el=>el.hidden=viewMode!=='pair');
  }
  // Atenúa en el mapa lo que no coincide con el buscador.
  function highlightSearch(){
    const query=$('roomSearch').value.trim().toLowerCase();
    document.querySelectorAll('#mapScene [data-room]').forEach(node=>{
      const r=currentMap?.rooms[Number(node.dataset.room)];
      const hit=r&&r.type!=='Unnamed'&&`${originalRoomName(r.type)} ${r.type}`.toLowerCase().includes(query);
      node.classList.toggle('dimmed',Boolean(query)&&!hit);
    });
  }
  function focusRoom(index){
    const node=document.querySelector(`#mapScene [data-room="${index}"] .hit-area`);
    if(!node)return;
    const area=$('mapArea').getBoundingClientRect(),box=node.getBoundingClientRect();
    const dx=(box.left+box.width/2-area.left-area.width/2-panX)/zoom,dy=(box.top+box.height/2-area.top-area.height/2-panY)/zoom;
    zoom=Math.max(zoom,2);panX=-dx*zoom;panY=-dy*zoom;
    applyMapTransform();
  }
  window.addEventListener('resize',()=>{if(currentMap)requestAnimationFrame(drawElevatorLinks);});
  $('mapArea').addEventListener('click',event=>{
    const button=event.target.closest('[data-turn-zone]');
    if(!button)return;
    const zone=button.dataset.turnZone;
    if(!Object.prototype.hasOwnProperty.call(zoneRotation,zone))return;
    zoneRotation[zone]=(zoneRotation[zone]+Number(button.dataset.turnStep)+360)%360;
    renderMap();
  });

  function renderTabs() {
    document.querySelectorAll('#zoneTabs .zone-tab').forEach(b=>b.classList.toggle('active',b.dataset.zone===currentZone));
  }
  function render() {
    if(!currentMap)return;
    renderSidebar();initSidebarCollapses();renderTabs();renderMap();$('zoomReadout').textContent=`${Math.round(zoom*100)}%`;
  }

  async function importJsonFiles(files) {
    for(const file of files){
      let raw;
      try{raw=JSON.parse((await file.text()).replace(/^\uFEFF/,''));}catch{toast(`${file.name} no es un JSON válido.`);continue;}
      try{
        if(Array.isArray(raw.generators)&&Array.isArray(raw.roomTemplates)){
          const result=await versions.importDoc(raw);
          toast(result.status==='sin-cambios'?`La versión ${result.version} ya estaba instalada.`:`Versión ${result.version} instalada: ya puedes generar cualquier seed.`);
          continue;
        }
        const data=normalizeMap(raw,'JSON IMPORTADO');
        // Los volcados con versión también sirven para comprobar el generador.
        if(raw.game?.version)await versions.importDoc(raw).catch(()=>{});
        cache.set(`import|${data.gameVersion||'JSON'}|${data.seed}`,data);
        await loadSeed(data.seed,{imported:data});
        toast(`JSON importado: seed ${data.seed}.`);
      }catch(e){toast(`No se pudo importar ${file.name}: ${e.message}`);}
    }
  }

  $('copyLink').addEventListener('click',async()=>{
    if(!currentMap)return;
    const target=currentMap.gameVersion?{version:currentMap.gameVersion,holiday:currentMap.holiday}:versions.current();
    const text=`${location.origin}${location.pathname}${routeFor(currentMap.seed,target)}`;
    try{await navigator.clipboard.writeText(text);toast('Enlace copiado.');}catch{toast(text);}
  });
  $('savePng').addEventListener('click',async e=>{
    const svgs=[...document.querySelectorAll('#mapScene .natural-svg')];
    if(!currentMap||!svgs.length)return;
    const button=e.currentTarget;button.disabled=true;
    try{
      await exportPng(svgs,{title:`SEED ${currentMap.seed}`,subtitle:[`SCP:SL ${shortVersion(currentMap.gameVersion)}`.trim(),currentMap.holiday!=='None'?versions.holidayLabel(currentMap.holiday):'',`${currentMap.rooms.length} salas`].filter(Boolean).join('  ·  '),filename:`scpsl-${currentMap.seed}-${currentMap.gameVersion||'json'}.png`});
      toast('Imagen guardada en tus descargas.');
    }catch(error){toast(`No se pudo crear la imagen: ${error.message}`);}
    button.disabled=false;
  });
  const randomSeed=()=>1+crypto.getRandomValues(new Uint32Array(1))[0]%2147483647;
  document.querySelectorAll('[data-random]').forEach(b=>b.addEventListener('click',()=>loadSeed(randomSeed())));

  // Inicio limpio; la entrada anterior con la seed permanece en el historial.
  function goHome({recordHistory=true}={}){
    closeSeedHistory();
    ++requestId; // invalida consultas de seeds iniciadas antes de salir
    currentMap=null;selectedIndex=-1;currentZone='all';viewMode='split';
    zoom=1;panX=0;panY=0;
    $('homeSeedInput').value='';
    $('viewerSeedInput').value='';
    $('homeStatus').textContent='';$('homeStatus').classList.remove('error');
    $('roomSearch').value='';
    $('topSeed').textContent='—';$('sideSeed').textContent='—';$('sideCount').textContent='—';
    $('topMeta').textContent='—';$('sourceLabel').textContent='LOCAL';$('sourceLabel').classList.remove('is-ok','is-warn','is-bad');
    $('mapSummary').textContent='ESPERANDO SEED';$('mapTitle').innerHTML='<strong>VISTA DE LAS TRES ZONAS</strong>';
    $('roomList').innerHTML='';$('roomDetail').innerHTML='<div class="detail-empty">SELECCIONA UNA HABITACIÓN PARA VER SUS DATOS.</div>';
    $('homeGenerate').disabled=false;$('homeGenerate').innerHTML='GENERAR MAPA <span>↗</span>';
    $('mapArea').innerHTML='<div class="empty-state"><div class="empty-box"><h2>ESPERANDO UNA SEED</h2><p>INTRODUCE UNA SEED PARA EMPEZAR.</p></div></div>';
    setPage('home');
    if(recordHistory && location.hash){
      history.pushState({page:'home'},'',`${location.pathname}${location.search}`);
    }
  }

  $('homeSeedForm').addEventListener('submit',e=>{e.preventDefault();loadSeed($('homeSeedInput').value);});
  $('viewerSeedForm').addEventListener('submit',e=>{e.preventDefault();loadSeed($('viewerSeedInput').value);});
  document.querySelectorAll('[data-seed]').forEach(b=>b.addEventListener('click',()=>loadSeed(b.dataset.seed)));
  $('brandHome').addEventListener('click',()=>goHome());
  $('navHome').addEventListener('click',()=>goHome());
  $('navViewer').addEventListener('click',()=>{setPage('viewer');if(!currentMap){$('mapArea').innerHTML='<div class="empty-state"><div class="empty-box"><div class="empty-symbol">⌕</div><h2>ESPERANDO UNA SEED</h2><p>Introduce una seed para empezar a explorar el mapa.</p></div></div>';}});
  $('zoneSideList').addEventListener('click',e=>{const b=e.target.closest('[data-zone]');if(!b)return;currentZone=b.dataset.zone;viewMode='split';resetCamera();render();});
  $('viewMode').addEventListener('change', e=>{viewMode=e.target.value; if(viewMode!=='split')currentZone='all';resetCamera();render();});
  $('pairFirst').addEventListener('change',e=>{if(e.target.value===$('pairSecond').value){$('pairSecond').value=VISIBLE_ZONES.find(z=>z!==e.target.value);}renderMap();});
  $('pairSecond').addEventListener('change',e=>{if(e.target.value===$('pairFirst').value){$('pairFirst').value=VISIBLE_ZONES.find(z=>z!==e.target.value);}renderMap();});
  $('showCoords').addEventListener('change',renderMap);
  $('showNames').addEventListener('change',renderMap);
  $('showExtraNames').addEventListener('change',renderMap);

  $('zoneTabs').addEventListener('click',e=>{const b=e.target.closest('[data-zone]');if(!b)return;currentZone=b.dataset.zone;viewMode='split';resetCamera();render();});
  $('roomSearch').addEventListener('input',()=>{renderSidebar();highlightSearch();});
  $('showConnectorMarks').addEventListener('change',renderMap);
  $('roomList').addEventListener('click',e=>{const b=e.target.closest('[data-room]');if(!b)return;selectedIndex=Number(b.dataset.room);render();focusRoom(selectedIndex);});
  $('mapArea').addEventListener('click',e=>{if(didDragMap){didDragMap=false;return;}const g=e.target.closest('[data-room]');if(!g)return;selectedIndex=Number(g.dataset.room);render();});
  $('mapArea').addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-room]')){e.preventDefault();selectedIndex=Number(e.target.dataset.room);render();}});
  $('zoomIn').addEventListener('click',()=>zoomAt(1.18));
  $('zoomOut').addEventListener('click',()=>zoomAt(1/1.18));
  $('zoomReset').addEventListener('click',resetCamera);
  $('mapArea').addEventListener('wheel',e=>{
    if(!currentMap)return;
    e.preventDefault();
    zoomAt(e.deltaY<0?1.12:1/1.12,e.clientX,e.clientY);
  },{passive:false});
  const touches=new Map();
  // Pan real sobre el mapa. No scroll de la página ni del panel lateral.
  $('mapArea').addEventListener('pointerdown',e=>{
    if(e.button!==0 || !currentMap || e.target.closest('[data-turn-zone]'))return;
    touches.set(e.pointerId,e);
    isDraggingMap=touches.size===1;didDragMap=touches.size>1;
    dragStartX=e.clientX;dragStartY=e.clientY;
    dragStartLeft=panX;dragStartTop=panY;
    $('mapArea').classList.add('dragging');
  });
  window.addEventListener('pointermove',e=>{
    if(touches.has(e.pointerId)&&touches.size===2){
      const spread=()=>{const [a,b]=[...touches.values()];return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)||1;};
      const before=spread();touches.set(e.pointerId,e);
      const [a,b]=[...touches.values()];
      zoomAt(spread()/before,(a.clientX+b.clientX)/2,(a.clientY+b.clientY)/2);
      return;
    }
    if(!isDraggingMap)return;
    const dx=e.clientX-dragStartX,dy=e.clientY-dragStartY;
    if(Math.abs(dx)+Math.abs(dy)>4)didDragMap=true;
    panX=dragStartLeft+dx;panY=dragStartTop+dy;
    applyMapTransform();
  });
  const finishPan=e=>{touches.delete(e.pointerId);isDraggingMap=false;$('mapArea').classList.remove('dragging');};
  window.addEventListener('pointerup',finishPan);
  window.addEventListener('pointercancel',finishPan);

  $('importButton').addEventListener('click',()=>$('fileInput').click());
  $('fileInput').addEventListener('change',e=>{importJsonFiles([...(e.target.files||[])]).finally(()=>{e.target.value='';});});
  document.addEventListener('dragenter',e=>{e.preventDefault();dragDepth++;$('fileDrop').classList.add('show');});
  document.addEventListener('dragover',e=>e.preventDefault());
  document.addEventListener('dragleave',e=>{e.preventDefault();dragDepth=Math.max(0,dragDepth-1);if(!dragDepth)$('fileDrop').classList.remove('show');});
  document.addEventListener('drop',e=>{e.preventDefault();dragDepth=0;$('fileDrop').classList.remove('show');const files=[...(e.dataTransfer?.files||[])].filter(f=>f.name.toLowerCase().endsWith('.json')||f.type==='application/json');if(files.length)importJsonFiles(files);else toast('Suelta un archivo JSON.');});
  window.addEventListener('keydown',e=>{
    if(['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)||e.ctrlKey||e.metaKey||e.altKey)return;
    const order=VISIBLE_ZONES;
    if(e.key.toLowerCase()==='q'||e.key.toLowerCase()==='e'){
      e.preventDefault();
      const dir=e.key.toLowerCase()==='e'?1:-1;
      const idx=currentZone==='all'?(dir>0?-1:0):order.indexOf(currentZone);
      currentZone=order[(idx+dir+order.length)%order.length];
      resetCamera();if(currentMap)render();
    } else if(e.key.toLowerCase()==='r'){
      resetCamera();if(currentMap)render();
    }
  });
  let routeCheckScheduled=false;
  function syncRoute(){
    if(routeCheckScheduled)return;
    routeCheckScheduled=true;
    queueMicrotask(()=>{
      routeCheckScheduled=false;
      const route=parseRoute();
      if(route){
        if(!currentMap||String(currentMap.seed)!==route.seed||(route.version&&currentMap.gameVersion!==route.version)||currentMap.holiday!==route.holiday)openRoute(route);
        else setPage('viewer');
      }else if(!$('homePage').classList.contains('hidden') && currentMap===null){
        // Ya estamos en inicio.
      }else{
        goHome({recordHistory:false});
      }
    });
  }
  window.addEventListener('hashchange',syncRoute);
  window.addEventListener('popstate',syncRoute);
  scheduleHomeFit();
  const initialRoute=parseRoute();
  if(initialRoute)openRoute(initialRoute);
})();
