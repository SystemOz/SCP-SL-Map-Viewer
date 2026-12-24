// Convierte un mapa generado en los datos que dibuja la web. Sin dependencias de Node: también corre en el navegador.
export const nameOf = value => (value && typeof value === 'object' ? value.name : value);

// En una compilación de la 15.0 las salas de superficie guardan números antiguos del enum
// (Gate A figura como Hcz953). El nombre del prefab sí es fiable.
const SURFACE_PREFABS = {
  SZ_GATE_A: 'SzGateA', SZ_GATE_B: 'SzGateB', SZ_CASSIE_ROOM: 'SzCassie', SZ_GARAGE: 'SzGarage'
};
function roomType(room) {
  const prefab = String(room.prefabName || '').replace(/\s*\(Clone\)|\s+(Christmas|Halloween)$/g, '').trim();
  return SURFACE_PREFABS[prefab] || nameOf(room.name) || prefab || 'Unnamed';
}

export function makeViewerPayload(generated) {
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
    source: 'SCP-SL Map Viewer',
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
