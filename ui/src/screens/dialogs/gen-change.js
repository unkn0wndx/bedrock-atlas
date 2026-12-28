// Cuántas marcas se quedarían sin estructura al cambiar la generación de un mundo. Sin DOM.
//
// Es la misma revisión con la que el mapa encuentra las huérfanas (checkMarks, ui/src/map/tiles.mjs),
// hecha antes de cambiar: con la generación de hoy y con la nueva.

import { DIMENSIONS } from '../../../../core/api/contract.mjs';
import { t, tn } from '../../../../core/i18n/index.mjs';

/**
 * @param {{
 *   listMarks: (dim: string) => Promise<import('../../../../core/api/contract.mjs').StructureMark[]>,
 *   check: (dim: string, genVersion: string, marks: { type: string, predX: number, predZ: number }[]) => Promise<boolean[]>,
 *   from: string,
 *   to: string,
 * }} input
 * @returns {Promise<{ total: number, orphans: number, already: number }>}
 *   orphans: las que no tendrían estructura con `to`; already: las de esas que tampoco la tienen hoy.
 */
export async function countOrphans({ listMarks, check, from, to }) {
  const result = { total: 0, orphans: 0, already: 0 };
  for (const dim of DIMENSIONS) {
    // Las que agregaste no dependen de la generación: nunca se quedan sin estructura.
    const marks = (await listMarks(dim)).filter((m) => !m.added).map(({ type, predX, predZ }) => ({ type, predX, predZ }));
    if (!marks.length) continue;
    const [today, next] = await Promise.all([check(dim, from, marks), check(dim, to, marks)]);
    result.total += marks.length;
    marks.forEach((_, i) => {
      if (next[i]) return;
      result.orphans++;
      if (!today[i]) result.already++;
    });
  }
  return result;
}

/** El resultado en una frase. */
export function orphansText({ total, orphans, already }) {
  if (!total) return t('Todavía no tienes estructuras marcadas en este mundo: no hay nada que revisar.');
  if (!orphans) return tn(total, 'Tu marca se queda igual: su estructura sigue en el mismo lugar.', 'Tus {n} marcas se quedan igual: sus estructuras siguen en el mismo lugar.');
  const all = orphans === total;
  if (!already) {
    return all
      ? tn(total, 'Tu marca quedaría sin estructura.', 'Tus {n} marcas quedarían sin estructura.')
      : tn(orphans, '{n} de tus {total} marcas quedaría sin estructura.', '{n} de tus {total} marcas quedarían sin estructura.', { total });
  }
  if (already === orphans) {
    return all
      ? tn(total, 'Tu marca quedaría sin estructura, igual que hoy.', 'Tus {n} marcas quedarían sin estructura, igual que hoy.')
      : tn(orphans, '{n} de tus {total} marcas quedaría sin estructura, igual que hoy.', '{n} de tus {total} marcas quedarían sin estructura, igual que hoy.', { total });
  }
  // Aquí las que quedarían sin estructura son al menos dos.
  return all
    ? tn(already, 'Tus {total} marcas quedarían sin estructura ({n} ya está así hoy).', 'Tus {total} marcas quedarían sin estructura ({n} ya están así hoy).', { total })
    : tn(already, '{orphans} de tus {total} marcas quedarían sin estructura ({n} ya está así hoy).', '{orphans} de tus {total} marcas quedarían sin estructura ({n} ya están así hoy).', { orphans, total });
}
