// Cuánto hay de cada mineral a cada altura, a partir de las reglas con las que el juego los
// reparte (ores.mjs). Todo sale de amountAt: la mejor altura que se anuncia es la que da esa
// función, no un número escrito aparte. Lógica pura.
//
// "Cuánto" es relativo: sirve para comparar alturas, no para contar bloques. No toma en cuenta
// las cuevas, el agua ni dónde termina el terreno.

import { compareVersions } from '../../worlds/game-version.mjs';
import { guideVersion, inVersion, NEWEST_GUIDE_VERSION } from '../version.mjs';
import { AVERAGE_BLOCKS, NETHER_GOLD, ORES, ORE_BIOMES } from './ores.mjs';

/**
 * @typedef {import('./ores.mjs').Ore} Ore
 * @typedef {import('./ores.mjs').OreBiome} OreBiome
 *
 * @typedef {object} WorldShape   Las alturas del mundo.
 * @property {number} top         lo más alto que se dibuja
 * @property {number} bottom      el último bloque de abajo
 * @property {number} rockFrom    primera altura sin roca madre
 * @property {number} rockTo      última altura donde se puede minar
 * @property {number|null} sea    el último bloque bajo el nivel del mar
 * @property {number|null} deepslate  de aquí para abajo todo es pizarra profunda
 * @property {number} lava        hasta esta altura, los huecos se llenan de lava
 */

/** @type {{ since?: string, until?: string, shape: WorldShape }[]} */
const OVERWORLD = [
  // Las montañas llegan a Y 256; el límite para construir es más alto (320).
  { since: '1.18', shape: { top: 256, bottom: -64, rockFrom: -59, rockTo: 256, sea: 62, deepslate: 0, lava: -55 } },
  // Antes de la 1.18 no hay minerales arriba de Y 127.
  { until: '1.17.99', shape: { top: 128, bottom: 0, rockFrom: 5, rockTo: 128, sea: 62, deepslate: null, lava: 10 } },
];
/** Los cinco bloques de arriba y los cinco de abajo tienen roca madre. */
const NETHER = { top: 127, bottom: 0, rockFrom: 5, rockTo: 122, sea: null, deepslate: null, lava: 31 };

/** @returns {WorldShape} */
export function worldShape(dim, version) {
  return dim === 'nether' ? NETHER : OVERWORLD.find((w) => inVersion(w, version)).shape;
}

/** Antes de la 1.18 el mundo empezaba en Y 0 y los minerales salían a otras alturas. */
export function hasOldHeights(version) {
  return compareVersions(guideVersion(version) ?? NEWEST_GUIDE_VERSION, '1.18') < 0;
}

/** Qué parte de los intentos de una tanda cae a esa altura (la suma de todas es 1). */
export function chanceAt(batch, y) {
  const { min, max, shape } = batch;
  if (y < min || y > max) return 0;
  if (shape === 'even') return 1 / (max - min + 1);
  const center = batch.center ?? (min + max) / 2;
  const reach = max - center + 1;
  return (reach - Math.abs(y - center)) / reach ** 2;
}

const inBiome = (batch, biome) => (batch.biome ? batch.biome === biome : !batch.notIn || batch.notIn !== biome);

/** Las tandas que cuentan en esa versión y ese bioma. */
const rulesOf = (ore, version, biome) => ore.batches.filter((b) => inBiome(b, biome) && inVersion(b, version));

const sumAt = (rules, y) => rules.reduce((sum, b) => sum + b.tries * AVERAGE_BLOCKS[b.size] * chanceAt(b, y), 0);

/**
 * Cuánto hay de un mineral a una altura.
 * @param {Ore} ore
 * @param {number} y
 * @param {string|null} version
 * @param {OreBiome|null} [biome]  sin esto, en cualquier bioma (o en el suyo, si solo sale en uno)
 */
export function amountAt(ore, y, version, biome = ore.home ?? null) {
  const { rockFrom, rockTo } = worldShape(ore.dim, version);
  return y < rockFrom || y > rockTo ? 0 : sumAt(rulesOf(ore, version, biome), y);
}

/** Lo mismo para todas las alturas donde se puede minar, de abajo hacia arriba. */
function profile(ore, version, biome) {
  const { rockFrom, rockTo } = worldShape(ore.dim, version);
  const rules = rulesOf(ore, version, biome);
  return Array.from({ length: rockTo - rockFrom + 1 }, (_, i) => ({ y: rockFrom + i, amount: sumAt(rules, rockFrom + i) }));
}

/**
 * @typedef {object} Peak   Una altura (o un tramo) donde hay más que justo arriba y justo abajo.
 * @property {number} from
 * @property {number} to       el tramo donde hay prácticamente lo mismo
 * @property {number} y        a cuál ir
 * @property {boolean} wide    el tramo es tan largo que da igual a qué altura de él vayas
 * @property {number} amount   cuánto hay en `y`
 */

/** Tramo parejo más largo que esto: se anuncia completo, no una altura. */
const WIDE = 24;

/**
 * Todas las alturas donde hay más, de abajo hacia arriba.
 * @returns {Peak[]}
 */
export function peaks(ore, version, biome = ore.home ?? null) {
  const { sea, lava } = worldShape(ore.dim, version);
  const all = profile(ore, version, biome);
  const most = Math.max(...all.map((p) => p.amount));
  if (!most) return [];
  // Diferencias de 2 % o menos no son otra altura: son lo mismo.
  const step = (i) => (all[i] ? Math.round((all[i].amount / most) * 50) : 0);
  const out = [];
  for (let i = 0; i < all.length; ) {
    let end = i;
    while (step(end + 1) === step(i) && end + 1 < all.length) end++;
    if (step(i) > step(i - 1) && step(i) > step(end + 1)) {
      const run = all.slice(i, end + 1);
      const wide = run.length > WIDE;
      const top = Math.max(...run.map((p) => p.amount));
      const ties = wide ? run : run.filter((p) => top - p.amount <= top * 1e-9);
      const y = middle(ties[0].y, ties.at(-1).y, ore.dim === 'overworld' ? { sea, lava } : null);
      out.push({ from: run[0].y, to: run.at(-1).y, y, wide, amount: amountAt(ore, y, version, biome) });
    }
    i = end + 1;
  }
  return out;
}

/** La de en medio de un tramo, donde siempre haya terreno y arriba de la lava si se puede. */
function middle(from, to, surface) {
  if (!surface) return Math.floor((from + to) / 2);
  const end = from <= surface.sea ? Math.min(to, surface.sea) : to;
  const y = Math.floor((from + end) / 2);
  return y <= surface.lava && end > surface.lava ? surface.lava + 1 : y;
}

/**
 * La altura que se anuncia: la mejor de las que siempre tienen terreno (bajo el nivel del mar).
 * Si no hay ninguna, la más baja: así no manda a buscar una montaña cuando no hace falta.
 * @returns {{ main: Peak|null, others: Peak[] }}  others: de la que tiene más a la que tiene menos
 */
export function bestHeights(ore, version, biome = ore.home ?? null) {
  const all = peaks(ore, version, biome);
  if (!all.length) return { main: null, others: [] };
  const { sea } = worldShape(ore.dim, version);
  const low = all.filter((p) => sea === null || p.from <= sea);
  const main = low.length ? low.reduce((a, b) => (b.amount > a.amount ? b : a)) : all[0];
  return { main, others: all.filter((p) => p !== main).sort((a, b) => b.amount - a.amount) };
}

/** Cuánto hay a una altura contra la que se anuncia: de 0 a 1. Donde hay más, también es 1. */
export function shareAt(ore, y, version, biome = ore.home ?? null) {
  const { main } = bestHeights(ore, version, biome);
  return main ? Math.min(1, amountAt(ore, y, version, biome) / main.amount) : 0;
}

/** @typedef {'best'|'good'|'some'|'few'|'none'} Level */

/** @param {number} share @returns {Level} */
export function levelOf(share) {
  if (share >= 0.9) return 'best';
  if (share >= 0.6) return 'good';
  if (share >= 0.25) return 'some';
  return share > 0 ? 'few' : 'none';
}

/**
 * Los tramos de cada nivel, para decirlo sin el dibujo.
 * @returns {{ level: Level, from: number, to: number }[]}  de abajo hacia arriba
 */
export function levelRanges(ore, version, biome = ore.home ?? null) {
  const { main } = bestHeights(ore, version, biome);
  const out = [];
  for (const { y, amount } of profile(ore, version, biome)) {
    const level = levelOf(main ? amount / main.amount : 0);
    const last = out.at(-1);
    if (last?.level === level) last.to = y;
    else out.push({ level, from: y, to: y });
  }
  return out;
}

/**
 * Cuánto hay en cada renglón del dibujo, de arriba hacia abajo.
 * @param {number} step  alturas por renglón
 * @returns {{ y: number, amount: number }[]}  y: la más alta del renglón
 */
export function amountRows(ore, version, biome, step) {
  const { top, bottom } = worldShape(ore.dim, version);
  const all = profile(ore, version, biome);
  const rows = [];
  for (let y = top; y >= bottom; y -= step) {
    const inside = all.filter((p) => p.y <= y && p.y > y - step);
    rows.push({ y, amount: Math.max(0, ...inside.map((p) => p.amount)) });
  }
  return rows;
}

/** Lo mismo contra la altura con más (de 0 a 1). @returns {{ y: number, share: number }[]} */
export function columnRows(ore, version, biome, step) {
  const rows = amountRows(ore, version, biome, step);
  const most = Math.max(...rows.map((r) => r.amount));
  return rows.map(({ y, amount }) => ({ y, share: most ? amount / most : 0 }));
}

/**
 * Lo que se dibuja de cada mineral cuando se ven todos juntos. `share` es el ancho, de 0 a 1:
 * - 'where': cada uno contra su mejor altura. Dice a cuál ir.
 * - 'amount': todos con la misma medida. Dice de cuál hay más.
 * `onlyIn` es el bioma si ese dibujo solo vale ahí: las esmeraldas, y el oro de las tierras baldías.
 * @param {'where'|'amount'} scale
 * @returns {{ ore: Ore, parts: { onlyIn: OreBiome|null, rows: { y: number, share: number }[] }[] }[]}
 */
export function allColumns(dim, version, step, scale) {
  const list = oresIn(dim, version).map((ore) => {
    const special = ORE_BIOMES[ore.id];
    const parts = [{ onlyIn: ore.home ?? null, rows: amountRows(ore, version, ore.home ?? null, step) }];
    if (special?.changesHeights) parts.unshift({ onlyIn: special.biome, rows: amountRows(ore, version, special.biome, step) });
    return { ore, parts };
  });
  const mostOf = (rows) => Math.max(...rows.map((r) => r.amount));
  const most = Math.max(...list.flatMap((c) => c.parts.map((p) => mostOf(p.rows))));
  return list.map(({ ore, parts }) => ({
    ore,
    parts: parts.map(({ onlyIn, rows }) => {
      const full = scale === 'amount' ? most : mostOf(rows);
      return { onlyIn, rows: rows.map(({ y, amount }) => ({ y, share: full ? amount / full : 0 })) };
    }),
  }));
}

/** Entre qué alturas sale. Más de un tramo si en medio no hay nada. */
export function oreRanges(ore, version, biome = ore.home ?? null) {
  const out = [];
  for (const r of levelRanges(ore, version, biome)) {
    if (r.level === 'none') continue;
    const last = out.at(-1);
    if (last && last.to === r.from - 1) last.to = r.to;
    else out.push({ from: r.from, to: r.to });
  }
  return out;
}

/** Los minerales que hay en una dimensión con esa versión, con el oro del Nether. @returns {Ore[]} */
export const oresIn = (dim, version) => [...ORES(), NETHER_GOLD()].filter((ore) => ore.dim === dim && inVersion(ore, version));

/**
 * Todos los minerales de una dimensión a una altura, del que mejor va al que peor.
 * @param {OreBiome|null} biome  el bioma donde estás, si cambia algo
 * @returns {{ ore: Ore, share: number, level: Level }[]}
 */
export function oresAt(y, dim, version, biome = null) {
  return oresIn(dim, version)
    .map((ore) => {
      const share = shareAt(ore, y, version, ore.home ?? biome);
      return { ore, share, level: levelOf(share) };
    })
    .sort((a, b) => b.share - a.share);
}

/** Una altura arriba de la lava que siempre llena las cuevas, si la mejor queda dentro de ella. */
export function aboveLava(ore, version, biome = ore.home ?? null) {
  const { lava } = worldShape(ore.dim, version);
  const { main } = bestHeights(ore, version, biome);
  if (!main || ore.dim !== 'overworld' || main.y > lava) return null;
  return { y: lava + 1, share: shareAt(ore, lava + 1, version, biome) };
}
