// Lo que llevas de los logros. Van con tu cuenta y no con un mundo, así que se anotan una vez por
// dispositivo; solo las paradas de los que piden un mismo mundo (`oneWorld`) se anotan en cada uno.

import { inVersion } from '../version.mjs';
import { COLLECTIONS, SINGLES, goalById } from './goals.mjs';

/**
 * @typedef {{ done: string[], stops: Record<string, string[]> }} Progress
 *   done: logros que ya tienes. stops: colección → paradas palomeadas
 */

/** Las paradas de esa colección que se guardan aquí: en el dispositivo o en el mundo. */
const cleanStops = (saved, oneWorld) =>
  Object.fromEntries(
    COLLECTIONS()
      .filter((g) => Boolean(g.oneWorld) === oneWorld)
      .map((g) => [g.id, Array.isArray(saved?.[g.id]) ? g.stops.map((s) => s.id).filter((id) => saved[g.id].includes(id)) : []]),
  );

const cleanWith = (oneWorld) => (saved) => ({
  done: !oneWorld && Array.isArray(saved?.done) ? [...COLLECTIONS(), ...SINGLES()].map((g) => g.id).filter((id) => saved.done.includes(id)) : [],
  stops: cleanStops(saved?.stops, oneWorld),
});

/** Lo guardado en el dispositivo, sin lo dañado. @type {(saved: unknown) => Progress} */
export const cleanDevice = cleanWith(false);
/** Lo guardado en un mundo. @type {(saved: unknown) => Progress} */
export const cleanWorld = cleanWith(true);

const toggled = (list, id) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

export const toggleDone = (progress, id) => ({ ...progress, done: toggled(progress.done, id) });
export const toggleStop = (progress, goal, stop) => ({ ...progress, stops: { ...progress.stops, [goal]: toggled(progress.stops[goal] ?? [], stop) } });

/** Palomea o quita un logro según se completaron sus paradas, sin tocar el que se palomeó a mano. */
export function settle(device, goal, before, after) {
  const { need } = goalById(goal);
  const full = after >= need;
  if (full === (before >= need) || full === device.done.includes(goal)) return device;
  return toggleDone(device, goal);
}

/** Los logros que se pueden sacar en esa versión. */
export const goalsAt = (version) => ({
  collections: COLLECTIONS().filter((g) => inVersion(g, version)),
  singles: SINGLES().filter((g) => inVersion(g, version)),
  /** Los que llegan en otra versión. */
  later: [...COLLECTIONS(), ...SINGLES()].filter((g) => !inVersion(g, version)).length,
});

export const stopsAt = (goal, version) => goal.stops.filter((s) => inVersion(s, version));

/** La parada que sigue: la primera sin palomear. Null si ya están las que pide. */
export function nextStop(goal, have, version) {
  if (have.length >= goal.need) return null;
  return stopsAt(goal, version).find((s) => !have.includes(s.id)) ?? null;
}

/** Lo que falta, en orden: primero los que se cumplen en un lugar y luego los de varios. */
export function pending(version, done) {
  const { collections, singles } = goalsAt(version);
  return [...singles, ...collections].filter((g) => !done.includes(g.id));
}

/** Con qué se abre la pantalla: `{ goal }`, el id de un logro. Lo que no se conoce se ignora. */
export const openedGoal = (params) => goalById(params?.goal)?.id ?? null;
