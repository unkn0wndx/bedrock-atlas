// Dónde viven los datos de los mapas reales en cada dispositivo. Cada plataforma trae su almacén; lo que se
// hace con él es igual en todas y está aquí.

import { cleanIndex, findTile, isRealMapId, partsOf } from './format.mjs';

/**
 * @typedef {object} RealMapStore   Los archivos de cada mapa, por número: el 0 es el índice (JSON) y de 1 en adelante, los datos.
 * @property {() => Promise<string[]>} list   Los ids de los que tienen carpeta, aunque les falten archivos.
 * @property {(id: string) => Promise<number[]>} files                 Qué archivos hay de uno; [] si no hay nada.
 * @property {(id: string, n: number) => Promise<Uint8Array|null>} read
 * @property {(id: string, n: number, offset: number, length: number) => Promise<Uint8Array|null>} readPiece
 * @property {(id: string, n: number, bytes: Uint8Array) => Promise<void>} write   Completo o nada: un corte no deja un archivo a medias.
 * @property {(id: string) => Promise<void>} remove
 */

export const encodeIndex = (index) => new TextEncoder().encode(JSON.stringify(index));

/** @param {Uint8Array} bytes */
export function decodeIndex(bytes) {
  let value = null;
  try {
    value = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    // cleanIndex() dice que está dañado
  }
  return cleanIndex(value);
}

/**
 * El índice de un mapa, o null si aquí no están todos sus archivos.
 * @param {RealMapStore} store
 * @param {string} id
 */
export async function readMapIndex(store, id) {
  if (!isRealMapId(id)) return null;
  const files = new Set(await store.files(id));
  const bytes = files.has(0) ? await store.read(id, 0) : null;
  if (!bytes) return null;
  const index = decodeIndex(bytes);
  if (index.id !== id) return null;
  for (let n = partsOf(index); n > 0; n--) if (!files.has(n)) return null;
  return index;
}

/**
 * Un cuadro comprimido, o null si ahí no hay nada.
 * @param {RealMapStore} store
 * @param {import('../api/contract.mjs').RealMapIndex} index
 * @param {{ dim: string, level: string, tx: number, tz: number }} tile
 */
export async function readMapTile(store, index, tile) {
  const place = findTile(index, tile);
  if (!place) return null;
  const bytes = await store.readPiece(index.id, place.part, place.offset, place.length);
  return bytes?.length === place.length ? bytes : null;
}

/** Un almacén en memoria, para las pruebas. @returns {RealMapStore} */
export function createMemoryStore() {
  /** @type {Map<string, Map<number, Uint8Array>>} */
  const maps = new Map();
  return {
    list: async () => [...maps.keys()],
    files: async (id) => [...(maps.get(id)?.keys() ?? [])].sort((a, b) => a - b),
    read: async (id, n) => maps.get(id)?.get(n)?.slice() ?? null,
    readPiece: async (id, n, offset, length) => maps.get(id)?.get(n)?.slice(offset, offset + length) ?? null,
    write: async (id, n, bytes) => {
      if (!maps.has(id)) maps.set(id, new Map());
      maps.get(id)?.set(n, bytes.slice());
    },
    remove: async (id) => void maps.delete(id),
  };
}
