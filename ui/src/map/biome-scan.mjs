// Dónde hay un bioma, leído del motor por celdas de PATCH_CELL bloques. Lo llama el worker
// (tiles.mjs, 'biomeCells' y 'biomeSpot'); quién decide qué anillo toca es nearest-search.mjs.
// Corre igual en Node (se prueba con el motor en nearest-search.test.mjs).

/** Bloques por lado de una celda de la búsqueda. */
export const PATCH_CELL = 64;
/** Escalas del motor para mirar una celda: de cerca, 16 puntos por celda; de lejos, uno. */
const FINE = 16;
const COARSE = 64;
/** Lado, en bloques, de lo que se mira a 1:4 alrededor de un punto para afinarlo. */
const SPOT_SIDE = 192;
const SPOT_SCALE = 4;

/**
 * Celdas de un rectángulo donde está el bioma.
 * @param {{ biomes: Function }} gen
 * @param {{ id: number, y: number, rect: { x0: number, z0: number, x1: number, z1: number }, fine: boolean, origin: { x: number, z: number } }} args
 *   rect: en celdas, con los bordes incluidos. origin: desde dónde se busca.
 * @returns {Int32Array}  de a cuatro: cx, cz y el bloque de la celda más cercano al origen de
 *   los que se miraron (x, z)
 */
export function biomeCells(gen, { id, y, rect, fine, origin }) {
  const scale = fine ? FINE : COARSE;
  const per = PATCH_CELL / scale;
  const w = (rect.x1 - rect.x0 + 1) * per;
  const h = (rect.z1 - rect.z0 + 1) * per;
  if (w <= 0 || h <= 0) return new Int32Array(0);
  const ids = gen.biomes({ scale, x: rect.x0 * per, z: rect.z0 * per, w, h, y });
  const out = [];
  for (let cz = rect.z0; cz <= rect.z1; cz++) {
    for (let cx = rect.x0; cx <= rect.x1; cx++) {
      let best = null;
      for (let j = 0; j < per; j++) {
        for (let i = 0; i < per; i++) {
          const col = (cx - rect.x0) * per + i;
          const row = (cz - rect.z0) * per + j;
          if (ids[row * w + col] !== id) continue;
          // El motor mira más o menos el centro de cada cuadro.
          const x = (cx * per + i) * scale + scale / 2;
          const z = (cz * per + j) * scale + scale / 2;
          const d = (x - origin.x) ** 2 + (z - origin.z) ** 2;
          if (!best || d < best.d) best = { x, z, d };
        }
      }
      if (best) out.push(cx, cz, best.x, best.z);
    }
  }
  return Int32Array.from(out);
}

/**
 * El punto del bioma más cercano al origen, mirando de cerca alrededor de uno que ya se
 * encontró. Prefiere un punto con el mismo bioma alrededor: en la pura orilla el juego puede
 * mostrar el vecino.
 * @param {{ biomes: Function, biomeAt: Function }} gen
 * @param {{ id: number|Set<number>, y: number, near: { x: number, z: number }, origin: { x: number, z: number } }} args
 *   id: con varios, sirve cualquiera ("Mar" son todos los océanos)
 * @returns {{ x: number, z: number }}
 */
export function biomeSpot(gen, { id, y, near, origin }) {
  const wanted = (v) => (typeof id === 'number' ? v === id : id.has(v));
  const half = SPOT_SIDE / 2;
  if (Math.abs(origin.x - near.x) <= half && Math.abs(origin.z - near.z) <= half && wanted(gen.biomeAt(origin.x, origin.z, y))) {
    return { x: origin.x, z: origin.z };
  }
  const n = SPOT_SIDE / SPOT_SCALE;
  const x0 = Math.floor((near.x - half) / SPOT_SCALE);
  const z0 = Math.floor((near.z - half) / SPOT_SCALE);
  const ids = gen.biomes({ scale: SPOT_SCALE, x: x0, z: z0, w: n, h: n, y });
  const is = (i, j) => i >= 0 && j >= 0 && i < n && j < n && wanted(ids[j * n + i]);
  const inside = (i, j) => is(i - 1, j) && is(i + 1, j) && is(i, j - 1) && is(i, j + 1);
  const spots = [];
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      if (!is(i, j)) continue;
      const x = (x0 + i) * SPOT_SCALE + SPOT_SCALE / 2;
      const z = (z0 + j) * SPOT_SCALE + SPOT_SCALE / 2;
      spots.push({ x, z, edge: inside(i, j) ? 0 : 1, d: (x - origin.x) ** 2 + (z - origin.z) ** 2 });
    }
  }
  spots.sort((a, b) => a.edge - b.edge || a.d - b.d);
  for (const s of spots) if (wanted(gen.biomeAt(s.x, s.z, y))) return { x: s.x, z: s.z };
  return { x: near.x, z: near.z };
}
