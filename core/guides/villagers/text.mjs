// Cómo se dice un intercambio: precio, a cuántos les toca y desde qué nivel. Lógica pura.

import { ITEMS } from './items.mjs';
import { VILLAGER_TYPES, levelName } from './jobs.mjs';
import { isSale } from './trades.mjs';
import { inSentence } from '../names.mjs';
import { listAnd, listOr, perLanguage, t, tn } from '../../i18n/index.mjs';

/** @typedef {import('./trades.mjs').Trade} Trade @typedef {import('./trades.mjs').Part} Part */

/** "24" o, si el precio cambia de un aldeano a otro, "18-32". */
export const amount = (part) => (part.max ? `${part.n}-${part.max}` : String(part.n));

/** "Papel × 24"; sin el número si es uno. */
export function partText(part) {
  const { name } = ITEMS()[part.item];
  return part.max || part.n > 1 ? `${name} × ${amount(part)}` : name;
}

/** Lo que se da además de esmeraldas, dicho completo. */
const PLUS_TEXT = perLanguage(() => ({
  book: t('un libro'),
  compass: t('una brújula'),
  gravel: t('10 de grava'),
  arrow: t('5 flechas'),
  cod: t('6 bacalaos crudos'),
  salmon: t('6 salmones crudos'),
}));

/** Lo que cuesta o lo que te da: "Cuesta 5 esmeraldas", "Te da 1 esmeralda". */
export function priceText(trade) {
  if (!isSale(trade)) return tn(trade.get.n, 'Te da {n} esmeralda', 'Te da {n} esmeraldas');
  const [{ n, max }, plus] = trade.give;
  if (!plus) return max ? t('Cuesta de {min} a {max} esmeraldas', { min: n, max }) : tn(n, 'Cuesta {n} esmeralda', 'Cuesta {n} esmeraldas');
  const extra = PLUS_TEXT()[plus.item];
  return max ? t('Cuesta de {min} a {max} esmeraldas y {extra}', { min: n, max, extra }) : tn(n, 'Cuesta {n} esmeralda y {extra}', 'Cuesta {n} esmeraldas y {extra}', { extra });
}

/** Todo el intercambio en una frase, para lectores de pantalla. */
export function tradeText(trade) {
  return t('Das {give}. Recibes {get}.', { give: listAnd(trade.give.map(partText)), get: partText(trade.get) });
}

/** Cuántos aldeanos lo ofrecen: "Le toca a 1 de cada 2"; si cambia con el nivel, "a 1 de cada 2 o 3, según el nivel". */
function oddsText(all) {
  const [[n]] = all;
  const totals = [...new Set(all.map(([, of]) => String(of)))];
  if (totals.length === 1) return t('Le toca a {n} de cada {total}.||cuántos aldeanos ofrecen este intercambio', { n, total: totals[0] });
  return t('Le toca a {n} de cada {totals}, según el nivel.||cuántos aldeanos ofrecen este intercambio; totals: "2 o 3"', { n, totals: listOr(totals) });
}

/**
 * Lo que conviene saber además del precio.
 * @param {[number, number][]} [odds]  si el renglón junta varios niveles, los de cada uno (mergeLevels)
 * @returns {string[]}
 */
export function tradeNotes(trade, odds = trade.odds ? [trade.odds] : []) {
  const notes = [];
  if (trade.types) notes.push(t('Puede venderlo el de {places}.||places: de dónde es el aldeano, como "llanuras o desierto"', { places: listOr(trade.types.map((type) => VILLAGER_TYPES()[type])) }));
  if (odds.length) notes.push(oddsText(odds));
  if (trade.note) notes.push(trade.note);
  return notes;
}

/** "Desde Experto (nivel 4)"; si se repite en varios, "De Novato a Experto (niveles 1 a 4)". */
export function levelsText(levels) {
  const [first] = levels;
  const last = levels.at(-1);
  if (first == null) return null;
  if (first === last) return t('Desde {name} (nivel {level})', { name: levelName(first), level: first });
  return t('De {name} a {lastName} (niveles {level} a {lastLevel})', { name: levelName(first), lastName: levelName(last), level: first, lastLevel: last });
}

/** "Losa de madera × 4 y estantería": lo que lleva un bloque. */
export function recipeText(recipe) {
  return listAnd(recipe.map(partText).map((text, i) => (i ? inSentence(text) : text)));
}

/**
 * Junta el mismo intercambio cuando se repite en niveles seguidos (el libro encantado del
 * bibliotecario). `odds`: a cuántos les toca en cada nivel, si no es a todos.
 * @param {Trade[]} trades
 * @returns {{ trade: Trade, levels: number[], odds: [number, number][] }[]}
 */
export function mergeLevels(trades) {
  const rows = [];
  const last = new Map();
  for (const trade of trades) {
    const key = tradeText(trade) + (isSale(trade) ? '' : (trade.note ?? ''));
    const row = last.get(key);
    // Con otro "1 de cada" no se podría decir en una frase (oddsText).
    if (row && row.odds.length && trade.odds?.[0] === row.odds[0][0] && trade.level === row.levels.at(-1) + 1) {
      row.levels.push(trade.level);
      row.odds.push(trade.odds);
    } else {
      const next = { trade: trade, levels: [trade.level], odds: trade.odds ? [trade.odds] : [] };
      last.set(key, next);
      rows.push(next);
    }
  }
  return rows;
}
