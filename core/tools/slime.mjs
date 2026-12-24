// Chunks de slimes de Bedrock. En Bedrock no dependen de la seed: son los mismos en todos los mundos.
// Fórmula (verificada en docs/tools.md): se siembra un MT19937 con
// (cx × 0x1f1f1f1f) xor cz en 32 bits y el chunk es de slimes si la primera salida % 10 === 0.
import { CHUNK_SIZE, assertPoint, chunkOf } from './coords.mjs';

/**
 * Los slimes de chunk aparecen solo debajo de esta altura (Y < 40, o sea hasta Y 39).
 * La luz no importa. Ver docs/tools.md.
 */
export const SLIME_MAX_Y = 40;

const MT_M = 397;

/**
 * Primera salida de un MT19937 sembrado con `seed`, sin armar la tabla completa.
 * La primera salida solo usa mt[0], mt[1] y mt[397]; las pruebas la comparan con un MT19937 completo.
 * @param {number} seed Entero sin signo de 32 bits.
 * @returns {number}
 */
export function mtFirstOutput(seed) {
  const mt0 = seed >>> 0;
  let prev = mt0;
  let mt1 = 0;
  for (let i = 1; i <= MT_M; i++) {
    prev = (Math.imul(1812433253, (prev ^ (prev >>> 30)) >>> 0) + i) >>> 0;
    if (i === 1) mt1 = prev;
  }
  const y = ((mt0 & 0x80000000) | (mt1 & 0x7fffffff)) >>> 0;
  let v = (prev ^ (y >>> 1) ^ (y & 1 ? 0x9908b0df : 0)) >>> 0;
  v ^= v >>> 11;
  v ^= (v << 7) & 0x9d2c5680;
  v ^= (v << 15) & 0xefc60000;
  v ^= v >>> 18;
  return v >>> 0;
}

/**
 * Semilla del MT19937 para un chunk: (cx × 0x1f1f1f1f) xor cz, en 32 bits sin signo.
 * @param {number} cx
 * @param {number} cz
 * @returns {number}
 */
export function slimeSeed(cx, cz) {
  return (Math.imul(cx, 0x1f1f1f1f) ^ cz) >>> 0;
}

/**
 * ¿El chunk (cx, cz) es de slimes en Bedrock?
 * @param {number} cx Coordenada X del chunk (bloque ÷ 16, redondeado hacia abajo).
 * @param {number} cz Coordenada Z del chunk.
 * @returns {boolean}
 */
export function isSlimeChunk(cx, cz) {
  if (!Number.isInteger(cx) || !Number.isInteger(cz)) {
    throw new TypeError('cx y cz deben ser enteros (coordenadas de chunk)'); // i18n: no se ve
  }
  return mtFirstOutput(slimeSeed(cx, cz)) % 10 === 0;
}

/**
 * @typedef {{ cx: number, cz: number, x: number, z: number }} SlimeChunk
 *   x, z: esquina noroeste del chunk en bloques (el chunk va de x a x + 15 y de z a z + 15).
 */

/** @returns {SlimeChunk} */
function chunkInfo(cx, cz) {
  return { cx, cz, x: cx * CHUNK_SIZE + 0, z: cz * CHUNK_SIZE + 0 };
}

/**
 * Chunks de slimes en el cuadrado de (2r + 1) × (2r + 1) chunks centrado en el chunk del punto.
 * Ordenados de norte a sur y de oeste a este.
 * @param {{ x: number, z: number }} p
 * @param {number} radiusChunks
 * @returns {SlimeChunk[]}
 */
export function slimeChunksAround(p, radiusChunks) {
  assertPoint(p);
  if (!Number.isInteger(radiusChunks) || radiusChunks < 0) {
    throw new RangeError('radiusChunks debe ser un entero de 0 o más'); // i18n: no se ve
  }
  const { cx, cz } = chunkOf(p);
  const found = [];
  for (let dz = -radiusChunks; dz <= radiusChunks; dz++) {
    for (let dx = -radiusChunks; dx <= radiusChunks; dx++) {
      if (isSlimeChunk(cx + dx, cz + dz)) found.push(chunkInfo(cx + dx, cz + dz));
    }
  }
  return found;
}

/**
 * Distancia en bloques del punto al bloque más cercano del chunk (0 si el punto está adentro).
 * @param {{ x: number, z: number }} p
 * @param {number} cx
 * @param {number} cz
 */
function distanceToChunk(p, cx, cz) {
  const x0 = cx * CHUNK_SIZE;
  const z0 = cz * CHUNK_SIZE;
  const nx = Math.min(Math.max(p.x, x0), x0 + CHUNK_SIZE - 1);
  const nz = Math.min(Math.max(p.z, z0), z0 + CHUNK_SIZE - 1);
  return Math.hypot(p.x - nx, p.z - nz);
}

/**
 * Chunk de slimes más cercano al punto, buscando en un cuadrado de `maxRadiusChunks` chunks
 * alrededor. `distance` es lo que hay que caminar hasta su borde (0 si ya estás adentro).
 * Si dos quedan a la misma distancia, gana el de centro más cercano.
 * @param {{ x: number, z: number }} p
 * @param {number} [maxRadiusChunks]
 * @returns {(SlimeChunk & { distance: number })|null}
 */
export function nearestSlimeChunk(p, maxRadiusChunks = 32) {
  assertPoint(p);
  if (!Number.isInteger(maxRadiusChunks) || maxRadiusChunks < 0) {
    throw new RangeError('maxRadiusChunks debe ser un entero de 0 o más'); // i18n: no se ve
  }
  const { cx, cz } = chunkOf(p);
  const half = CHUNK_SIZE / 2;
  let best = null;
  for (let dz = -maxRadiusChunks; dz <= maxRadiusChunks; dz++) {
    for (let dx = -maxRadiusChunks; dx <= maxRadiusChunks; dx++) {
      const c = { cx: cx + dx, cz: cz + dz };
      const d = distanceToChunk(p, c.cx, c.cz);
      if (best && d > best.distance) continue;
      const center = Math.hypot(p.x - (c.cx * CHUNK_SIZE + half), p.z - (c.cz * CHUNK_SIZE + half));
      if (best && d === best.distance && center >= best.center) continue;
      if (!isSlimeChunk(c.cx, c.cz)) continue;
      best = { ...chunkInfo(c.cx, c.cz), distance: d, center };
    }
  }
  if (!best) return null;
  const { center, ...result } = best;
  return result;
}
