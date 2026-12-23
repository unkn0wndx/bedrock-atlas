// Lo que llevas elegido en la guía de encantamientos: objeto, encantamientos y lo que ya tienes.
// Funciones puras; se guarda con useGuideMemory.

import { availability } from '../version.mjs';
import { conflicts } from './anvil.mjs';
import { ENCHANTMENTS, ITEMS } from './data.mjs';

/** Con 6 usos el puro cargo pasa del límite: ya no se le puede poner nada. */
export const MAX_ITEM_USES = 6;

/**
 * @typedef {object} ItemChoice
 * @property {Record<string, number>} picks  encantamiento → nivel
 * @property {number} uses    veces que el objeto ya pasó por el yunque (0 a MAX_ITEM_USES)
 * @property {string[]} have  lo palomeado: libros (por encantamiento) y 'levels'
 *
 * @typedef {object} Choices
 * @property {import('./data.mjs').ItemId|null} item  el que se está viendo
 * @property {boolean} anvil  ya tienes yunque (sirve para todos los objetos)
 * @property {Partial<Record<import('./data.mjs').ItemId, ItemChoice>>} items
 */

/** @type {ItemChoice} */
const EMPTY = Object.freeze({ picks: Object.freeze({}), uses: 0, have: Object.freeze([]) });

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

/** El id si es un objeto de la guía; si no, null. */
export function knownItem(id) {
  return typeof id === 'string' && Object.hasOwn(ITEMS, id) ? id : null;
}

/** Revisa lo guardado: lo que no se entiende, no va en ese objeto o choca, se quita. */
export function cleanChoices(saved) {
  const from = isObject(saved) ? saved : {};
  const items = {};
  for (const id of Object.keys(ITEMS)) {
    const was = isObject(from.items) && Object.hasOwn(from.items, id) ? from.items[id] : null;
    if (!isObject(was)) continue;
    const picks = {};
    for (const [e, level] of Object.entries(isObject(was.picks) ? was.picks : {})) {
      const fits = ITEMS[id].accepts.includes(e) && !Object.keys(picks).some((other) => conflicts(e, other));
      if (fits && Number.isInteger(level) && level >= 1) picks[e] = Math.min(level, ENCHANTMENTS[e].max);
    }
    const uses = Number.isInteger(was.uses) ? Math.min(Math.max(was.uses, 0), MAX_ITEM_USES) : 0;
    const have = Array.isArray(was.have) ? [...new Set(was.have)].filter((h) => h === 'levels' || (typeof h === 'string' && Object.hasOwn(picks, h))) : [];
    items[id] = { picks, uses, have };
  }
  return { item: knownItem(from.item), anvil: from.anvil === true, items };
}

/** Lo elegido para un objeto. */
export function choiceFor(choices, item) {
  return choices.items[item] ?? EMPTY;
}

/** Un cambio en lo elegido: lo que ya tenías de un libro que cambió, y los niveles, se despaloma. */
function withPicks(choices, item, picks) {
  const was = choiceFor(choices, item);
  const have = was.have.filter((h) => h !== 'levels' && picks[h] && picks[h] === was.picks[h]);
  return { ...choices, items: { ...choices.items, [item]: { ...was, picks, have } } };
}

/** Prende o apaga un encantamiento. Al prenderlo va en su nivel más alto. */
export function togglePick(choices, item, id) {
  const { [id]: on, ...others } = choiceFor(choices, item).picks;
  if (on) return withPicks(choices, item, others);
  if (!ITEMS[item].accepts.includes(id) || Object.keys(others).some((o) => conflicts(id, o))) return choices;
  return withPicks(choices, item, { ...others, [id]: ENCHANTMENTS[id].max });
}

export function setLevel(choices, item, id, level) {
  const { picks } = choiceFor(choices, item);
  if (!picks[id]) return choices;
  return withPicks(choices, item, { ...picks, [id]: Math.min(Math.max(level, 1), ENCHANTMENTS[id].max) });
}

/** Cambia todo lo elegido por una combinación (o por nada, con {}). */
export function setPicks(choices, item, picks) {
  return withPicks(choices, item, { ...picks });
}

export function setUses(choices, item, uses) {
  const was = choiceFor(choices, item);
  return { ...choices, items: { ...choices.items, [item]: { ...was, uses, have: was.have.filter((h) => h !== 'levels') } } };
}

/** Palomea algo de "Lo que necesitas": 'anvil', 'levels' o un libro. */
export function toggleHave(choices, item, id) {
  if (id === 'anvil') return { ...choices, anvil: !choices.anvil };
  const was = choiceFor(choices, item);
  const have = was.have.includes(id) ? was.have.filter((h) => h !== id) : [...was.have, id];
  return { ...choices, items: { ...choices.items, [item]: { ...was, have } } };
}

/** Solo lo que existe en esa versión. Lo demás no se borra: sigue ahí si cambias de versión. */
export function picksIn(picks, version) {
  return Object.fromEntries(Object.entries(picks).filter(([id]) => availability(ENCHANTMENTS[id], version) === 'yes'));
}

/** Las combinaciones recomendadas de un objeto, con lo que hay en esa versión. */
export function combosFor(item, version) {
  const combos = ITEMS[item].combos.map((c) => ({ ...c, picks: picksIn(c.picks, version) }));
  // En una versión vieja dos caminos pueden quedar iguales: basta uno.
  return combos.filter((c, i) => !combos.slice(0, i).some((other) => isCombo(c.picks, other.picks)));
}

/** true si lo elegido es justo esa combinación. */
export function isCombo(picks, wanted) {
  const ids = Object.keys(picks);
  return ids.length === Object.keys(wanted).length && ids.every((id) => picks[id] === wanted[id]);
}

/**
 * @typedef {object} Option  un encantamiento que acepta el objeto
 * @property {string} id
 * @property {boolean} on
 * @property {number} level      el elegido, o el más alto
 * @property {string[]} blockedBy  con cuáles de los elegidos choca
 * @property {boolean} exists     si ya está en esa versión
 */

/** Los encantamientos que acepta un objeto, con lo que se puede hacer con cada uno. */
export function optionsFor(item, picks, version) {
  const chosen = picksIn(picks, version);
  return ITEMS[item].accepts.map((id) => ({
    id,
    on: Object.hasOwn(chosen, id),
    level: chosen[id] ?? ENCHANTMENTS[id].max,
    blockedBy: Object.keys(chosen).filter((other) => conflicts(id, other)),
    exists: availability(ENCHANTMENTS[id], version) === 'yes',
  }));
}
