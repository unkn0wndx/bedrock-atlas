// Atajo por el Nether: dónde entrar, dónde construir el portal de regreso y por dónde sales.
// Datos del juego (Bedrock) y sus fuentes en docs/tools.md.
import { NETHER_SCALE, assertPoint, direction, distance, toNether } from './coords.mjs';

/**
 * Radio en bloques en el que Bedrock busca un portal ya construido al llegar a cada dimensión.
 * Es un cuadrado de 256 × 256 centrado en el punto de llegada, en las dos dimensiones
 * (en Java el Nether solo busca 16 bloques; Bedrock no tiene ese cambio).
 */
export const PORTAL_SEARCH_RADIUS = Object.freeze({ overworld: 128, nether: 128 });

/**
 * Si no encuentra portal, el juego crea uno en el lugar válido más cercano
 * a no más de esta distancia horizontal del punto de llegada.
 */
export const PORTAL_PLACEMENT_RADIUS = 16;

/** Velocidad al caminar, en bloques por segundo. */
export const WALK_SPEED = 4.317;

/**
 * @typedef {import('./coords.mjs').Point} Point
 * @typedef {import('./coords.mjs').Direction} Direction
 *
 * @typedef {object} KnownPortal          Un portal que ya existe (p. ej. un marcador de tipo portal).
 * @property {number} x
 * @property {number} z
 * @property {'overworld'|'nether'|'end'} [dim]  Por defecto 'overworld'.
 * @property {string} [id]
 * @property {string} [name]
 *
 * @typedef {KnownPortal & { distance: number }} NearbyPortal
 *
 * @typedef {'portal-near-arrival'|'portal-near-nether-target'} ShortcutWarning
 *
 * @typedef {object} NetherShortcut
 * @property {number} overworldDistance  Bloques en línea recta por la superficie (redondeado).
 * @property {number} netherDistance     Bloques en línea recta por el Nether (redondeado).
 * @property {number} saved              Bloques que te ahorras (nunca negativo).
 * @property {Point} netherFrom          Donde apareces en el Nether al entrar por tu portal de salida.
 * @property {Point} netherTo            Donde construyes el portal en el Nether.
 * @property {Point} arrival             Más o menos donde sales en la superficie.
 * @property {number} arrivalOffset      Bloques entre `arrival` y el destino (redondeado).
 * @property {Direction|null} direction  Rumbo para caminar en el Nether; null si ya estás ahí.
 * @property {{ overworld: number, nether: number }} walkSeconds  Segundos caminando (redondeado).
 * @property {ShortcutWarning[]} warnings
 * @property {{ arrival: NearbyPortal[], netherTarget: NearbyPortal[] }} nearbyPortals
 *   Los portales que causan cada aviso, del más cercano al más lejano.
 */

/**
 * Portales de `dim` dentro del área de búsqueda del juego alrededor de `center`.
 * @param {KnownPortal[]} portals
 * @param {'overworld'|'nether'} dim
 * @param {Point} center
 * @returns {NearbyPortal[]}
 */
function portalsInSearchRange(portals, dim, center) {
  const radius = PORTAL_SEARCH_RADIUS[dim];
  return portals
    .filter((p) => (p.dim ?? 'overworld') === dim)
    .filter((p) => Math.abs(p.x - center.x) <= radius && Math.abs(p.z - center.z) <= radius)
    .map((p) => ({ ...p, distance: Math.round(distance(p, center)) }))
    .sort((a, b) => a.distance - b.distance);
}

/**
 * Planea un viaje de `from` a `to` (los dos en la superficie) por el Nether.
 *
 * 1. Entras por un portal en `from` y apareces cerca de `netherFrom` = piso(from ÷ 8).
 * 2. Caminas hasta `netherTo` = piso(to ÷ 8) y construyes ahí un portal.
 * 3. Al cruzarlo sales cerca de `arrival`: el centro de ese bloque × 8.
 *
 * @param {Point} from
 * @param {Point} to
 * @param {{ knownPortals?: KnownPortal[], walkSpeed?: number }} [options]
 * @returns {NetherShortcut}
 */
export function planNetherShortcut(from, to, { knownPortals = [], walkSpeed = WALK_SPEED } = {}) {
  assertPoint(from, 'from');
  assertPoint(to, 'to');
  if (!Number.isFinite(walkSpeed) || walkSpeed <= 0) {
    throw new RangeError('walkSpeed debe ser un número mayor que 0'); // i18n: no se ve
  }
  if (!Array.isArray(knownPortals)) throw new TypeError('knownPortals debe ser una lista'); // i18n: no se ve
  knownPortals.forEach((p, i) => assertPoint(p, `knownPortals[${i}]`));

  const overworldDistance = Math.round(distance(from, to));
  const netherFrom = toNether(from);
  const netherTo = toNether(to);
  const netherDistance = Math.round(distance(netherFrom, netherTo));

  // Parado en medio del bloque del Nether (x + 0.5), la superficie queda en x × 8 + 4.
  const half = NETHER_SCALE / 2;
  const arrival = { x: netherTo.x * NETHER_SCALE + half, z: netherTo.z * NETHER_SCALE + half };

  const nearbyPortals = {
    arrival: portalsInSearchRange(knownPortals, 'overworld', arrival),
    netherTarget: portalsInSearchRange(knownPortals, 'nether', netherTo),
  };
  /** @type {ShortcutWarning[]} */
  const warnings = [];
  if (nearbyPortals.arrival.length) warnings.push('portal-near-arrival');
  if (nearbyPortals.netherTarget.length) warnings.push('portal-near-nether-target');

  return {
    overworldDistance,
    netherDistance,
    saved: Math.max(0, overworldDistance - netherDistance),
    netherFrom,
    netherTo,
    arrival,
    arrivalOffset: Math.round(distance(arrival, to)),
    direction: direction(netherFrom, netherTo),
    walkSeconds: {
      overworld: Math.round(overworldDistance / walkSpeed),
      nether: Math.round(netherDistance / walkSpeed),
    },
    warnings,
    nearbyPortals,
  };
}
