// Las tres vistas de la guía, sacadas de la misma tabla (trades.mjs): quién vende lo que
// buscas, quién compra lo que te sobra y qué ofrece cada oficio. Lógica pura.

import { compareVersions } from '../../worlds/game-version.mjs';
import { ENCHANTMENTS } from '../enchanting/data.mjs';
import { idWords, matchName, splitWords } from '../search-text.mjs';
import { NEWEST_GUIDE_VERSION, guideVersion, inVersion } from '../version.mjs';
import { ITEMS } from './items.mjs';
import { JOBS, WANDERING_TRADER } from './jobs.mjs';
import { TRADES, isSale } from './trades.mjs';
import { perLanguage, t } from '../../i18n/index.mjs';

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

/** Lo que más se busca, en el orden en que se ofrece. @type {() => readonly Goal[]} */
export const GOALS = perLanguage(() => Object.freeze([
  { id: 'enchanted_book', label: t('Libros encantados'), icon: 'enchanted_book', items: ['enchanted_book'] },
  { id: 'emerald', label: t('Ganar esmeraldas'), icon: 'emerald', items: ['emerald'] },
  { id: 'ender_pearl', label: t('Perlas de Ender'), icon: 'ender_pearl', items: ['ender_pearl'] },
  { id: 'diamond_armor', label: t('Armadura de diamante'), icon: 'diamond_chestplate', items: ['diamond_helmet', 'diamond_chestplate', 'diamond_leggings', 'diamond_boots'] },
  { id: 'diamond_tools', label: t('Herramientas de diamante'), icon: 'diamond_pickaxe', items: ['diamond_pickaxe', 'diamond_axe', 'diamond_shovel', 'diamond_hoe'] },
  { id: 'weapons', label: t('Espadas y arcos'), icon: 'diamond_sword', items: ['diamond_sword', 'iron_sword', 'bow', 'crossbow'], other: t('armas ballesta') },
  { id: 'arrow', label: t('Flechas'), icon: 'arrow', items: ['arrow', 'tipped_arrow'] },
  { id: 'food', label: t('Comida'), icon: 'bread', items: ['bread', 'golden_carrot', 'cooked_porkchop', 'cooked_chicken', 'cooked_cod', 'cooked_salmon', 'apple', 'pumpkin_pie', 'cookie', 'cake', 'rabbit_stew'], other: t('comer hambre') },
  { id: 'glass', label: t('Cristal (vidrio)'), icon: 'glass', items: ['glass'] },
  { id: 'experience_bottle', label: t('Experiencia'), icon: 'experience_bottle', items: ['experience_bottle'], other: t('botella hechizo xp nivel') },
  { id: 'name_tag', label: t('Etiqueta de nombre'), icon: 'name_tag', items: ['name_tag'] },
  {
    id: 'maps',
    label: t('Mapas a estructuras'),
    icon: 'map',
    items: ['map_mansion', 'map_trial_chambers', 'map_monument', 'map_jungle_temple', 'map_swamp_hut', 'map_village_plains', 'map_village_desert', 'map_village_savanna', 'map_village_taiga', 'map_village_snowy'],
    other: t('explorador tesoro'),
  },
]));

const goalOf = (id) => GOALS().find((g) => g.id === id) ?? null;

/** Todo lo que algún aldeano vende o compra en alguna versión. */
const SOLD = perLanguage(() => new Set(TRADES().filter(isSale).map((trade) => trade.get.item)));
const BOUGHT = perLanguage(() => new Set(TRADES().filter((trade) => !isSale(trade)).map((trade) => trade.give[0].item)));

/** true si es algo que se puede buscar: una meta (GOALS) o un objeto que alguien vende. */
export function isWant(id) {
  return goalOf(id) !== null || SOLD().has(id);
}

export function isSpare(id) {
  return BOUGHT().has(id);
}

/** Nombre y dibujo de algo que se busca. */
export function wantInfo(id) {
  const goal = goalOf(id);
  if (goal) return { id, name: goal.label, icon: goal.icon };
  const { name, icon } = ITEMS()[id];
  return { id, name, icon };
}

/** Los intercambios que hay en esa versión. */
export function tradesIn(version) {
  return TRADES().filter((trade) => inVersion(trade, version));
}

/** Primero los oficios en el orden de JOBS; el comerciante errante, al final. */
const JOB_ORDER = perLanguage(() => new Map([...JOBS().map((j, i) => [j.id, i]), [WANDERING_TRADER().id, JOBS().length]]));

/** @typedef {{ job: string, trades: Trade[] }} Seller */

/** @returns {Seller[]} */
function byJob(trades) {
  const groups = new Map();
  for (const trade of trades) groups.set(trade.job, [...(groups.get(trade.job) ?? []), trade]);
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
  const list = tradesIn(version).filter((trade) => (want === 'emerald' ? trade.easy : items.includes(trade.get.item)));
  const start = (s) => Math.min(...s.trades.map((trade) => trade.level ?? 99));
  return byJob(list).sort((a, b) => start(a) - start(b) || JOB_ORDER().get(a.job) - JOB_ORDER().get(b.job));
}

/**
 * A quién venderle lo que te sobra.
 * @param {string[]} have  ids de objetos
 * @param {string|null} version
 * @returns {{ sellers: Seller[], cheapest: Set<Trade> }}  primero quien te compra más cosas;
 *   `cheapest`: donde das menos por cada esmeralda, si hay de dónde elegir
 */
export function findBuyers(have, version) {
  const list = tradesIn(version).filter((trade) => !isSale(trade) && have.includes(trade.give[0].item));
  const rate = (trade) => trade.give[0].n / trade.get.n;
  const cheapest = new Set();
  for (const item of have) {
    const same = list.filter((trade) => trade.give[0].item === item);
    const low = Math.min(...same.map(rate));
    if (same.some((trade) => rate(trade) > low)) same.filter((trade) => rate(trade) === low).forEach((trade) => cheapest.add(trade));
  }
  const kinds = (s) => new Set(s.trades.map((trade) => trade.give[0].item)).size;
  const sellers = byJob(list).sort((a, b) => kinds(b) - kinds(a) || (a.trades[0].level ?? 99) - (b.trades[0].level ?? 99) || JOB_ORDER().get(a.job) - JOB_ORDER().get(b.job));
  return { sellers, cheapest };
}

/**
 * Los intercambios de un oficio, por nivel. El comerciante errante no tiene niveles: da uno solo.
 * @returns {{ level: number|null, trades: Trade[] }[]}
 */
export function jobLevels(job, version) {
  const list = tradesIn(version).filter((trade) => trade.job === job);
  const levels = [...new Set(list.map((trade) => trade.level))].sort((a, b) => a - b);
  return levels.map((level) => ({ level, trades: list.filter((trade) => trade.level === level) }));
}

/** Lo que casi siempre sobra: sale primero. */
export const COMMON_SPARES = Object.freeze(['stick', 'wheat', 'carrot', 'potato', 'paper', 'coal', 'iron_ingot', 'rotten_flesh', 'string', 'stone', 'pumpkin', 'wool']);

/** Lo que alguien compra en esa versión, sin repetir: primero lo más común. */
export function spareItems(version) {
  const wanted = new Set(tradesIn(version).filter((trade) => !isSale(trade)).map((trade) => trade.give[0].item));
  return [...new Set([...COMMON_SPARES, ...Object.keys(ITEMS())])].filter((id) => wanted.has(id));
}

/** De dónde salen los libros que sí vende un bibliotecario (BookSource). */
const SOLD_BOOKS = ['common', 'treasure'];
/** "Filo V" o "filo 5": el nivel no dice qué se busca. */
const BOOK_LEVELS = 'i ii iii iv v 1 2 3 4 5';

/** Los encantamientos de los libros que se venden en esa versión, para buscarlos por su nombre. */
function bookWords(version) {
  const sold = Object.entries(ENCHANTMENTS()).filter(([, e]) => SOLD_BOOKS.includes(e.source) && inVersion({ since: e.soldSince ?? e.since }, version));
  return `${sold.map(([id, e]) => `${e.name} ${idWords(id)} ${e.other ?? ''}`).join(' ')} ${BOOK_LEVELS}`;
}

function scoreItem(query, id, version) {
  const { name, other = '' } = ITEMS()[id];
  return matchName(query, name, `${other} ${idWords(id)} ${id === 'enchanted_book' ? bookWords(version) : ''}`);
}

/** De lo que mejor coincide a lo que menos; lo que no coincide se quita. */
const bestFirst = (scored) =>
  scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((s) => s.id);

/**
 * Lo que se puede buscar con ese texto en esa versión. Sin texto, las metas.
 * @returns {{ id: string, name: string, icon: string }[]}
 */
export function searchWants(query, version) {
  if (!splitWords(query).length) return GOALS().map((g) => wantInfo(g.id));
  const sold = new Set(tradesIn(version).filter(isSale).map((trade) => trade.get.item));
  // Un objeto que tiene su meta (los libros encantados) sale con ella.
  const goalWith = (item) => GOALS().find((g) => g.items.length === 1 && g.items[0] === item)?.id;
  const goals = GOALS().map((g) => ({ id: g.id, score: matchName(query, g.label, `${g.other ?? ''} ${idWords(g.id)}`) }));
  const items = Object.keys(ITEMS())
    .filter((id) => sold.has(id))
    .map((id) => ({ id: goalWith(id) ?? id, score: scoreItem(query, id, version) }));
  return [...new Set(bestFirst([...goals, ...items]))].map(wantInfo);
}

/** Lo que se puede vender con ese texto. Sin texto, todo. */
export function searchSpares(query, version) {
  const all = spareItems(version);
  return splitWords(query).length ? bestFirst(all.map((id) => ({ id, score: scoreItem(query, id, version) }))) : all;
}
