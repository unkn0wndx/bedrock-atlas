// i18n: archivo sin textos
import { MARKER_BATCH_MAX } from '../../../core/api/contract.mjs';

/**
 * Una lista en partes del tamaño que se puede guardar de una vez (marks.setMany, markers.createMany…).
 * @template T
 * @param {T[]} list
 * @returns {T[][]}
 */
export function inBatches(list, size = MARKER_BATCH_MAX) {
  const parts = [];
  for (let i = 0; i < list.length; i += size) parts.push(list.slice(i, i + size));
  return parts;
}
