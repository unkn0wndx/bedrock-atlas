// Chunks de slimes de un área, recordados por regiones de 32×32 chunks. La capa se dibuja en
// cada cuadro mientras se arrastra el mapa y calcular cada chunk (core/tools/slime.mjs) es
// lento: a 2 bloques por pixel son más de 20 000. Son los mismos en todos los mundos de Bedrock,
// así que basta un solo recuerdo para toda la app.

import { isSlimeChunk } from '../../../core/tools/slime.mjs';
import { LruCache } from './tile-cache.mjs';

/** Lado de una región, en chunks. */
export const REGION_CHUNKS = 32;
/** Regiones que se recuerdan (unos 200 bytes cada una). En una pantalla 4K se ven unas 160. */
export const SLIME_REGIONS = 512;

/**
 * @param {{ regions?: number, isSlime?: (cx: number, cz: number) => boolean }} [opts]
 */
export function createSlimeChunks({ regions = SLIME_REGIONS, isSlime = isSlimeChunk } = {}) {
  /** @type {LruCache} región → posiciones (z·32 + x) de sus chunks de slimes */
  const cache = new LruCache(regions);

  function region(rx, rz) {
    const key = `${rx},${rz}`;
    let list = cache.get(key);
    if (!list) {
      const found = [];
      for (let i = 0; i < REGION_CHUNKS * REGION_CHUNKS; i++) {
        if (isSlime(rx * REGION_CHUNKS + (i % REGION_CHUNKS), rz * REGION_CHUNKS + (i >> 5))) found.push(i);
      }
      list = Uint16Array.from(found);
      cache.set(key, list);
    }
    return list;
  }

  return {
    get size() {
      return cache.size;
    },
    /**
     * Llama fn(cx, cz) con cada chunk de slimes que toca el área (en bloques).
     * @param {import('./view.mjs').Rect} rect
     * @param {(cx: number, cz: number) => void} fn
     */
    forEachIn(rect, fn) {
      const cx0 = Math.floor(rect.x0 / 16);
      const cz0 = Math.floor(rect.z0 / 16);
      const cx1 = Math.floor(rect.x1 / 16);
      const cz1 = Math.floor(rect.z1 / 16);
      for (let rx = Math.floor(cx0 / REGION_CHUNKS); rx * REGION_CHUNKS <= cx1; rx++) {
        for (let rz = Math.floor(cz0 / REGION_CHUNKS); rz * REGION_CHUNKS <= cz1; rz++) {
          for (const i of region(rx, rz)) {
            const cx = rx * REGION_CHUNKS + (i % REGION_CHUNKS);
            const cz = rz * REGION_CHUNKS + (i >> 5);
            if (cx >= cx0 && cx <= cx1 && cz >= cz0 && cz <= cz1) fn(cx, cz);
          }
        }
      }
    },
  };
}
