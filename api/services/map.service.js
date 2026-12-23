import { generateFromTemplate } from '../engine/generator.js';
import { defaultVersion, getEntry, nameOf, onChange } from './template-store.js';

// Cache FIFO en memoria para evitar regenerar seeds repetidas.
const mapCache = new Map();
const MAX_CACHE_ENTRIES = 100;
onChange(() => mapCache.clear());

// En una compilación de la 15.0 las salas de superficie guardan números antiguos del enum
// (Gate A figura como Hcz953). El nombre del prefab sí es fiable.
const SURFACE_PREFABS = {
  SZ_GATE_A: 'SzGateA', SZ_GATE_B: 'SzGateB', SZ_CASSIE_ROOM: 'SzCassie', SZ_GARAGE: 'SzGarage'
};
function roomType(room) {
  const prefab = String(room.prefabName || '').replace(/\s*\(Clone\)|\s+(Christmas|Halloween)$/g, '').trim();
  return SURFACE_PREFABS[prefab] || nameOf(room.name) || prefab || 'Unnamed';
}

function makeViewerPayload(generated) {
  // Cada connectorInstance es una abertura real del prefab ya transformada
  // a coordenadas del mundo por el generador (posición + rotación de la room).
  const rooms = generated.rooms.map(room => ({
    id: room.id,
    type: roomType(room),
    prefabName: room.prefabName || '',
    duplicateId: Number.isInteger(room.duplicateId) ? room.duplicateId : null,
    zone: nameOf(room.zone) || '',
    shape: nameOf(room.shape) || room.render?.shape || 'Undefined',
    x: Number(room.position?.x ?? 0),
    y: Number(room.position?.y ?? 0),
    z: Number(room.position?.z ?? 0),
    rotY: Number(room.rotationY ?? 0),
    connectors: (room.connectorInstances ?? [])
      .filter(connector => connector.worldPosition && [
        connector.worldPosition.x,
        connector.worldPosition.y,
        connector.worldPosition.z
      ].every(value => Number.isFinite(Number(value))))
      .map(connector => ({
        index: Number(connector.index),
        x: Number(connector.worldPosition.x),
        y: Number(connector.worldPosition.y),
        z: Number(connector.worldPosition.z),
        direction: connector.direction || '',
        connectedRoomIds: [...(connector.connectedRoomIds ?? [])]
      })),
    connectedRoomIds: [...(room.connectedRoomIds ?? [])]
  }));

  // Estos edges enlazan los índices de conectores exactos de dos rooms.
  // No se deben sustituir por vecinos de cuadrícula ni por líneas entre centros.
  const connectorAdjacency = (generated.connectorAdjacency ?? []).map(edge => ({
    from: edge.from,
    to: edge.to,
    fromConnectorIndex: Number(edge.fromConnectorIndex),
    toConnectorIndex: Number(edge.toConnectorIndex),
    distance: Number(edge.distance),
    kind: edge.kind || 'connector'
  }));

  return {
    seed: generated.seed,
    source: 'SCP-SL Local Generator',
    gameVersion: generated.source?.gameVersion ?? 'unknown',
    buildType: generated.source?.buildType ?? 'unknown',
    holiday: generated.holiday?.name ?? 'None',
    layouts: Object.fromEntries((generated.atlasSelections ?? []).map(a => [nameOf(a.zone), a.atlasName])),
    generatedAt: new Date().toISOString(),
    rooms,
    connectorAdjacency,
    diagnostics: generated.diagnostics ?? {
      roomCount: rooms.length,
      connectorCount: rooms.reduce((sum, room) => sum + room.connectors.length, 0),
      connectorAdjacencyCount: connectorAdjacency.length
    }
  };
}

export function getMapBySeed(seed, { version = defaultVersion(), holiday = 'None' } = {}) {
  const entry = getEntry(version);
  if (!entry) {
    const error = new Error(`No hay plantillas instaladas para la versión ${version}.`);
    error.status = 404;
    throw error;
  }
  const key = `${version}|${holiday}|${seed}`;
  let payload = mapCache.get(key);
  if (!payload) {
    payload = makeViewerPayload(generateFromTemplate(entry.template, seed, { holiday }));
    mapCache.set(key, payload);
    if (mapCache.size > MAX_CACHE_ENTRIES) mapCache.delete(mapCache.keys().next().value);
  }
  return payload;
}
