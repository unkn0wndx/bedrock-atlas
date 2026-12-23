// Ir de un lugar a otro: cuánto falta, hacia dónde y cuánto se tarda, y el mismo lugar visto
// desde otra dimensión. Datos del juego y sus fuentes en docs/tools.md.

import { NETHER_SCALE, assertPoint, direction, distance, toNether, toOverworld } from './coords.mjs';
import { WALK_SPEED } from './nether.mjs';

/** Velocidad al correr, en bloques por segundo. */
export const SPRINT_SPEED = 5.612;

/**
 * @typedef {import('./coords.mjs').Point} Point
 * @typedef {'overworld'|'nether'|'end'} Dim
 *
 * @typedef {object} Travel
 * @property {number} distance        Bloques en línea recta, sin contar la altura (redondeado).
 * @property {import('./coords.mjs').Direction|null} direction  null si ya estás ahí.
 * @property {number} dx              Lo que tiene que cambiar X (positivo: hacia el este).
 * @property {number} dz              Lo que tiene que cambiar Z (positivo: hacia el sur).
 * @property {number} walkSeconds     Segundos caminando (redondeado).
 * @property {number} sprintSeconds   Segundos corriendo (redondeado).
 */

/**
 * El camino en línea recta de `from` a `to`, los dos en la misma dimensión.
 * @param {Point} from
 * @param {Point} to
 * @returns {Travel}
 */
export function planTravel(from, to) {
  const blocks = distance(from, to);
  return {
    distance: Math.round(blocks),
    direction: direction(from, to),
    dx: to.x - from.x,
    dz: to.z - from.z,
    walkSeconds: Math.round(blocks / WALK_SPEED),
    sprintSeconds: Math.round(blocks / SPRINT_SPEED),
  };
}

/**
 * El rumbo exacto de `from` a `to`, en grados desde el norte y en el sentido del reloj: 0 es el
 * norte (−Z), 90 el este (+X), 180 el sur y 270 el oeste.
 * @param {Point} from
 * @param {Point} to
 * @returns {number|null}  de 0 a menos de 360; null si es el mismo punto
 */
export function bearing(from, to) {
  assertPoint(from);
  assertPoint(to);
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  if (!dx && !dz) return null;
  return ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
}

/**
 * El bloque de `toDim` que le toca a un punto de `fromDim`. Del Nether a la superficie es el
 * centro de los 8 × 8 bloques que le tocan, así que toNether() devuelve el mismo bloque.
 * @param {Point} p
 * @param {Dim} fromDim
 * @param {Dim} toDim
 * @returns {Point|null}  null si no hay equivalente (el End no lo tiene)
 */
export function pointInDim(p, fromDim, toDim) {
  assertPoint(p);
  if (fromDim === toDim) return { x: p.x, z: p.z };
  if (fromDim === 'overworld' && toDim === 'nether') return toNether(p);
  if (fromDim === 'nether' && toDim === 'overworld') {
    const o = toOverworld(p);
    return { x: o.x + NETHER_SCALE / 2, z: o.z + NETHER_SCALE / 2 };
  }
  return null;
}
