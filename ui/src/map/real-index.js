// De dónde saca la ventana el mapa real de un mundo: su índice, que se lee una vez, y sus cuadros
// comprimidos. Pintarlos es cosa del worker (real-tiles.mjs).

import { atlas } from '../api/atlas.js';
import { LruCache } from './tile-cache.mjs';

/** Índices que se recuerdan: el del mundo abierto y los de las miniaturas. */
const indexes = new LruCache(12);

/**
 * El índice de un mapa real, o null si sus datos no están completos en este dispositivo. Eso no se
 * recuerda: pueden llegar después, con la sincronización.
 * @param {string} mapId
 * @returns {Promise<import('../../../core/api/contract.mjs').RealMapIndex|null>}
 */
export function realMapIndex(mapId) {
  const known = indexes.get(mapId);
  if (known) return known;
  const asked = atlas.realMaps.index(mapId);
  indexes.set(mapId, asked);
  const forget = () => {
    if (indexes.peek(mapId) === asked) indexes.delete(mapId);
  };
  asked.then((index) => index || forget(), forget);
  return asked;
}

/** Los bytes comprimidos de un cuadro, o null si ahí no hay nada. */
export const readRealTile = (mapId, { dim, level, tx, tz }) => atlas.realMaps.tile(mapId, { dim, level, tx, tz });
