// Las tres vistas de la guía, sacadas de la misma tabla (trades.mjs): quién vende lo que
// buscas, quién compra lo que te sobra y qué ofrece cada oficio. Lógica pura.

import { compareVersions } from '../../worlds/game-version.mjs';
import { NEWEST_GUIDE_VERSION, guideVersion, inVersion } from '../version.mjs';
import { ITEMS } from './items.mjs';
import { JOBS, WANDERING_TRADER } from './jobs.mjs';
import { TRADES, isSale } from './trades.mjs';

/** @typedef {import('./trades.mjs').Trade} Trade */

/** Versiones donde cambia algo de esta guía, para el selector. */
export const MILESTONES = Object.freeze(['26.10', '1.21.70', '1.21', '1.20.30']);

/** Los aldeanos con oficio y bloque de trabajo son de la 1.11. */
const FIRST_VERSION = '1.11';
/** La última vez que Bedrock movió muchos precios de golpe. */
const SAME_PRICES_SINCE = '1.18.30';

/** true si esa versión es `first` o una más nueva. Sin versión, la más nueva. */
export const atLeast = (version, first) => compareVersions(guideVersion(version) ?? NEWEST_GUIDE_VERSION, first) >= 0;

/**
 * Si la tabla sirve en esa versión: 'yes', 'approx' (los mismos oficios, algunos precios
 * distintos) o 'no' (los aldeanos eran otros).
 */
export function tradesFit(version) {
  if (!atLeast(version, FIRST_VERSION)) return 'no';
  return atLeast(version, SAME_PRICES_SINCE) ? 'yes' : 'approx';
}

/**
 * @typedef {object} Goal  algo que se busca y que junta varios objetos
 * @property {string} id
 * @property {string} label
 * @property {string} icon
 * @property {string[]} items
 * @property {string} [other]
 */

/** Lo que más se busca, en el orden en que se ofrece. @type {readonly Goal[]} */
export const GOALS = Object.freeze([
  { id: 'enchanted_book', label: 'Libros encantados', icon: 'enchanted_book', items: ['enchanted_book'] },
  { id: 'emerald', label: 'Ganar esmeraldas', icon: 'emerald', items: ['emerald'] },
  { id: 'ender_pearl', label: 'Perlas de Ender', icon: 'ender_pearl', items: ['ender_pearl'] },
  { id: 'diamond_armor', label: 'Armadura de diamante', icon: 'diamond_chestplate', items: ['diamond_helmet', 'diamond_chestplate', 'diamond_leggings', 'diamond_boots'] },
  { id: 'diamond_tools', label: 'Herramientas de diamante', icon: 'diamond_pickaxe', items: ['diamond_pickaxe', 'diamond_axe', 'diamond_shovel', 'diamond_hoe'] },
  { id: 'weapons', label: 'Espadas y arcos', icon: 'diamond_sword', items: ['diamond_sword', 'iron_sword', 'bow', 'crossbow'], other: 'armas ballesta' },
  { id: 'arrow', label: 'Flechas', icon: 'arrow', items: ['arrow', 'tipped_arrow'] },
  { id: 'food', label: 'Comida', icon: 'bread', items: ['bread', 'golden_carrot', 'cooked_porkchop', 'cooked_chicken', 'cooked_cod', 'cooked_salmon', 'apple', 'pumpkin_pie', 'cookie', 'cake', 'rabbit_stew'], other: 'comer hambre' },
  { id: 'glass', label: 'Cristal (vidrio)', icon: 'glass', items: ['glass'] },
  { id: 'experience_bottle', label: 'Experiencia', icon: 'experience_bottle', items: ['experience_bottle'], other: 'botella hechizo xp nivel' },
  { id: 'name_tag', label: 'Etiqueta de nombre', icon: 'name_tag', items: ['name_tag'] },
  {
    id: 'maps',
    label: 'Mapas a estructuras',
    icon: 'map',
    items: ['map_mansion', 'map_trial_chambers', 'map_monument', 'map_jungle_temple', 'map_swamp_hut', 'map_village_plains', 'map_village_desert', 'map_village_savanna', 'map_village_taiga', 'map_village_snowy'],
    other: 'explorador tesoro',
  },
]);

const goalOf = (id) => GOALS.find((g) => g.id === id) ?? null;

/** Todo lo que algún aldeano vende o compra en alguna versión. */
const SOLD = new Set(TRADES.filter(isSale).map((t) => t.get.item));
const BOUGHT = new Set(TRADES.filter((t) => !isSale(t)).map((t) => t.give[0].item));

/** true si es algo que se puede buscar: una meta (GOALS) o un objeto que alguien vende. */
export function isWant(id) {
  return goalOf(id) !== null || SOLD.has(id);
}

export function isSpare(id) {
  return BOUGHT.has(id);
}

/** Nombre y dibujo de algo que se busca. */
export function wantInfo(id) {
  const goal = goalOf(id);
  return goal ? { id, name: goal.label, icon: goal.icon } : { id, name: ITEMS[id].name, icon: ITEMS[id].icon };
}

/** Los intercambios que hay en esa versión. */
export function tradesIn(version) {
  return TRADES.filter((t) => inVersion(t, version));
}

/** Primero los oficios en el orden de JOBS; el comerciante errante, al final. */
const JOB_ORDER = new Map([...JOBS.map((j, i) => [j.id, i]), [WANDERING_TRADER.id, JOBS.length]]);

/** @typedef {{ job: string, trades: Trade[] }} Seller */

/** @returns {Seller[]} */
function byJob(trades) {
  const groups = new Map();
  for (const t of trades) groups.set(t.job, [...(groups.get(t.job) ?? []), t]);
  return [...groups].map(([job, list]) => ({ job, trades: list }));
}

/**
 * Quién vende lo que buscas. Con 'emerald', lo más fácil de vender.
 * @param {string} want  id de GOALS o de un objeto
 * @param {string|null} version
 * @returns {Seller[]}  primero quien lo vende desde un nivel más bajo
 */
export function findSellers(want, version) {
  const items = goalOf(want)?.items ?? [want];
  const list = tradesIn(version).filter((t) => (want === 'emerald' ? t.easy : items.includes(t.get.item)));
  const start = (s) => Math.min(...s.trades.map((t) => t.level ?? 99));
  return byJob(list).sort((a, b) => start(a) - start(b) || JOB_ORDER.get(a.job) - JOB_ORDER.get(b.job));
}

/**
 * A quién venderle lo que te sobra.
 * @param {string[]} have  ids de objetos
 * @param {string|null} version
 * @returns {{ sellers: Seller[], cheapest: Set<Trade> }}  primero quien te compra más cosas;
 *   `cheapest`: donde das menos por cada esmeralda, si hay de dónde elegir
 */
export function findBuyers(have, version) {
  const list = tradesIn(version).filter((t) => !isSale(t) && have.includes(t.give[0].item));
  const rate = (t) => t.give[0].n / t.get.n;
  const cheapest = new Set();
  for (const item of have) {
    const same = list.filter((t) => t.give[0].item === item);
    const low = Math.min(...same.map(rate));
    if (same.some((t) => rate(t) > low)) same.filter((t) => rate(t) === low).forEach((t) => cheapest.add(t));
  }
  const kinds = (s) => new Set(s.trades.map((t) => t.give[0].item)).size;
  const sellers = byJob(list).sort((a, b) => kinds(b) - kinds(a) || (a.trades[0].level ?? 99) - (b.trades[0].level ?? 99) || JOB_ORDER.get(a.job) - JOB_ORDER.get(b.job));
  return { sellers, cheapest };
}

/**
 * Los intercambios de un oficio, por nivel. El comerciante errante no tiene niveles: da uno solo.
 * @returns {{ level: number|null, trades: Trade[] }[]}
 */
export function jobLevels(job, version) {
  const list = tradesIn(version).filter((t) => t.job === job);
  const levels = [...new Set(list.map((t) => t.level))].sort((a, b) => a - b);
  return levels.map((level) => ({ level, trades: list.filter((t) => t.level === level) }));
}

/** Lo que casi siempre sobra: sale primero. */
export const COMMON_SPARES = Object.freeze(['stick', 'wheat', 'carrot', 'potato', 'paper', 'coal', 'iron_ingot', 'rotten_flesh', 'string', 'stone', 'pumpkin', 'wool']);

/** Lo que alguien compra en esa versión, sin repetir: primero lo más común. */
export function spareItems(version) {
  const wanted = new Set(tradesIn(version).filter((t) => !isSale(t)).map((t) => t.give[0].item));
  return [...new Set([...COMMON_SPARES, ...Object.keys(ITEMS)])].filter((id) => wanted.has(id));
}

/** Texto sin acentos ni mayúsculas, para comparar. */
function fold(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/** Todas las palabras escritas empiezan alguna palabra del texto ("lib enc" → Libro de encantamientos). */
function matches(query, text) {
  const words = fold(text).split(/[^a-z0-9]+/);
  return fold(query)
    .split(/\s+/)
    .every((q) => words.some((w) => w.startsWith(q) || (w.length > 3 && (q === `${w}s` || q === `${w}es`))));
}

/**
 * Lo que se puede buscar con ese texto en esa versión. Sin texto, las metas.
 * @returns {{ id: string, name: string, icon: string }[]}
 */
export function searchWants(query, version) {
  if (!fold(query)) return GOALS.map((g) => wantInfo(g.id));
  const sold = new Set(tradesIn(version).filter(isSale).map((t) => t.get.item));
  const goals = GOALS.filter((g) => matches(query, `${g.label} ${g.other ?? ''}`));
  const covered = new Set(goals.filter((g) => g.items.length === 1).map((g) => g.items[0]));
  const items = Object.keys(ITEMS).filter((id) => sold.has(id) && !covered.has(id) && matches(query, `${ITEMS[id].name} ${ITEMS[id].other ?? ''}`));
  // Un objeto que tiene su meta (los libros encantados) sale con ella.
  const ids = [...goals.map((g) => g.id), ...items.map((id) => GOALS.find((g) => g.items.length === 1 && g.items[0] === id)?.id ?? id)];
  return [...new Set(ids)].map(wantInfo);
}

/** Lo que se puede vender con ese texto. Sin texto, todo. */
export function searchSpares(query, version) {
  const all = spareItems(version);
  return fold(query) ? all.filter((id) => matches(query, `${ITEMS[id].name} ${ITEMS[id].other ?? ''}`)) : all;
}
