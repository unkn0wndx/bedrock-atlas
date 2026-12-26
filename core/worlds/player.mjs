// Dónde se quedó el jugador en un mundo de la PC. Sin dependencias de plataforma: recibe los bytes que el
// juego guarda en la base del mundo con la llave `~local_player`.
//
// Es NBT little-endian sin la cabecera de level.dat. De ahí salen (visto en mundos de la 1.21.120 a la
// 1.21.132):
// - Pos: X, Y y Z con decimales. La Y es la de los ojos, 1.62 arriba de los pies;
// - DimensionId: 0 la superficie, 1 el Nether, 2 el End;
// - SpawnBlockPositionX/Y/Z y SpawnDimension: la cama o el nexo de reaparición. Sin uno, traen el entero
//   más chico que hay y la dimensión 3. Un mundo recién hecho puede no traerlos.
// No hay dónde moriste ni tus portales.

import { MAX_COORDINATE } from '../tools/coords.mjs';
import { t } from '../i18n/index.mjs';
import { parseNbt } from './leveldat.mjs';

/** La llave del jugador de esta PC en la base del mundo. */
export const LOCAL_PLAYER_KEY = '~local_player';

const DIMS = ['overworld', 'nether', 'end'];
const EYES = 1.62;

const inWorld = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= MAX_COORDINATE;

/** Un bloque de una dimensión, o null si algo no se entiende. */
function place(dimension, x, y, z) {
  const dim = DIMS[dimension];
  return dim && [x, y, z].every(inWorld) ? { dim, x: Math.floor(x), y: Math.floor(y), z: Math.floor(z) } : null;
}

/**
 * @param {Uint8Array} bytes
 * @returns {{ dim: 'overworld'|'nether'|'end', x: number, y: number, z: number, bed: { dim: 'overworld'|'nether'|'end', x: number, y: number, z: number }|null }}
 */
export function readPlayer(bytes) {
  /** @type {Record<string, any>} */
  let data = {};
  try {
    data = parseNbt(bytes);
  } catch {
    // dañado o de un formato que no se conoce: se dice abajo
  }
  const [x, y, z] = Array.isArray(data.Pos) ? data.Pos : [];
  const here = place(data.DimensionId, x, y - EYES + 0.001, z); // la Y guardada es un float: 103.6200103
  if (!here) throw new Error(t('No se entendió dónde te quedaste en este mundo.'));
  const bed =
    place(data.SpawnDimension, data.SpawnBlockPositionX, data.SpawnBlockPositionY, data.SpawnBlockPositionZ) ?? place(data.SpawnDimension, data.SpawnX, data.SpawnY, data.SpawnZ);
  return { ...here, bed };
}
