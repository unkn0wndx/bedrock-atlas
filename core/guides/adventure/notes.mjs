// Lo que se guarda de "Preparar una aventura" en cada mundo: lo palomeado, si vas solo o con más
// gente y en qué etapa de cada destino te quedaste. Lógica pura.

import { rowId } from './plan.mjs';
import { TRIPS } from './trips.mjs';

/** @typedef {{ party: import('./plan.mjs').Party, have: string[], stages: Record<string, string> }} AdventureNotes */

const KNOWN = new Set(TRIPS.flatMap((t) => t.stages.flatMap((s) => s.pack.map((p) => rowId(t.id, s.id, p.item)))));

/**
 * Revisa lo guardado: lo dañado o lo que ya no existe se ignora.
 * @param {unknown} saved
 * @returns {AdventureNotes}
 */
export function cleanNotes(saved) {
  const data = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  const have = Array.isArray(data.have) ? [...new Set(data.have)].filter((id) => KNOWN.has(id)) : [];
  const stages = {};
  for (const t of TRIPS) {
    const at = data.stages && typeof data.stages === 'object' && Object.hasOwn(data.stages, t.id) ? data.stages[t.id] : null;
    if (t.stages.some((s) => s.id === at)) stages[t.id] = at;
  }
  return { party: data.party === 'team' ? 'team' : 'solo', have, stages };
}

/** @param {AdventureNotes} notes */
export function toggleRow(notes, id) {
  const have = notes.have.includes(id) ? notes.have.filter((x) => x !== id) : [...notes.have, id];
  return { ...notes, have };
}

/** Quita lo palomeado de un destino, para volver a prepararlo. */
export function emptyTrip(notes, trip) {
  const { [trip]: _gone, ...stages } = notes.stages;
  return { ...notes, have: notes.have.filter((id) => !id.startsWith(`${trip}/`)), stages };
}

/** @param {AdventureNotes} notes */
export function openStage(notes, trip, stage) {
  return { ...notes, stages: { ...notes.stages, [trip]: stage } };
}
