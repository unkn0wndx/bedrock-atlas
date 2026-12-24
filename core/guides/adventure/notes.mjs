// Lo que se guarda de "Preparar una aventura" en cada mundo: lo palomeado, si vas solo o con más
// gente y en qué etapa de cada destino te quedaste. Lógica pura.

import { hasEnough, rowId } from './plan.mjs';
import { TRIPS } from './trips.mjs';
import { perLanguage } from '../../i18n/index.mjs';

/**
 * @typedef {{ party: import('./plan.mjs').Party, have: Record<string, number>, stages: Record<string, string> }} AdventureNotes
 *   have: cuántos se palomearon de cada renglón. Si después pide más (de "Vamos varios" a "Voy solo"), deja de estar listo
 */

const KNOWN = perLanguage(() => new Set(TRIPS().flatMap((t) => t.stages.flatMap((s) => s.pack.map((p) => rowId(t.id, s.id, p.item))))));

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

/**
 * Revisa lo guardado: lo dañado o lo que ya no existe se ignora.
 * @param {unknown} saved
 * @returns {AdventureNotes}
 */
export function cleanNotes(saved) {
  const data = isObject(saved) ? saved : {};
  const have = {};
  for (const [id, n] of Object.entries(isObject(data.have) ? data.have : {})) if (KNOWN().has(id) && Number.isInteger(n) && n > 0) have[id] = n;
  const stages = {};
  for (const t of TRIPS()) {
    const at = isObject(data.stages) && Object.hasOwn(data.stages, t.id) ? data.stages[t.id] : null;
    if (t.stages.some((s) => s.id === at)) stages[t.id] = at;
  }
  return { party: data.party === 'team' ? 'team' : 'solo', have, stages };
}

/**
 * @param {AdventureNotes} notes
 * @param {{ id: string, amount: number|null }} row  como se ve ahora
 */
export function toggleRow(notes, row) {
  const { [row.id]: _old, ...others } = notes.have;
  return { ...notes, have: hasEnough(notes.have, row) ? others : { ...others, [row.id]: row.amount ?? 1 } };
}

/** Quita lo palomeado de un destino, para volver a prepararlo. */
export function emptyTrip(notes, trip) {
  const { [trip]: _gone, ...stages } = notes.stages;
  return { ...notes, have: Object.fromEntries(Object.entries(notes.have).filter(([id]) => !id.startsWith(`${trip}/`))), stages };
}

/** @param {AdventureNotes} notes */
export function openStage(notes, trip, stage) {
  return { ...notes, stages: { ...notes.stages, [trip]: stage } };
}
