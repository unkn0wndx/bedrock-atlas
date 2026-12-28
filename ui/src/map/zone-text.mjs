// Lo que dice "En esta zona" (panel del mapa y su resumen en el teléfono). De lejos, algunos tipos no
// se calculan y de esos solo se ven los que ya marcaste: se dicen aparte, para que no parezca que son
// todos los que hay. Con `onlyMarked` (un mundo hecho a mano) no se calcula ninguno.
// Funciones puras (zone-text.test.mjs).

import { listAnd, t, tn } from '../../../core/i18n/index.mjs';

/** Cuántas son de los tipos que se calculan a este acercamiento y cuántas solo se ven por estar marcadas. */
function zoneCounts(items, farTypes, onlyMarked) {
  const marked = onlyMarked ? items.length : items.filter((it) => farTypes?.has(it.type)).length;
  return { counted: items.length - marked, marked };
}

/** false si a este acercamiento no hay qué contar: "0 de 0" no dice nada. */
export const canCount = (progress, farTypes, onlyMarked = false) => !onlyMarked && (progress.total > 0 || !farTypes?.size);

/**
 * "En esta zona: 8 estructuras y 2 marcadores".
 * @param {{ items: { type: string }[], markers: object[], farTypes: Set<string>|null, filtered: boolean, onlyMarked?: boolean }} zone
 */
export function zoneTitle({ items, markers, farTypes, filtered, onlyMarked = false }) {
  const { counted, marked } = zoneCounts(items, farTypes, onlyMarked);
  const seen = [];
  if (counted || (!farTypes?.size && !onlyMarked)) seen.push(tn(counted, '{n} estructura', '{n} estructuras'));
  if (marked) seen.push(tn(marked, '{n} estructura que ya marcaste', '{n} estructuras que ya marcaste'));
  if (markers.length) seen.push(tn(markers.length, '{n} marcador', '{n} marcadores'));
  if (!seen.length) return onlyMarked ? nothingMarked() : t('En esta zona: acércate para ver las estructuras');
  return filtered ? t('En esta zona: {counts} (con filtro)', { counts: listAnd(seen) }) : t('En esta zona: {counts}', { counts: listAnd(seen) });
}

const nothingMarked = () => t('En esta zona: todavía no marcas nada');

/** "3 de 14 revisadas", debajo del título en una ventana chica. Null si no hay qué contar. */
export const zoneProgress = ({ progress, farTypes, onlyMarked = false }) =>
  progress.total > 0 && canCount(progress, farTypes, onlyMarked) ? t('{checked} de {total} revisadas', { checked: progress.checked, total: progress.total }) : null;

/**
 * Desde dónde se miden y se ordenan las distancias: "Tú", si dijiste que estás en la dimensión que se ve, o el
 * centro del mapa. Null si todavía no se sabe.
 * @param {{ dim: string, x: number, z: number }|null|undefined} me
 * @param {string} dim
 * @param {{ x: number, z: number }|null} center
 * @returns {{ x: number, z: number, me: boolean }|null}
 */
export function measureFrom(me, dim, center) {
  if (me?.dim === dim) return { x: me.x, z: me.z, me: true };
  return center && { x: center.x, z: center.z, me: false };
}

/** Se dice una sola vez, arriba de la lista. */
export const measuredFromText = ({ me }) => (me ? t('Distancias desde donde estás') : t('Distancias desde el centro del mapa'));
