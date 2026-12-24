// Conversiones de coordenadas de Bedrock. Funciones puras: sin DOM ni Node.
// Fuentes y detalles en docs/tools.md.
//
// Ejes del juego: -Z es el norte, +Z el sur, +X el este y -X el oeste.

/** Bloques por lado de un chunk. */
export const CHUNK_SIZE = 16;

/** Bloques de la superficie que equivalen a un bloque del Nether. */
export const NETHER_SCALE = 8;

/** Lo más lejos del centro a lo que llega un mundo. Más allá, el motor da resultados falsos. */
export const MAX_COORDINATE = 30_000_000;

/** Rumbos en el sentido de las agujas del reloj, empezando por el norte. */
export const DIRECTIONS = /** @type {const} */ (['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']);

/**
 * @typedef {{ x: number, z: number }} Point
 * @typedef {'N'|'NE'|'E'|'SE'|'S'|'SW'|'W'|'NW'} Direction
 */

/**
 * Revisa que un punto tenga `x` y `z` numéricos y finitos.
 * @param {Point} p
 * @param {string} name
 */
export function assertPoint(p, name = 'point') {
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) {
    throw new TypeError(`${name} debe tener x y z numéricos`); // i18n: no se ve
  }
}

// Convierte -0 en 0 para que los resultados se comparen y muestren bien.
const clean = (v) => v + 0;

/**
 * Lee una coordenada escrita por el usuario: un entero con signo opcional ("-120", "+5", " 64 ").
 * Acepta también el signo menos tipográfico (−). Devuelve `null` si está vacía, no es un entero o
 * queda fuera del mundo (MAX_COORDINATE).
 * @param {string} text
 * @returns {number|null}
 */
export function parseCoordinate(text) {
  if (typeof text !== 'string') return null;
  const m = /^\s*([+\-\u2212]?)(\d+)\s*$/.exec(text);
  if (!m) return null;
  const value = Number(m[2]) * (m[1] === '-' || m[1] === '\u2212' ? -1 : 1);
  return Math.abs(value) <= MAX_COORDINATE ? clean(value) : null;
}

/**
 * Chunk que contiene el bloque. Redondea hacia abajo (−1 está en el chunk −1, no en el 0).
 * @param {Point} p
 * @returns {{ cx: number, cz: number }}
 */
export function chunkOf(p) {
  assertPoint(p);
  return { cx: clean(Math.floor(p.x / CHUNK_SIZE)), cz: clean(Math.floor(p.z / CHUNK_SIZE)) };
}

/**
 * Coordenadas del Nether que corresponden a un punto de la superficie: piso de (x ÷ 8, z ÷ 8).
 * @param {Point} p
 * @returns {Point}
 */
export function toNether(p) {
  assertPoint(p);
  return { x: clean(Math.floor(p.x / NETHER_SCALE)), z: clean(Math.floor(p.z / NETHER_SCALE)) };
}

/**
 * Coordenadas de la superficie que corresponden a un punto del Nether: (x × 8, z × 8).
 * @param {Point} p
 * @returns {Point}
 */
export function toOverworld(p) {
  assertPoint(p);
  return { x: clean(p.x * NETHER_SCALE), z: clean(p.z * NETHER_SCALE) };
}

/**
 * Distancia horizontal en línea recta (sin contar la altura).
 * @param {Point} a
 * @param {Point} b
 * @returns {number}
 */
export function distance(a, b) {
  assertPoint(a, 'a');
  assertPoint(b, 'b');
  return Math.hypot(b.x - a.x, b.z - a.z);
}

/**
 * Rumbo de `from` a `to` en 8 sectores de 45°, centrados en cada punto cardinal
 * (el norte va de −22.5° a 22.5°). Devuelve `null` si los dos puntos son el mismo.
 * @param {Point} from
 * @param {Point} to
 * @returns {Direction|null}
 */
export function direction(from, to) {
  assertPoint(from, 'from');
  assertPoint(to, 'to');
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  if (dx === 0 && dz === 0) return null;
  // Ángulo desde el norte (−Z) girando hacia el este (+X).
  const deg = (Math.atan2(dx, -dz) * 180) / Math.PI;
  const sector = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return DIRECTIONS[sector];
}
