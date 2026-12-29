// Las estructuras que el motor no encontró y tú sí (ADR 0037): qué tipos se pueden agregar, si el
// mapa ya marca una ahí cerca y con qué se guarda. No son marcadores: salen con el ícono de su tipo,
// tienen estado, notas y filtros, y las herramientas las toman en cuenta. Funciones puras
// (added-structures.test.mjs); el diálogo está en screens/map/Dialogs.jsx.

import { dimOfType } from './map-search.mjs';
import { markKey, toItem } from './marks.mjs';
import { STRUCTURE_TYPES, statusChoices, typeInfo } from './structure-types.mjs';
import { NOTE_MAX } from './text-limits.mjs';
import { compareText } from '../../../core/i18n/index.mjs';

/** A menos de esto, una del mismo tipo que ya está en el mapa puede ser la misma. */
export const SAME_BLOCKS = 100;

/**
 * Los tipos que se pueden agregar en una dimensión, por nombre: todos los que la app conoce, también
 * los que el motor nunca calcula (los portales del End) y los de una versión más nueva que la del mapa.
 * @param {'overworld'|'nether'|'end'} dim
 * @returns {{ type: string, label: string }[]}
 */
export function addableTypes(dim) {
  return Object.keys(STRUCTURE_TYPES())
    .filter((type) => dimOfType(type) === dim)
    .map((type) => ({ type, label: typeInfo(type).label }))
    .sort((a, b) => compareText(a.label, b.label));
}

/** Los estados con los que se agrega: "Oculto" se pone después, si hace falta. */
export const newStatuses = () => statusChoices({ added: true }).filter((s) => s.key !== 'hidden');

/**
 * La del mismo tipo más cercana a un punto, si está a menos de SAME_BLOCKS: puede ser la misma.
 * Cuentan las que predice el mapa (donde las corregiste) y las que ya agregaste; una huérfana no:
 * ahí el mapa ya no marca nada.
 * @param {{ type: string, x: number, z: number }} place
 * @param {{ predicted: { x: number, z: number }[], marks: Map<string, any>, orphanKeys: Set<string> }} known
 *   predicted: las de ese tipo que calcula el motor alrededor
 * @returns {{ item: import('./marks.mjs').StructureItem, distance: number }|null}
 */
export function sameNearby({ type, x, z }, { predicted, marks, orphanKeys }) {
  const items = new Map();
  for (const p of predicted) {
    const key = markKey(type, p.x, p.z);
    items.set(key, { ...toItem(type, p.x, p.z, marks.get(key)), predicted: true });
  }
  for (const [key, m] of marks) {
    if (m.type === type && !items.has(key) && !orphanKeys.has(key)) items.set(key, toItem(type, m.predX, m.predZ, m));
  }
  let best = null;
  for (const item of items.values()) {
    const distance = Math.round(Math.hypot(item.x - x, item.z - z));
    if (distance <= SAME_BLOCKS && (!best || distance < best.distance)) best = { item, distance };
  }
  return best;
}

/**
 * La estructura nueva, con una llave que no use otra marca. Su lugar de verdad se guarda aparte
 * (addedPatch), así que si la llave de ese bloque ya es de otra (una que corregiste a otro lado),
 * sirve la del bloque de junto. Una marca huérfana en ese mismo bloque se aprovecha, con su nota.
 * @param {{ type: string, x: number, z: number }} place
 * @param {{ marks: Map<string, any>, orphanKeys: Set<string> }} known
 */
export function addedItem({ type, x, z }, { marks, orphanKeys }) {
  const step = x > 0 ? -1 : 1;
  for (let predX = x; ; predX += step) {
    const key = markKey(type, predX, z);
    const mark = marks.get(key);
    if (!mark) return toItem(type, predX, z, null);
    const item = toItem(type, predX, z, mark, orphanKeys.has(key));
    if (item.orphan && item.x === x && item.z === z) return item;
  }
}

/** Lo que se guarda al agregarla. */
export function addedPatch({ x, y, z, status, note }) {
  return { added: true, status, realX: x, realY: y, realZ: z, ...(note ? { note } : {}) };
}

/** Estados que no dicen que la hayas visto. */
const NOT_SEEN = ['unchecked', 'missing', 'hidden'];

/**
 * "Es esa": lo que escribiste pasa a la que ya estaba en el mapa, sin quitarle nada de lo que tenía.
 * @param {import('./marks.mjs').StructureItem} item
 * @param {{ y: number|null, status: string, note: string|null }} values
 */
export function samePatch(item, { y, status, note }) {
  const patch = {};
  if (NOT_SEEN.includes(item.status) && status !== item.status) patch.status = status;
  if (note) patch.note = item.mark?.note ? `${item.mark.note}\n${note}`.slice(0, NOTE_MAX) : note;
  if (y !== null && item.mark?.realY == null) Object.assign(patch, { realX: item.x, realY: y, realZ: item.z });
  return patch;
}

/** Con qué se deja una marca como estaba antes de un cambio (o de quitarla). */
export function markFields(mark) {
  const { status, realX, realY, realZ, note, photos = [], genVersion, added } = mark;
  return { status, realX, realY, realZ, note, photos, genVersion, ...(added ? { added: true } : {}) };
}
