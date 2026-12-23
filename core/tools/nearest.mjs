// Buscar lo más cercano por área creciente: anillos cuadrados alrededor de un punto y, para los
// biomas, las manchas que forman las celdas encontradas. No sabe del motor ni de tus marcas:
// quién llena los anillos está en ui/src/map/nearest-search.mjs. Ver docs/tools.md.

/**
 * @typedef {{ x: number, z: number }} Point
 * @typedef {{ x0: number, z0: number, x1: number, z1: number }} Rect  con los bordes incluidos
 * @typedef {{ cx: number, cz: number, x: number, z: number, distance: number }} Cell
 *   Una celda donde está lo que se busca: su lugar en la cuadrícula y el punto de ella más
 *   cercano al origen, con su distancia.
 */

/**
 * El anillo cuadrado de lo que está a más de `inner` y a `outer` o menos del centro (en X o en
 * Z), en rectángulos que no se enciman. Con `inner` negativo, el cuadrado completo.
 * Al terminar un anillo ya se vio todo lo que está a `outer` o menos en línea recta.
 * @param {Point} center
 * @param {number} inner
 * @param {number} outer
 * @returns {Rect[]}
 */
export function squareRing({ x, z }, inner, outer) {
  if (inner < 0) return outer < 0 ? [] : [{ x0: x - outer, z0: z - outer, x1: x + outer, z1: z + outer }];
  if (outer <= inner) return [];
  return [
    { x0: x - outer, z0: z - outer, x1: x + outer, z1: z - inner - 1 },
    { x0: x - outer, z0: z + inner + 1, x1: x + outer, z1: z + outer },
    { x0: x - outer, z0: z - inner, x1: x - inner - 1, z1: z + inner },
    { x0: x + inner + 1, z0: z - inner, x1: x + outer, z1: z + inner },
  ];
}

/**
 * Orden de "lo más cercano": por distancia y, si empatan, siempre el mismo (el de más al norte
 * y después el de más al oeste), para que "Siguiente" no cambie de lugar entre búsquedas.
 */
export function compareNear(a, b) {
  return a.distance - b.distance || a.z - b.z || a.x - b.x;
}

/** Llave de una celda de la cuadrícula: un número, que es más rápido que un texto. */
export const cellKey = (cx, cz) => (cx + 0x100000) * 0x200000 + (cz + 0x100000);

/**
 * Manchas que forman las celdas y que todavía no se han dado, de la más cercana a la más lejana.
 * Dos celdas son de la misma mancha si están a `gap` celdas o menos: así un río o una orilla
 * que la cuadrícula parte en pedazos cuenta una sola vez.
 * @param {Iterable<Cell>} cells
 * @param {{ reach: number, taken?: Set<number>, gap?: number }} opts
 *   reach: hasta qué distancia ya se vio todo; una mancha más lejana espera al siguiente anillo
 *   (puede haber otra más cerca). taken: celdas (cellKey) de las manchas que ya se dieron.
 * @returns {Cell[]}  la celda más cercana de cada mancha
 */
export function nearestPatches(cells, { reach, taken = new Set(), gap = 2 }) {
  const byKey = new Map();
  for (const c of cells) byKey.set(cellKey(c.cx, c.cz), c);
  const seen = new Set();
  const out = [];
  for (const [key, start] of byKey) {
    if (seen.has(key)) continue;
    seen.add(key);
    let best = start;
    let known = taken.has(key);
    const pending = [start];
    while (pending.length) {
      const c = pending.pop();
      if (compareNear(c, best) < 0) best = c;
      for (let dz = -gap; dz <= gap; dz++) {
        for (let dx = -gap; dx <= gap; dx++) {
          const k = cellKey(c.cx + dx, c.cz + dz);
          const next = byKey.get(k);
          if (!next || seen.has(k)) continue;
          seen.add(k);
          if (taken.has(k)) known = true;
          pending.push(next);
        }
      }
    }
    if (!known && best.distance <= reach) out.push(best);
  }
  return out.sort(compareNear);
}
