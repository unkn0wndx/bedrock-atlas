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

/** Resumen corto para el panel de abajo del teléfono. */
export function zoneSummary({ items, farTypes, progress, onlyMarked = false }) {
  const { counted, marked } = zoneCounts(items, farTypes, onlyMarked);
  if (!canCount(progress, farTypes, onlyMarked)) {
    if (marked) return tn(marked, 'En esta zona: {n} estructura que ya marcaste', 'En esta zona: {n} estructuras que ya marcaste');
    return onlyMarked ? nothingMarked() : t('En esta zona: acércate para ver las estructuras');
  }
  return tn(counted, 'En esta zona: {n} estructura · {checked} de {total} revisadas', 'En esta zona: {n} estructuras · {checked} de {total} revisadas', { checked: progress.checked, total: progress.total });
}
