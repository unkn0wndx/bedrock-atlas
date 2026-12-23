// Qué hay en cada versión del juego, para las guías (pociones, encantamientos…). Lógica pura.
//
// Un dato de una guía puede llevar:
//   since       primera versión que lo tiene ("1.21"). Sin esto, siempre ha estado.
//   until       última versión que lo tiene, incluida.
//   experiment  versión anterior a `since` donde ya estaba, pero solo con su experimento
//               prendido, al crear el mundo o al editarlo ("26.60").
// Las versiones se escriben como en el juego: "1.21.60", "26.60".

import { compareVersions, normalizeGameVersion } from '../worlds/game-version.mjs';

/** La versión más nueva que conocen las guías. Es la que se usa si el mundo no tiene una anotada. */
export const NEWEST_GUIDE_VERSION = '26.70';

/**
 * @typedef {{ since?: string, until?: string, experiment?: string }} InVersions
 * @typedef {'yes'|'experiment'|'no'} Availability
 */

/**
 * La versión lista para comparar, o null si no se entiende ("beta", vacía).
 * @param {string|null|undefined} version
 */
export function guideVersion(version) {
  const v = normalizeGameVersion(version);
  return v && /^\d+(\.\d+)*$/.test(v) ? v : null;
}

/**
 * @param {InVersions} item
 * @param {string|null} version  null: la más nueva
 * @returns {Availability}
 */
export function availability(item, version) {
  const v = guideVersion(version) ?? NEWEST_GUIDE_VERSION;
  if (item.until && compareVersions(v, item.until) > 0) return 'no';
  if (!item.since || compareVersions(v, item.since) >= 0) return 'yes';
  return item.experiment && compareVersions(v, item.experiment) >= 0 ? 'experiment' : 'no';
}

/** true si está en esa versión sin prender nada. */
export function inVersion(item, version) {
  return availability(item, version) === 'yes';
}
