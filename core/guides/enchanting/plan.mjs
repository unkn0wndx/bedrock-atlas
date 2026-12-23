// Los pasos en el yunque para lo que elegiste, y qué hace falta juntar. Funciones puras.

import { ANVIL_LIMIT, searchOrders, usePenalty } from './anvil.mjs';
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
 * @typedef {{ left: Piece, right: Piece, cost: number, over: boolean }} Step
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
 * El orden que gasta menos niveles.
 * @param {Record<string, number>} picks  encantamiento → nivel
 * @param {number} uses  veces que el objeto ya pasó por el yunque
 * @returns {AnvilPlan|null}  null si no hay nada elegido
 */
export function anvilPlan(picks, uses = 0) {
  const chosen = Object.entries(picks);
  if (!chosen.length) return null;
  // Un libro que solo se encuentra en un nivel más bajo se arma antes, juntando iguales.
  const books = chosen.map(([id, level]) => ({ value: ENCHANTMENTS[id].book * level, uses: level - booksFor(id, level).level }));
  const find = searchOrders(books, { uses });
  const best = find();
  const order = best ?? searchOrders(books, { uses, limit: Infinity })();

  /** @type {Step[]} */
  const steps = [];
  const add = (left, right, cost, enchants) => {
    steps.push({ left, right, cost, over: cost > ANVIL_LIMIT });
    return { kind: left.kind, enchants, from: steps.length };
  };
  const makeBook = (id, level) => {
    const { level: found } = booksFor(id, level);
    if (level === found) return { kind: 'book', enchants: [[id, level]], from: null };
    const [left, right] = [makeBook(id, level - 1), makeBook(id, level - 1)];
    return add(left, right, ENCHANTMENTS[id].book + 2 * usePenalty(level - 1 - found), [[id, level]]);
  };
  const walk = (tree) => {
    if ('item' in tree) return { kind: 'item', enchants: [], from: null };
    if ('book' in tree) return makeBook(...chosen[tree.book]);
    const left = walk(tree.left);
    const right = walk(tree.right);
    return add(left, right, tree.cost, [...left.enchants, ...right.enchants]);
  };
  walk(order.tree);

  return {
    steps,
    total: steps.reduce((sum, s) => sum + s.cost, 0),
    maxStep: Math.max(...steps.map((s) => s.cost)),
    possible: Boolean(best),
    drop: best ? [] : whatToDrop(chosen.map(([id]) => id), find),
  };
}

/** Lo menos que hay que quitar para que quepa. Primero las maldiciones; luego, lo que más ahorra. */
function whatToDrop(ids, find) {
  const all = (1 << ids.length) - 1;
  const options = [];
  for (let keep = 1; keep < all; keep++) {
    const out = ids.filter((_, i) => !(keep & (1 << i)));
    if (options.length && out.length > options[0].ids.length) continue;
    const order = find(keep);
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
    const { note, places } = BOOK_SOURCES[e.source];
    return {
      id,
      label: enchantLabel(id, need.level),
      amount: need.amount,
      // La mesa no da todos los niveles más altos (Carga rápida III, por ejemplo): siempre se
      // llega juntando iguales.
      note: e.source === 'common' && need.level > 1 ? 'De un bibliotecario, o de la mesa juntando iguales.' : note,
      places: places.filter((p) => inVersion(p, version)).map(({ kind, id: place, dim }) => ({ kind, id: place, dim })),
    };
  });
}

/** El nombre del objeto con su artículo, para un paso: "la espada". */
export function pieceName(itemId) {
  return ITEMS[itemId].piece;
}
