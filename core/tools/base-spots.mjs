// "Dónde hacer mi base": en qué lugares queda cerca todo lo que se pidió. No sabe del motor ni de
// tus marcas: recibe lo que hay alrededor (una cuadrícula de biomas y los puntos de cada tipo de
// estructura) y da los lugares. Quién lo llena: ui/src/map/base-search.mjs. Ver docs/tools.md.
//
// Un lugar cumple si cada cosa queda a `near` bloques o menos, en línea recta y sin contar la
// altura. En cada zona que cumple se da el punto más céntrico: el que tiene más cerca a la cosa
// que le queda más lejos. No dice nada del terreno.

import { compareNear } from './nearest.mjs';

/** Bloques por lado de cada cuadro de la cuadrícula. */
export const BASE_CELL = 32;
/** Bit de la cuadrícula: ahí se puede construir (no es mar ni río). Los demás, uno por bioma pedido. */
export const LAND_BIT = 1;

/** Con pocos puntos es más rápido compararlos todos que ordenarlos en una rejilla. */
const FEW_POINTS = 48;
/** Si ningún lugar cumple: algo que queda a más de esto × `near` de más ya es "lejos", sin importar cuánto. */
const FAR_TIMES = 4;

/**
 * @typedef {{ x: number, z: number }} Point
 * @typedef {{ cx0: number, cz0: number, w: number, h: number, mask: Uint8Array }} Grid
 *   en cuadros de BASE_CELL: la esquina, el tamaño y los bits de cada uno, por renglones
 * @typedef {{ points: Point[] } | { bit: number }} Wish  una estructura (sus puntos) o un bioma (su bit)
 * @typedef {Point & { distance: number, index: number }} Near  index: cuál de los puntos es; −1 en un bioma
 * @typedef {Point & { distance: number, near: (Near|null)[] }} BaseSpot
 *   distance: hasta el punto de partida. near: lo más cercano de cada cosa, en el orden pedido;
 *   null si no hay en toda la cuadrícula
 */

/** El centro de un cuadro, en bloques. */
export const cellCenter = (c) => c * BASE_CELL + BASE_CELL / 2;

/**
 * De cada cuadro, la distancia en bloques al más cercano con ese bit (entre centros). Exacta: la
 * transformada de distancia de Felzenszwalb y Huttenlocher, por columnas y después por renglones.
 * @param {Grid} grid
 * @param {number} bit
 * @returns {Float64Array}  Infinity en todos si no hay ninguno
 */
export function distanceToBit({ w, h, mask }, bit) {
  const out = new Float64Array(w * h).fill(Infinity);
  for (let i = 0; i < w; i++) {
    for (let j = 0, d = Infinity; j < h; j++) {
      const k = j * w + i;
      d = mask[k] & bit ? 0 : d + 1;
      out[k] = d;
    }
    for (let j = h - 1, d = Infinity; j >= 0; j--) {
      const k = j * w + i;
      d = Math.min(out[k], d + 1);
      out[k] = d;
    }
  }
  const at = new Int32Array(w);
  const from = new Float64Array(w + 1);
  const row = new Float64Array(w);
  for (let j = 0; j < h; j++) {
    let n = -1;
    for (let i = 0; i < w; i++) {
      const d = out[j * w + i];
      row[i] = d * d;
      if (d === Infinity) continue;
      let s = -Infinity;
      while (n >= 0) {
        const p = at[n];
        s = (row[i] + i * i - row[p] - p * p) / (2 * (i - p));
        if (s > from[n]) break;
        n--;
        s = -Infinity;
      }
      n++;
      at[n] = i;
      from[n] = s;
    }
    if (n < 0) continue;
    from[n + 1] = Infinity;
    for (let i = 0, k = 0; i < w; i++) {
      while (from[k + 1] < i) k++;
      out[j * w + i] = Math.sqrt((i - at[k]) ** 2 + row[at[k]]) * BASE_CELL;
    }
  }
  return out;
}

/**
 * La misma cuadrícula, sin las manchas angostas de un bit: solo quedan los cuadros que caben en
 * algún cuadrado de `side` × `side` lleno. Así "mar" es mar y no una laguna.
 * @param {Grid} grid
 * @param {number} bit
 * @param {number} side  en cuadros
 * @returns {Grid}
 */
export function keepWide(grid, bit, side) {
  const { w, h, mask } = grid;
  const out = Uint8Array.from(mask, (bits) => bits & ~bit);
  /** Lado del cuadrado lleno más grande que termina en cada cuadro. */
  const full = new Uint16Array(w * h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const k = j * w + i;
      if (!(mask[k] & bit)) continue;
      full[k] = i && j ? 1 + Math.min(full[k - 1], full[k - w], full[k - w - 1]) : 1;
      if (full[k] < side) continue;
      for (let b = 0; b < side; b++) for (let a = 0; a < side; a++) out[k - b * w - a] |= bit;
    }
  }
  return { ...grid, mask: out };
}

/**
 * Busca el punto más cercano de una lista. Exacto.
 * @param {Point[]} points
 * @returns {(x: number, z: number) => number}  el índice en la lista, −1 si está vacía
 */
export function nearestPointFinder(points) {
  const d2 = (p, x, z) => (p.x - x) ** 2 + (p.z - z) ** 2;
  if (points.length <= FEW_POINTS) {
    return (x, z) => {
      let best = -1;
      let min = Infinity;
      for (let i = 0; i < points.length; i++) {
        const d = d2(points[i], x, z);
        if (d < min) [min, best] = [d, i];
      }
      return best;
    };
  }
  let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of points) [x0, z0, x1, z1] = [Math.min(x0, p.x), Math.min(z0, p.z), Math.max(x1, p.x), Math.max(z1, p.z)];
  // Una caja por punto, más o menos.
  const size = Math.max(1, Math.sqrt(((x1 - x0 + 1) * (z1 - z0 + 1)) / points.length));
  const w = Math.floor((x1 - x0) / size) + 1;
  const h = Math.floor((z1 - z0) / size) + 1;
  const boxes = Array.from({ length: w * h }, () => []);
  points.forEach((p, i) => boxes[Math.floor((p.z - z0) / size) * w + Math.floor((p.x - x0) / size)].push(i));
  return (x, z) => {
    const bx = Math.max(0, Math.min(w - 1, Math.floor((x - x0) / size)));
    const bz = Math.max(0, Math.min(h - 1, Math.floor((z - z0) / size)));
    let best = -1;
    let min = Infinity;
    for (let r = 0; r <= Math.max(w, h); r++) {
      // Lo que falta por ver está al menos a esta distancia de la orilla del cuadrado ya visto.
      const seen = r === 0 ? -1 : Math.min(x - (x0 + (bx - r + 1) * size), x0 + (bx + r) * size - x, z - (z0 + (bz - r + 1) * size), z0 + (bz + r) * size - z);
      if (seen > 0 && seen * seen > min) break;
      for (let j = Math.max(0, bz - r); j <= Math.min(h - 1, bz + r); j++) {
        const edge = j === bz - r || j === bz + r;
        for (let i = bx - r; i <= bx + r; i += edge || r === 0 ? 1 : 2 * r) {
          if (i < 0 || i >= w) continue;
          for (const k of boxes[j * w + i]) {
            const d = d2(points[k], x, z);
            if (d < min || (d === min && k < best)) [min, best] = [d, k];
          }
        }
      }
    }
    return best;
  };
}

/** El cuadro con ese bit más cercano a un punto. */
function nearestCell({ cx0, cz0, w, h, mask }, bit, p) {
  let best = null;
  let min = Infinity;
  for (let j = 0; j < h; j++) {
    const z = cellCenter(cz0 + j);
    for (let i = 0; i < w; i++) {
      if (!(mask[j * w + i] & bit)) continue;
      const x = cellCenter(cx0 + i);
      const d = (x - p.x) ** 2 + (z - p.z) ** 2;
      if (d < min) [min, best] = [d, { x, z }];
    }
  }
  return best && { ...best, distance: Math.sqrt(min), index: -1 };
}

/**
 * Los mejores lugares para una base alrededor de un punto.
 *
 * - Si hay lugares que cumplen: los más cercanos al punto de partida, uno por zona. Entre dos hay
 *   más de 2 × `near` bloques, así que no comparten nada.
 * - Si ninguno cumple (y `done`): los que menos se pasan, sumando los bloques de más de cada cosa.
 *   Lo muy lejano suma lo mismo a cualquier distancia: así, algo que no hay cerca de nada no
 *   aleja la base de lo demás.
 * - Lo que no hay en ningún lado de la cuadrícula no cuenta: va en `absent`, y se buscan lugares
 *   para lo demás.
 *
 * @param {{ origin: Point, near: number, reach: number, grid: Grid, wishes: Wish[], max?: number, done?: boolean }} args
 *   reach: hasta dónde se dan lugares. La cuadrícula y los puntos llegan al menos `near` más allá.
 *   done: ya no se va a ver más lejos. Sin esto solo salen los lugares que ya son definitivos:
 *   al ver más lejos se agregan otros después, nunca antes.
 * @returns {{ spots: BaseSpot[], complete: boolean, absent: number[], enough: boolean }}
 *   complete: cumplen todo. absent: qué cosas no hay (su lugar en `wishes`). enough: ya son `max`.
 */
export function findBaseSpots({ origin, near, reach, grid, wishes, max = 5, done = true }) {
  const { cx0, cz0, w, h, mask } = grid;
  const finders = wishes.map((wish) => (wish.points ? nearestPointFinder(wish.points) : null));
  const absent = [];
  /** Por cuadro: a cuánto queda la cosa más lejana y cuántos bloques sobran en total. */
  const far = new Float64Array(w * h);
  const over = new Float64Array(w * h);
  const add = (k, d) => {
    if (d > far[k]) far[k] = d;
    // Con lo mismo de sobra, gana el lugar al que le faltan menos cosas.
    if (d > near) over[k] += Math.min(d - near, FAR_TIMES * near) + BASE_CELL;
  };

  // Solo los cuadros donde se puede construir y que ya se alcanzan.
  const cells = [];
  for (let j = 0; j < h; j++) {
    const dz = cellCenter(cz0 + j) - origin.z;
    for (let i = 0; i < w; i++) {
      const k = j * w + i;
      if (mask[k] & LAND_BIT && (cellCenter(cx0 + i) - origin.x) ** 2 + dz * dz <= reach * reach) cells.push(k);
    }
  }
  const at = (k) => ({ x: cellCenter(cx0 + (k % w)), z: cellCenter(cz0 + Math.floor(k / w)) });
  const away = (k, p) => Math.hypot(cellCenter(cx0 + (k % w)) - p.x, cellCenter(cz0 + Math.floor(k / w)) - p.z);

  wishes.forEach((wish, n) => {
    if (wish.points) {
      if (!wish.points.length) {
        absent.push(n);
        return;
      }
      for (const k of cells) {
        const p = at(k);
        const q = wish.points[finders[n](p.x, p.z)];
        add(k, Math.hypot(q.x - p.x, q.z - p.z));
      }
      return;
    }
    const field = distanceToBit(grid, wish.bit);
    if (field[0] === Infinity) {
      absent.push(n);
      return;
    }
    for (const k of cells) add(k, field[k]);
  });

  const picked = [];
  const free = (k) => picked.every((p) => away(k, p) > 2 * near);
  /** El menor según `rank`; si empatan, el más cercano al punto de partida. */
  const least = (list, rank) => {
    let best = null;
    for (const k of list) {
      const r = rank(k);
      if (best && r > best.r) continue;
      const next = { k, r, ...at(k), distance: away(k, origin) };
      if (!best || r < best.r || compareNear(next, best) < 0) best = next;
    }
    return best;
  };

  // Si algo no se ha visto, todavía puede salir más lejos.
  const some = done ? absent.length < wishes.length : absent.length === 0;
  let left = some ? cells.filter((k) => far[k] <= near) : [];
  let enough = false;
  /** Lo que falta por dar no puede quedar más cerca que esto. */
  let next = reach;
  while (left.length) {
    const start = least(left, (k) => away(k, origin));
    if (!done && start.distance + near > reach) {
      next = Math.min(next, start.distance);
      break;
    }
    picked.push(least(left.filter((k) => away(k, start) <= near), (k) => far[k]));
    enough = picked.length >= max;
    if (enough) break;
    left = left.filter(free);
  }
  picked.sort(compareNear);
  while (!done && !enough && picked.length && picked.at(-1).distance > next - near) picked.pop();
  const complete = picked.length > 0 && absent.length === 0;
  if (!picked.length && done && some) {
    left = cells;
    while (left.length && picked.length < max) {
      picked.push(least(left, (k) => over[k]));
      left = left.filter(free);
    }
  }

  const spots = picked.map(({ x, z, distance }) => ({
    x,
    z,
    distance,
    near: wishes.map((wish, n) => {
      if (!wish.points) return nearestCell(grid, wish.bit, { x, z });
      const index = finders[n](x, z);
      if (index < 0) return null;
      const q = wish.points[index];
      return { x: q.x, z: q.z, distance: Math.hypot(q.x - x, q.z - z), index };
    }),
  }));
  return { spots, complete, absent: done ? absent : [], enough };
}
