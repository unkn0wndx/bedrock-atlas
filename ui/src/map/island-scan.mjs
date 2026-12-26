// i18n: archivo sin textos
// La isla donde empieza un mundo, para "Buscar una semilla" (seed-scan.mjs): la tierra que rodea al spawn, si
// tiene mar por todos lados. Los ríos cuentan como tierra: parten una isla, pero no la hacen.
// Corre en el worker y en Node (island-scan.test.mjs).

import { SURFACE_Y } from './biomes.mjs';

/** Bloques por lado de cada cuadro. Un canal más angosto se puede pasar. */
export const ISLAND_CELL = 64;
/** Hasta dónde puede llegar la isla desde el spawn, en cuadros: 1,536 bloques. Más allá ya se siente como un continente. */
const REACH = 24;
/** Lo que se mira alrededor de la isla, en cuadros, y cuánto de eso tiene que ser mar: si no, es un pedazo de costa. */
const SHORE = 3;
const SEA_SHARE = 0.85;
/** Los cuadros se leen en bloques de este lado: de uno en uno tarda más. */
const BLOCK = 8;

/**
 * @typedef {object} Island
 * @property {number} length  su lado más largo, en bloques
 * @property {{ x0: number, z0: number, x1: number, z1: number }} rect  en bloques, con los bordes
 * @property {(p: { x: number, z: number }) => boolean} has  ¿ese bloque queda en la isla?
 */

const reader = (gen) => (x, z, w, h) => gen.biomes({ scale: ISLAND_CELL, x, z, w, h, y: SURFACE_Y });

/** Desde un cuadro de tierra, ¿se llega al mar hacia los cuatro lados? De una isla, siempre. */
function seaAllAround(read, seas, cx, cz, reach) {
  const line = 2 * reach + 1;
  const bothWays = (ids) => {
    const isSea = Array.from(ids, (id) => seas.has(id));
    return !isSea[reach] && isSea.slice(0, reach).includes(true) && isSea.slice(reach + 1).includes(true);
  };
  return bothWays(read(cx - reach, cz, line, 1)) && bothWays(read(cx, cz - reach, 1, line));
}

/**
 * ¿Vale la pena calcular el spawn? Tarda diez veces más que esto y queda cerca del origen: si el origen está en
 * tierra y no tiene mar alrededor, casi seguro que no se empieza en una isla. Medido con 25,000 semillas: evita el
 * 60 % de los spawns y pierde 1 de 320 islas.
 */
export function mayStartOnIsland(gen, { seas }) {
  const read = reader(gen);
  return seas.has(read(0, 0, 1, 1)[0]) || seaAllAround(read, seas, 0, 0, REACH);
}

/**
 * @param {{ biomes: Function }} gen
 * @param {{ x: number, z: number }} spawn
 * @param {{ seas: Set<number>, min: number, max: number }} size  los ids de los océanos, y entre qué largos la isla sirve (más de min, hasta max)
 * @returns {Island|null}  null si no se empieza en una isla así
 */
export function islandAt(gen, spawn, { seas, min, max }) {
  const read = reader(gen);
  const reach = Math.min(REACH, Math.ceil(max / ISLAND_CELL));
  const cx = Math.floor(spawn.x / ISLAND_CELL);
  const cz = Math.floor(spawn.z / ISLAND_CELL);
  if (!seaAllAround(read, seas, cx, cz, reach)) return null;

  // Los cuadros van contados desde el del spawn, y se leen por bloques solo donde hace falta.
  const blocks = new Map();
  const isSea = (i, j) => {
    const [bi, bj] = [Math.floor(i / BLOCK), Math.floor(j / BLOCK)];
    const key = `${bi},${bj}`;
    if (!blocks.has(key)) blocks.set(key, read(cx + bi * BLOCK, cz + bj * BLOCK, BLOCK, BLOCK));
    return seas.has(blocks.get(key)[(j - bj * BLOCK) * BLOCK + (i - bi * BLOCK)]);
  };
  const half = reach + SHORE;
  const side = 2 * half + 1;
  const at = (i, j) => (j + half) * side + i + half;
  /** Los cuadros a `d` o menos de uno, también en diagonal. */
  const around = ({ i, j }, d, each) => {
    for (let b = j - d; b <= j + d; b++) for (let a = i - d; a <= i + d; a++) each(a, b);
  };

  // Se camina por tierra, siempre desde el cuadro más lejano: si es un continente, se sabe pronto.
  const land = new Uint8Array(side * side); // 1: es de la isla
  const cells = [];
  const waiting = Array.from({ length: reach }, () => []);
  let far = 0;
  const step = (i, j) => {
    if (land[at(i, j)] || isSea(i, j)) return true;
    const d = Math.max(Math.abs(i), Math.abs(j));
    if (d >= reach) return false; // sigue más allá de lo que se mira
    land[at(i, j)] = 1;
    cells.push({ i, j });
    waiting[d].push({ i, j });
    far = Math.max(far, d);
    return true;
  };
  step(0, 0);
  while (far >= 0) {
    const cell = waiting[far].pop();
    if (!cell) {
      far--;
      continue;
    }
    let closed = true;
    around(cell, 1, (i, j) => (closed &&= step(i, j)));
    if (!closed) return null;
  }
  const [is, js] = [cells.map((c) => c.i), cells.map((c) => c.j)];
  const [i0, i1, j0, j1] = [Math.min(...is), Math.max(...is), Math.min(...js), Math.max(...js)];
  const length = Math.max(i1 - i0 + 1, j1 - j0 + 1) * ISLAND_CELL;
  if (length <= min || length > max) return null;

  const shore = new Map();
  for (const cell of cells) around(cell, SHORE, (i, j) => !land[at(i, j)] && !shore.has(at(i, j)) && shore.set(at(i, j), isSea(i, j)));
  const sea = [...shore.values()].filter(Boolean).length;
  if (sea < SEA_SHARE * shore.size) return null;

  return {
    length,
    rect: {
      x0: (cx + i0) * ISLAND_CELL,
      z0: (cz + j0) * ISLAND_CELL,
      x1: (cx + i1 + 1) * ISLAND_CELL - 1,
      z1: (cz + j1 + 1) * ISLAND_CELL - 1,
    },
    has({ x, z }) {
      const i = Math.floor(x / ISLAND_CELL) - cx;
      const j = Math.floor(z / ISLAND_CELL) - cz;
      return Math.max(Math.abs(i), Math.abs(j)) <= half && land[at(i, j)] === 1;
    },
  };
}
