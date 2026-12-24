// "Dónde hacer mi base", lo que corre en el worker (tiles.mjs, 'baseCells' y 'baseSpots'): lee
// los biomas en una cuadrícula y, con los lugares que da core/tools, afina cada punto. Quién
// decide qué parte toca es base-search.mjs. Corre igual en Node (base-search.test.mjs).

import { BASE_CELL, LAND_BIT, findBaseSpots, keepWide } from '../../../core/tools/index.mjs';
import { biomeSpot } from './biome-scan.mjs';
import { SURFACE_Y } from './biomes.mjs';

/** Lado y detalle de lo que se mira para no dejar la base en el agua. */
const LAND_SIDE = 96;
const LAND_SCALE = 4;

/** Biomas de un rectángulo de cuadros de BASE_CELL. */
function cellBiomes(gen, { x0, z0, x1, z1 }, y, old) {
  const w = x1 - x0 + 1;
  const h = z1 - z0 + 1;
  if (!old) return gen.biomes({ scale: BASE_CELL, x: x0, z: z0, w, h, y });
  // El motor no los da a esa escala: se lee al doble de detalle y se toma uno sí y uno no.
  const fine = gen.biomes({ scale: BASE_CELL / 2, x: x0 * 2, z: z0 * 2, w: w * 2, h: h * 2, y });
  return Int32Array.from({ length: w * h }, (_, k) => fine[Math.floor(k / w) * 4 * w + (k % w) * 2]);
}

/**
 * @param {{ biomes: Function }} gen
 * @param {{ rect: { x0: number, z0: number, x1: number, z1: number }, layers: { ids: Set<number>, y: number, bit: number }[], water: Uint8Array, old?: boolean }} args
 *   rect: en cuadros, con los bordes. layers: los biomas pedidos y a qué altura se lee cada uno.
 *   water: 1 en los ids de mares y ríos. old: generación anterior a la 1.18
 * @returns {Uint8Array}  los bits de cada cuadro (Grid en core/tools/base-spots.mjs)
 */
export function baseCells(gen, { rect, layers, water, old = false }) {
  const mask = new Uint8Array((rect.x1 - rect.x0 + 1) * (rect.z1 - rect.z0 + 1));
  for (const y of new Set([SURFACE_Y, ...layers.map((l) => l.y)])) {
    const ids = cellBiomes(gen, rect, y, old);
    const here = layers.filter((l) => l.y === y);
    for (let k = 0; k < mask.length; k++) {
      if (y === SURFACE_Y && !water[ids[k]]) mask[k] |= LAND_BIT;
      for (const l of here) if (l.ids.has(ids[k])) mask[k] |= l.bit;
    }
  }
  return mask;
}

/** El punto en tierra más cercano, sin quedar en la pura orilla si se puede. */
function onLand(gen, water, p) {
  const n = LAND_SIDE / LAND_SCALE;
  const x0 = Math.floor((p.x - LAND_SIDE / 2) / LAND_SCALE);
  const z0 = Math.floor((p.z - LAND_SIDE / 2) / LAND_SCALE);
  const ids = gen.biomes({ scale: LAND_SCALE, x: x0, z: z0, w: n, h: n, y: SURFACE_Y });
  const land = (i, j) => i < 0 || j < 0 || i >= n || j >= n || !water[ids[j * n + i]];
  let best = null;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      if (!land(i, j)) continue;
      const x = (x0 + i) * LAND_SCALE + LAND_SCALE / 2;
      const z = (z0 + j) * LAND_SCALE + LAND_SCALE / 2;
      const edge = land(i - 1, j) && land(i + 1, j) && land(i, j - 1) && land(i, j + 1) ? 0 : LAND_SIDE;
      const d = Math.hypot(x - p.x, z - p.z) + edge;
      if (!best || d < best.d) best = { x, z, d };
    }
  }
  return best ? { x: best.x, z: best.z } : { x: p.x, z: p.z };
}

/**
 * Los lugares (findBaseSpots) con cada punto afinado: la base en tierra y, de cada bioma, el
 * bloque más cercano.
 * @param {{ biomes: Function, biomeAt: Function }} gen
 * @param {Parameters<typeof findBaseSpots>[0] & { water: Uint8Array }} args
 *   de cada bioma en `wishes`, además de su bit, sus ids, la altura a la que se lee y, si solo
 *   cuentan sus manchas grandes, `wide`: de cuántos cuadros de ancho
 * @returns {ReturnType<typeof findBaseSpots> & { spots: { biome: number }[] }}
 */
export function baseSpots(gen, { water, ...args }) {
  const grid = args.wishes.reduce((g, wish) => (wish.wide ? keepWide(g, wish.bit, wish.wide) : g), args.grid);
  const found = findBaseSpots({ ...args, grid });
  const { wishes, origin, near } = args;
  const spots = found.spots.map((spot) => {
    const p = onLand(gen, water, spot);
    return {
      ...p,
      distance: Math.hypot(p.x - origin.x, p.z - origin.z),
      biome: gen.biomeAt(p.x, p.z, SURFACE_Y),
      near: spot.near.map((q, i) => {
        if (!q) return null;
        const { ids, y } = wishes[i];
        const at = ids ? biomeSpot(gen, { id: ids, y, near: q, origin: p }) : q;
        // `met` es lo que decidió la búsqueda: afinar un punto unos bloques no la cambia.
        return { x: at.x, z: at.z, index: q.index, distance: Math.hypot(at.x - p.x, at.z - p.z), met: q.distance <= near };
      }),
    };
  });
  return { ...found, spots };
}
