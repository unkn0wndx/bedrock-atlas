// Los pasos en el yunque para lo que elegiste, y qué hace falta juntar. Funciones puras.

import { ANVIL_LIMIT, mergeEnchants, searchOrders } from './anvil.mjs';
import { BOOK_SOURCES, ENCHANTMENTS, ITEMS } from './data.mjs';
import { inVersion } from '../version.mjs';

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];

/** "Filo V"; los de un solo nivel van sin número, como en el juego. */
export function enchantLabel(id, level) {
  const { name, max } = ENCHANTMENTS[id];
  return max === 1 ? name : `${name} ${ROMAN[level]}`;
}

export function levelLabel(level) {
  return ROMAN[level];
}

/** "a, b y c" ("e" antes de un sonido de i). */
export function joinNames(names) {
  if (names.length < 2) return names.join('');
  const last = names.at(-1);
  return `${names.slice(0, -1).join(', ')} ${/^h?i(?!e)/i.test(last) ? 'e' : 'y'} ${last}`;
}

/**
 * Algo que se pone en el yunque.
 * @typedef {object} Piece
 * @property {'item'|'book'} kind
 * @property {[string, number][]} enchants  [encantamiento, nivel] que trae puestos
 * @property {number|null} from  el paso del que salió, o null si es lo que tenías
 *
 * @typedef {{ left: Piece, right: Piece, result: Piece, cost: number, over: boolean }} Step
 *   over: pasa del límite del juego ("¡Demasiado caro!")
 *
 * @typedef {object} AnvilPlan
 * @property {Step[]} steps
 * @property {number} total
 * @property {number} maxStep
 * @property {boolean} possible   false: con todos, alguna unión sale demasiado cara
 * @property {{ ids: string[], total: number }[]} drop  si no se puede: qué quitar para que quepa,
 *   lo menos posible, y cuánto costaría el resto
 */

/** Cuántos libros del nivel que se encuentra hacen falta para uno de `level`. */
export function booksFor(id, level) {
  const found = Math.min(level, ENCHANTMENTS[id].bookMax ?? level);
  return { level: found, amount: 2 ** (level - found) };
}

/**
 * Cuántas veces puede haberse unido ya un libro de ese nivel: las que hay desde el nivel I. Es 0 si
 * no hay nada que juntar, o si los pasos ya incluyen armarlo (`bookMax`).
 */
export function maxMade(id, level) {
  return ENCHANTMENTS[id].bookMax ? 0 : level - 1;
}

/**
 * El orden que gasta menos niveles.
 * @param {Record<string, number>} picks  encantamiento → nivel
 * @param {number} [uses]  veces que el objeto ya pasó por el yunque
 * @param {Record<string, number>} [made]  encantamiento → veces que su libro ya se unió. Solo cuenta
 *   lo que encarece de aquí en adelante, no lo que se pagó por armarlo.
 * @returns {AnvilPlan|null}  null si no hay nada elegido
 */
export function anvilPlan(picks, uses = 0, made = {}) {
  const ids = Object.keys(picks);
  if (!ids.length) return null;
  const books = ids.flatMap((id) => {
    const { level, amount } = booksFor(id, picks[id]);
    const book = { id, level, value: ENCHANTMENTS[id].book * level, uses: made[id] ?? 0, copy: amount > 1 };
    return Array.from({ length: amount }, () => book);
  });
  const find = searchOrders(books, { uses });
  const best = find();
  const order = best ?? searchOrders(books, { uses, limit: Infinity })();

  /** @type {Step[]} */
  const steps = [];
  const walk = (tree) => {
    if ('item' in tree) return { kind: 'item', enchants: [], from: null };
    if ('book' in tree) return { kind: 'book', enchants: [[books[tree.book].id, books[tree.book].level]], from: null };
    const left = walk(tree.left);
    const right = walk(tree.right);
    const merged = mergeEnchants(Object.fromEntries(left.enchants), Object.fromEntries(right.enchants));
    const result = { kind: left.kind, enchants: Object.entries(merged.result), from: steps.length + 1 };
    steps.push({ left, right, result, cost: tree.cost, over: tree.cost > ANVIL_LIMIT });
    return result;
  };
  walk(order.tree);

  return {
    steps,
    total: steps.reduce((sum, s) => sum + s.cost, 0),
    maxStep: Math.max(...steps.map((s) => s.cost)),
    possible: Boolean(best),
    drop: best ? [] : whatToDrop(ids, books, find),
  };
}

/** Lo menos que hay que quitar para que quepa. Primero las maldiciones; luego, lo que más ahorra. */
function whatToDrop(ids, books, find) {
  const all = (1 << ids.length) - 1;
  const bits = (kept) => books.reduce((set, b, i) => (kept.includes(b.id) ? set | (1 << i) : set), 0);
  const options = [];
  for (let keep = 1; keep < all; keep++) {
    const out = ids.filter((_, i) => !(keep & (1 << i)));
    if (options.length && out.length > options[0].ids.length) continue;
    const order = find(bits(ids.filter((id) => !out.includes(id))));
    if (!order) continue;
    if (options.length && out.length < options[0].ids.length) options.length = 0;
    options.push({ ids: out, total: order.total });
  }
  const curses = (o) => o.ids.filter((id) => ENCHANTMENTS[id].curse).length;
  return options.sort((a, b) => curses(b) - curses(a) || a.total - b.total);
}

/**
 * Los libros que hay que juntar, con de dónde salen y dónde buscarlos.
 * @param {Record<string, number>} picks
 * @param {string|null} version  la del juego: un lugar que todavía no existe no se ofrece
 */
export function booksNeeded(picks, version) {
  return Object.entries(picks).map(([id, level]) => {
    const e = ENCHANTMENTS[id];
    const need = booksFor(id, level);
    const { note, unsold, places } = BOOK_SOURCES[e.source];
    const sold = inVersion({ since: e.soldSince }, version);
    return {
      id,
      label: enchantLabel(id, need.level),
      amount: need.amount,
      // La mesa no da todos los niveles más altos (Carga rápida III, por ejemplo): siempre se
      // llega juntando iguales.
      note: e.source === 'common' && need.level > 1 ? 'De un bibliotecario, o de la mesa juntando iguales.' : sold ? note : unsold,
      places: places.filter((p) => inVersion(p, version) && (sold || p.id !== 'village')).map(({ kind, id: place, dim }) => ({ kind, id: place, dim })),
    };
  });
}

/** El nombre del objeto con su artículo, para un paso: "la espada". */
export function pieceName(itemId) {
  return ITEMS[itemId].piece;
}
