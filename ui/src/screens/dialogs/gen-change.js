// Cuántas marcas se quedarían sin estructura al cambiar la generación de un mundo. Sin DOM.
//
// Es la misma revisión con la que el mapa encuentra las huérfanas (checkMarks, ui/src/map/tiles.mjs),
// hecha antes de cambiar: con la generación de hoy y con la nueva.

import { DIMENSIONS } from '../../../../core/api/contract.mjs';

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
    const marks = (await listMarks(dim)).map(({ type, predX, predZ }) => ({ type, predX, predZ }));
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
  if (!total) return 'Todavía no tienes estructuras marcadas en este mundo: no hay nada que revisar.';
  const one = total === 1;
  if (!orphans) return one ? 'Tu marca se queda igual: su estructura sigue en el mismo lugar.' : `Tus ${total} marcas se quedan igual: sus estructuras siguen en el mismo lugar.`;
  const some = orphans === total ? `Tus ${total} marcas` : `${orphans} de tus ${total} marcas`;
  const head = one ? 'Tu marca quedaría sin estructura' : `${some} ${orphans === 1 ? 'quedaría' : 'quedarían'} sin estructura`;
  if (!already) return `${head}.`;
  if (already === orphans) return `${head}, igual que hoy.`;
  return `${head} (${already} ya ${already === 1 ? 'está' : 'están'} así hoy).`;
}
