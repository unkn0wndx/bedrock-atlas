// Cómo se dice un intercambio: precio, a cuántos les toca y desde qué nivel. Lógica pura.

import { ITEMS } from './items.mjs';
import { VILLAGER_TYPES, levelName } from './jobs.mjs';
import { isSale } from './trades.mjs';

/** @typedef {import('./trades.mjs').Trade} Trade @typedef {import('./trades.mjs').Part} Part */

const list = new Intl.ListFormat('es', { type: 'conjunction' });
const options = new Intl.ListFormat('es', { type: 'disjunction' });

/** "24" o, si el precio cambia de un aldeano a otro, "18-32". */
export const amount = (part) => (part.max ? `${part.n}-${part.max}` : String(part.n));

/** "Papel × 24"; sin el número si es uno. */
export function partText(part) {
  const { name } = ITEMS[part.item];
  return part.max || part.n > 1 ? `${name} × ${amount(part)}` : name;
}

function emeralds(part) {
  if (part.max) return `de ${part.n} a ${part.max} esmeraldas`;
  return part.n === 1 ? '1 esmeralda' : `${part.n} esmeraldas`;
}

/** Lo que se da además de esmeraldas, dicho completo. */
const PLUS_TEXT = {
  book: 'un libro',
  compass: 'una brújula',
  gravel: '10 de grava',
  arrow: '5 flechas',
  cod: '6 bacalaos crudos',
  salmon: '6 salmones crudos',
};

/** Lo que cuesta o lo que te da: "Cuesta 5 esmeraldas", "Te da 1 esmeralda". */
export function priceText(trade) {
  if (!isSale(trade)) return `Te da ${emeralds(trade.get)}`;
  const [price, plus] = trade.give;
  return `Cuesta ${emeralds(price)}${plus ? ` y ${PLUS_TEXT[plus.item]}` : ''}`;
}

/** Todo el intercambio en una frase, para lectores de pantalla. */
export function tradeText(trade) {
  return `Das ${trade.give.map(partText).join(' y ')}. Recibes ${partText(trade.get)}.`;
}

/** "Le toca a 1 de cada 2"; si cambia con el nivel, "a 1 de cada 2 o 3, según el nivel". */
function oddsText(all) {
  const parts = [...new Set(all.map(([n, of]) => `${n} de cada ${of}`))];
  if (parts.length === 1) return `Le toca a ${parts[0]}.`;
  const totals = [...new Set(all.map(([, of]) => String(of)))];
  const same = all.every(([n]) => n === all[0][0]);
  return `Le toca a ${same ? `${all[0][0]} de cada ${options.format(totals)}` : options.format(parts)}, según el nivel.`;
}

/**
 * Lo que conviene saber además del precio.
 * @param {[number, number][]} [odds]  si el renglón junta varios niveles, los de cada uno (mergeLevels)
 * @returns {string[]}
 */
export function tradeNotes(trade, odds = trade.odds ? [trade.odds] : []) {
  const notes = [];
  if (trade.types) notes.push(`Puede venderlo el de ${options.format(trade.types.map((t) => VILLAGER_TYPES[t]))}.`);
  if (odds.length) notes.push(oddsText(odds));
  if (trade.note) notes.push(trade.note);
  return notes;
}

/** "Desde Experto (nivel 4)"; si se repite en varios, "De Novato a Experto (niveles 1 a 4)". */
export function levelsText(levels) {
  const [first] = levels;
  const last = levels.at(-1);
  if (first == null) return null;
  return first === last ? `Desde ${levelName(first)} (nivel ${first})` : `De ${levelName(first)} a ${levelName(last)} (niveles ${first} a ${last})`;
}

/** "Losa de madera × 4 y estantería": lo que lleva un bloque. */
export function recipeText(recipe) {
  // Solo la primera letra: "Vara de Blaze" conserva la suya.
  const texts = recipe.map(partText);
  return list.format(texts.map((t, i) => (i ? t[0].toLowerCase() + t.slice(1) : t)));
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
  for (const t of trades) {
    const key = tradeText(t) + (isSale(t) ? '' : (t.note ?? ''));
    const row = last.get(key);
    if (row && row.odds.length && t.odds && t.level === row.levels.at(-1) + 1) {
      row.levels.push(t.level);
      row.odds.push(t.odds);
    } else {
      const next = { trade: t, levels: [t.level], odds: t.odds ? [t.odds] : [] };
      last.set(key, next);
      rows.push(next);
    }
  }
  return rows;
}
