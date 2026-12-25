// Mundos que ya estaban agregados y que en esta PC resultaron estar hechos a mano: cuándo se ofrece su mapa real.
// La respuesta «Está bien así» se queda en este dispositivo.

import { readStorage, writeStorage } from '../map/storage.js';
import { sameFolder } from './real-map-copies.mjs';

const FINE_KEY = 'atlas.real-map-fine';

/** Los mundos que ya no se preguntan. @returns {string[]} */
export function readFineWorlds() {
  try {
    const ids = JSON.parse(readStorage(FINE_KEY) ?? '[]');
    return Array.isArray(ids) ? ids : [];
  } catch {
    return [];
  }
}

/** No volver a preguntar por este mundo. @returns {string[]} */
export function saveFineWorld(worldId) {
  const ids = [...new Set([...readFineWorlds(), worldId])];
  writeStorage(FINE_KEY, JSON.stringify(ids));
  return ids;
}

/**
 * ¿La carpeta de este mundo dice que está hecho a mano, y nadie lo ha marcado así ni le ha puesto mapa real?
 * @param {import('../../../../core/api/contract.mjs').World} world
 * @param {import('../../../../core/api/contract.mjs').DetectedWorld[]|null} detected  null mientras se buscan
 * @param {string[]} fine  readFineWorlds()
 */
export function offersRealMap(world, detected, fine) {
  if (world.isCustomMap || world.realMap || fine.includes(world.id)) return false;
  return Boolean(detected?.some((d) => d.isCustomMap && !d.error && sameFolder(d.sourceFolder, world.sourceFolder)));
}
