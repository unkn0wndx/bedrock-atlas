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

/** Los guiones que se cuelan al copiar de una página, como el menos de siempre. */
const plainMinus = (text) => text.replace(/[\u2212\u2013]/g, '-');

/** Un número con comas de miles ("1,240", "-3,500,000"): cada coma, con tres cifras y sin espacio. */
const THOUSANDS = /(?<![\d.,])\d{1,3}(?:,\d{3})+(?!\d|,\d)/g;
const withoutThousands = (text) => text.replace(THOUSANDS, (n) => n.replaceAll(',', ''));

/**
 * Lee una coordenada escrita por el usuario: un entero con signo opcional ("-120", "+5", " 64 ",
 * "1,240"). `problem` dice por qué no sirve: está vacía, no es un entero o queda fuera del mundo.
 * @param {string} text
 * @returns {{ value: number, problem: null } | { value: null, problem: 'empty'|'invalid'|'range' }}
 */
export function readCoordinate(text) {
  const written = typeof text === 'string' ? withoutThousands(plainMinus(text)).trim() : '?';
  if (written === '') return { value: null, problem: 'empty' };
  if (!/^[+-]?\d+$/.test(written)) return { value: null, problem: 'invalid' };
  const value = Number(written);
  return Math.abs(value) <= MAX_COORDINATE ? { value: clean(value), problem: null } : { value: null, problem: 'range' };
}

/** Lo mismo cuando no importa el porqué: `null` si no se puede usar. @returns {number|null} */
export const parseCoordinate = (text) => readCoordinate(text).value;

const NUMBER = /^[-+]?\d+(\.\d+)?$/;

/**
 * Coordenadas escritas de cualquier forma en la que se suelen copiar: "184 -96",
 * "184, 70, -96", "X 184 · Z -96", "184 ~ -96", "Posición: 184, 70, -96", "1,240, -500".
 * Con dos números son X y Z; con tres, X, Y y Z.
 * @param {string} text
 * @returns {{ x: number, y: number|null, z: number }|null}
 */
export function parseCoords(text) {
  if (typeof text !== 'string') return null;
  const written = plainMinus(text).trim();
  // "100,200" y "100,64,-200" son coordenadas separadas por comas: solo hay miles si algo más las separa.
  const parts = (/^[-+\d.,]+$/.test(written) ? written : withoutThousands(written))
    .replace(/^[^\d:~+-]*:/, '')
    .replace(/\b[xyz]\s*[:=]?\s*(?=[-+~\d])/gi, ' ')
    .split(/[\s,;·/()[\]]+/)
    .filter(Boolean);
  if (parts.length !== 2 && parts.length !== 3) return null;
  const [px, py, pz] = parts.length === 3 ? parts : [parts[0], '~', parts[1]];
  if (!NUMBER.test(px) || !NUMBER.test(pz) || !(py === '~' || NUMBER.test(py))) return null;
  const block = (s) => clean(Math.floor(Number(s)));
  const x = block(px);
  const z = block(pz);
  if (Math.abs(x) > MAX_COORDINATE || Math.abs(z) > MAX_COORDINATE) return null;
  return { x, y: py === '~' ? null : block(py), z };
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
