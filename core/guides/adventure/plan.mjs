// Arma un destino de "Preparar una aventura" para una versión del juego y para ir solo o con más
// gente: qué se consigue, qué va en cada lista y qué te espera. Lógica pura.

import { availability, inVersion } from '../version.mjs';
import { ITEMS, KINDS } from './items.mjs';
import { TRIPS } from './trips.mjs';

/**
 * @typedef {'solo'|'team'} Party
 * @typedef {object} PackRow
 * @property {string} id       "end/dragon/arrows": con esto se guarda lo palomeado
 * @property {string} item     la llave de ITEMS
 * @property {string} label
 * @property {number|null} amount   null si es uno
 * @property {string} why
 * @property {boolean} forAll       van varios y basta con uno para todos
 * @property {import('./items.mjs').GuideLink|null} link
 * @property {string|null} trip     destino donde se consigue
 * @property {import('./trips.mjs').Place[]} places
 */

/** Versiones donde cambia algo de esta guía, para elegirlas en su encabezado. */
export const TRIP_VERSIONS = Object.freeze(['26.70', '26.40', '1.21.130', '1.21', '1.20', '1.19', '1.16']);

export function tripById(id) {
  return TRIPS().find((t) => t.id === id) ?? null;
}

/** Las líneas que valen en esa versión, ya como texto. */
export function linesFor(lines, version) {
  return lines.filter((l) => typeof l === 'string' || inVersion(l, version)).map((l) => (typeof l === 'string' ? l : l.text));
}

/** Con qué se guarda lo palomeado de una etapa. */
export const rowId = (trip, stage, item) => `${trip}/${stage}/${item}`;

/**
 * @param {import('./trips.mjs').Trip} trip
 * @param {import('./trips.mjs').Stage} stage
 * @param {string|null} version
 * @param {Party} party
 * @returns {{ must: PackRow[], help: PackRow[] }}  cada una en el orden de KINDS
 */
export function packFor(trip, stage, version, party) {
  const rows = stage.pack
    .filter((p) => inVersion(p, version) && inVersion(ITEMS()[p.item], version))
    .sort((a, b) => KINDS.indexOf(ITEMS()[a.item].kind) - KINDS.indexOf(ITEMS()[b.item].kind))
    .map((p) => {
      const item = ITEMS()[p.item];
      const amount = party === 'team' ? (p.team ?? p.amount) : p.amount;
      return {
        id: rowId(trip.id, stage.id, p.item),
        item: p.item,
        label: item.label,
        amount: amount ?? null,
        why: p.why,
        forAll: party === 'team' && Boolean(p.shared),
        link: item.link ?? null,
        trip: p.trip && canVisit(p.trip, version) ? p.trip : null,
        places: (p.places ?? []).filter((x) => inVersion(x, version)),
        help: Boolean(p.help),
      };
    });
  const strip = ({ help: _help, ...row }) => row;
  return { must: rows.filter((r) => !r.help).map(strip), help: rows.filter((r) => r.help).map(strip) };
}

/** true si el destino existe en esa versión, aunque sea con un experimento prendido. */
export function canVisit(id, version) {
  const trip = tripById(id);
  return Boolean(trip) && availability(trip, version) !== 'no';
}

/**
 * El destino completo, listo para dibujar.
 * @param {string} id
 * @param {string|null} version
 * @param {Party} party
 */
export function tripPlan(id, version, party) {
  const trip = tripById(id);
  if (!trip) return null;
  return {
    id,
    title: trip.title,
    availability: availability(trip, version),
    since: trip.since ?? null,
    level: trip.level,
    levelWhy: trip.levelWhy,
    gains: linesFor(trip.gains, version),
    team: trip.team ?? null,
    stages: trip.stages.map((stage) => ({
      id: stage.id,
      title: stage.title,
      extra: Boolean(stage.extra),
      after: stage.after ?? null,
      ...packFor(trip, stage, version, party),
      places: (stage.places ?? []).filter((x) => inVersion(x, version)),
      arrive: linesFor(stage.arrive, version),
      steps: linesFor(stage.steps, version),
      dangers: linesFor(stage.dangers, version),
    })),
  };
}

/** Si lo palomeado alcanza para lo que ese renglón pide ahora. */
export function hasEnough(have, { id, amount }) {
  return (have[id] ?? 0) >= (amount ?? 1);
}

/**
 * Cuánto llevas de lo indispensable de un destino.
 * @param {ReturnType<typeof tripPlan>} plan
 * @param {Record<string, number>} have
 */
export function progress(plan, have) {
  const must = plan.stages.flatMap((s) => s.must);
  return { done: must.filter((r) => hasEnough(have, r)).length, total: must.length, any: plan.stages.some((s) => [...s.must, ...s.help].some((r) => Object.hasOwn(have, r.id))) };
}
