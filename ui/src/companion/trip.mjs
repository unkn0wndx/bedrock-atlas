// El viaje que enseña la ventana compañera: hacia dónde, cuánto falta, cuánto llevas y si ya llegaste.
// También a dónde se puede ir desde ahí. Funciones puras (trip.test.mjs).

import { bearing, distance, pointInDim } from '../../../core/tools/index.mjs';
import { hereResult, isSamePlace } from '../map/here-tool.mjs';

/** A estos bloques o menos ya se ve el lugar: cuenta como haber llegado. */
export const ARRIVE_BLOCKS = 8;
/** Lo mismo en el Nether si el destino está en la superficie: cada bloque de ahí son ocho afuera. */
const ARRIVE_NETHER = 2;

/**
 * @typedef {import('../map/here-memory.mjs').WorldHere} WorldHere
 * @typedef {import('../../../core/api/contract.mjs').Marker} Marker
 *
 * @typedef {object} TripOnly
 * @property {number|null} degrees     El rumbo, de 0 (norte) a 359; null si no hay camino directo o ya estás ahí.
 * @property {number|null} progress    De 0 a 1 desde donde se eligió el destino; null si no se sabe.
 * @property {'going'|'arrived'|'cross'|'no-way'} stage
 *   cross: ya estás en el punto que le toca en tu dimensión y falta cruzar. no-way: el End no tiene camino directo.
 *
 * @typedef {import('../map/here-tool.mjs').HereResult & TripOnly} Trip
 */

/**
 * @param {WorldHere|null|undefined} here
 * @param {Marker[]} markers  los del mundo, de todas las dimensiones
 * @returns {Trip|null}  null si falta «Tú» o el destino
 */
export function tripOf(here, markers) {
  const result = here && hereResult(/** @type {any} */ (here), { worldMarkers: markers });
  if (!result) return null;
  const { goal, travel, converted } = result;
  if (!goal || !travel) return { ...result, degrees: null, progress: null, stage: 'no-way' };
  const { me, from } = here;
  const near = travel.distance <= (converted && me.dim === 'nether' ? ARRIVE_NETHER : ARRIVE_BLOCKS);
  const start = from && pointInDim(from, from.dim, me.dim);
  const total = start ? distance(start, goal) : 0;
  const angle = bearing(me, goal);
  return {
    ...result,
    degrees: angle === null ? null : Math.round(angle) % 360,
    progress: near ? 1 : total > ARRIVE_BLOCKS ? Math.min(1, Math.max(0, 1 - distance(me, goal) / total)) : null,
    stage: near ? (converted ? 'cross' : 'arrived') : 'going',
  };
}

/** Dónde queda ese lugar en la otra dimensión; null en el End, que no tiene equivalente. */
export function otherSide(me) {
  if (!me || me.dim === 'end') return null;
  const dim = me.dim === 'nether' ? 'overworld' : 'nether';
  return { dim, ...pointInDim(me, me.dim, dim) };
}

/**
 * Tus marcadores para elegir a dónde ir, del más cercano al más lejano. Los de otra dimensión cuentan por
 * el punto que les toca en la tuya. Sin saber dónde estás, los últimos que cambiaste.
 * @param {Marker[]} markers
 * @param {import('../map/here-memory.mjs').Here|null} me
 * @param {number} [max]
 * @returns {{ marker: Marker, blocks: number|null }[]}  blocks: null si no se sabe o no hay camino directo
 */
export function placesToGo(markers, me, max = 3) {
  const shown = markers.filter((m) => !m.hidden);
  if (!me) {
    return shown
      .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
      .slice(0, max)
      .map((marker) => ({ marker, blocks: null }));
  }
  return shown
    .filter((m) => !isSamePlace(m, me, ARRIVE_BLOCKS))
    .map((marker) => {
      const goal = pointInDim(marker, marker.dim, me.dim);
      return { marker, blocks: goal && Math.round(distance(me, goal)) };
    })
    .sort((a, b) => (a.blocks ?? Infinity) - (b.blocks ?? Infinity) || (a.marker.name < b.marker.name ? -1 : 1))
    .slice(0, max);
}
