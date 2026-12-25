// Cómo guarda Bedrock los chunks en su base, y qué se ve de cada uno desde arriba.
//
// Llave de un chunk: x y z (int32), la dimensión solo si no es la superficie (1 Nether, 2 End), un byte que
// dice qué es y, en los pedazos de 16 bloques de alto, su altura.

import { biomePlace } from './biomes.mjs';
import { SEE_THROUGH_BLOCK, WATER_BLOCK, blockKind, modernName, waterSurface } from './surfaces.mjs';

const TAG_BIOMES_3D = 43;
const TAG_BIOMES_2D = 45;
const TAG_BLOCKS = 47;
/** El mundo llega a 30 millones de bloques: más lejos no es un chunk, es otra cosa que se le parece. */
export const MAX_CHUNK = 1_875_000;
/** La altura a la que se lee el bioma, como el mapa de la semilla. */
const BIOME_SECTION = (64 + 64) / 16;

const i32 = (b, p) => b[p] | (b[p + 1] << 8) | (b[p + 2] << 16) | (b[p + 3] << 24);
const u32 = (b, p) => i32(b, p) >>> 0;

/** Los 4 bytes con los que empiezan todas las llaves de los chunks de una x. */
export function xPrefix(x) {
  return Uint8Array.of(x & 255, (x >> 8) & 255, (x >> 16) & 255, (x >> 24) & 255);
}

/**
 * @param {Uint8Array} key
 * @param {number} length
 * @returns {{ x: number, z: number, dim: 'overworld'|'nether'|'end', tag: number, y: number }|null}  null si no es de un chunk
 */
export function parseChunkKey(key, length) {
  const far = length === 13 || length === 14;
  if (!far && length !== 9 && length !== 10) return null;
  const x = i32(key, 0);
  const z = i32(key, 4);
  if (x < -MAX_CHUNK || x > MAX_CHUNK || z < -MAX_CHUNK || z > MAX_CHUNK) return null;
  const at = far ? 12 : 8;
  const which = far ? i32(key, 8) : 0;
  if (which < 0 || which > 2 || key[at] < 33 || key[at] > 118) return null;
  return { x, z, dim: which === 0 ? 'overworld' : which === 1 ? 'nether' : 'end', tag: key[at], y: length === at + 2 ? (key[at + 1] << 24) >> 24 : 0 };
}

// ---------------------------------------------------------------- bloques

const latin = new TextDecoder('latin1');

/** Lee un bloque de la paleta (NBT) y devuelve qué es. Avanza `at.pos` hasta el que sigue. */
function readPaletteEntry(bytes, at) {
  let name = '';
  /** @type {Record<string, string>|null} */
  let states = null;

  const text = () => {
    const length = bytes[at.pos] | (bytes[at.pos + 1] << 8);
    at.pos += 2 + length;
    if (at.pos > bytes.length) throw new Error('NBT truncado'); // i18n: no se ve
    return latin.decode(bytes.subarray(at.pos - length, at.pos));
  };
  const skip = (type, depth) => {
    if (depth > 16) throw new Error('NBT muy anidado'); // i18n: no se ve
    if (type === 1) at.pos += 1;
    else if (type === 2) at.pos += 2;
    else if (type === 3 || type === 5) at.pos += 4;
    else if (type === 4 || type === 6) at.pos += 8;
    else if (type === 7) at.pos += 4 + u32(bytes, at.pos);
    else if (type === 11) at.pos += 4 + 4 * u32(bytes, at.pos);
    else if (type === 12) at.pos += 4 + 8 * u32(bytes, at.pos);
    else if (type === 8) text();
    else if (type === 9) {
      const inner = bytes[at.pos];
      const count = u32(bytes, at.pos + 1);
      at.pos += 5;
      if (inner) for (let i = 0; i < count; i++) skip(inner, depth + 1);
    } else if (type === 10) compound(depth + 1);
    else throw new Error(`NBT ${type}`); // i18n: no se ve
    if (at.pos > bytes.length) throw new Error('NBT truncado'); // i18n: no se ve
  };
  const compound = (depth) => {
    for (;;) {
      const type = bytes[at.pos++];
      if (!type) {
        if (type === undefined) throw new Error('NBT truncado'); // i18n: no se ve
        return;
      }
      const key = text();
      if (type === 8) {
        const value = text();
        if (depth === 1 && key === 'name') name = value;
        else if (depth === 2) (states ??= {})[key] = value;
      } else skip(type, depth);
    }
  };

  if (bytes[at.pos++] !== 10) throw new Error('No es un bloque'); // i18n: no se ve
  text();
  compound(1);
  const plain = name.startsWith('minecraft:') ? name.slice(10) : name;
  const found = states;
  return blockKind(modernName(plain, (key) => (found && Object.hasOwn(found, key) ? found[key] : null)));
}

/** Dónde empiezan los bloques en un pedazo, o -1 si es de antes de la 1.2.13 y no se sabe leer. */
const blocksAt = (bytes) => (bytes[0] === 9 ? 3 : bytes[0] === 8 ? 2 : bytes[0] === 1 ? 1 : -1);

/**
 * Los bloques de un pedazo de 16 × 16 × 16.
 * @param {Uint8Array} bytes
 * @returns {{ kinds: Uint8Array, bits: number, perWord: number, words: number }|null}  null si es puro aire
 */
function readSubChunk(bytes) {
  const start = blocksAt(bytes);
  if (start < 0) throw new Error('Formato viejo'); // i18n: no se ve
  if (start > 1 && bytes[1] === 0) return null;
  const at = { pos: start };
  const bits = bytes[at.pos++] >> 1;
  const perWord = bits ? Math.floor(32 / bits) : 0;
  const words = at.pos;
  if (bits) at.pos += Math.ceil(4096 / perWord) * 4;
  let count = 1;
  // Con un solo bloque, el largo de la lista puede venir o no.
  if (bits || bytes[at.pos] !== 10) {
    count = u32(bytes, at.pos);
    at.pos += 4;
  }
  if (!count || count > 4096 || at.pos > bytes.length) throw new Error('Paleta dañada'); // i18n: no se ve
  const kinds = new Uint8Array(count);
  let any = false;
  for (let i = 0; i < count; i++) {
    kinds[i] = readPaletteEntry(bytes, at);
    if (kinds[i] !== SEE_THROUGH_BLOCK) any = true;
  }
  return any ? { kinds, bits, perWord, words } : null;
}

// ---------------------------------------------------------------- lo que se ve

/** Lo que se ve de un chunk desde arriba. Se usa el mismo objeto para todos: se copia antes del siguiente. */
export function createChunkView() {
  /** z × 16 + x: superficie (0 si no hay nada) y altura del bloque de más arriba. */
  const surface = new Uint8Array(256);
  const heights = new Int16Array(256);
  /** Cada 4 bloques, z × 4 + x. */
  const biomes = new Uint8Array(16);
  /** Dónde empieza el agua de una columna que todavía no llega al fondo. */
  const water = new Int16Array(256);
  const DRY = -32768;

  return {
    surface,
    heights,
    biomes,
    /**
     * @param {{ y: number, bytes: Uint8Array }[]} pieces  los pedazos del chunk, en cualquier orden
     * @param {{ tag: number, bytes: Uint8Array }|null} biomeData
     * @returns {{ columns: number, unreadable: number }}  cuántas columnas tienen algo y cuántos pedazos no se pudieron leer
     */
    read(pieces, biomeData) {
      surface.fill(0);
      heights.fill(0);
      water.fill(DRY);
      biomes.fill(0);
      if (biomeData) {
        try {
          readBiomes(biomeData, biomes);
        } catch {
          biomes.fill(0); // sin bioma el mapa se ve igual, con el pasto de siempre
        }
      }
      pieces.sort((a, b) => b.y - a.y);
      let left = 256;
      let unreadable = 0;
      for (const { y: section, bytes } of pieces) {
        if (!left) break;
        let sub;
        try {
          sub = readSubChunk(bytes);
        } catch {
          unreadable++;
          continue;
        }
        if (!sub) continue;
        const { kinds, bits, perWord, words } = sub;
        const mask = 2 ** bits - 1;
        for (let z = 0; z < 16; z++) {
          for (let x = 0; x < 16; x++) {
            const c = z * 16 + x;
            if (surface[c]) continue;
            for (let y = 15; y >= 0; y--) {
              let which = 0;
              if (bits) {
                const i = (x << 8) | (z << 4) | y;
                const word = Math.floor(i / perWord);
                which = (u32(bytes, words + word * 4) >>> ((i - word * perWord) * bits)) & mask;
              }
              const kind = kinds[which] ?? SEE_THROUGH_BLOCK;
              if (kind === SEE_THROUGH_BLOCK) continue;
              const height = section * 16 + y;
              if (kind === WATER_BLOCK) {
                if (water[c] === DRY) water[c] = height;
                continue;
              }
              if (water[c] === DRY) {
                surface[c] = kind;
                heights[c] = height;
              } else {
                surface[c] = waterSurface(water[c] - height);
                heights[c] = water[c];
              }
              left--;
              break;
            }
          }
        }
      }
      for (let c = 0; left && c < 256; c++) {
        if (surface[c] || water[c] === DRY) continue;
        surface[c] = waterSurface(Infinity); // agua sin fondo: el mundo se acaba ahí
        heights[c] = water[c];
        left--;
      }
      return { columns: 256 - left, unreadable };
    },
  };
}

/** El bioma del centro de cada cuadrito de 4 × 4, a la altura del mar. */
function readBiomes({ tag, bytes }, out) {
  if (tag === TAG_BIOMES_2D) {
    for (let z = 0; z < 4; z++) for (let x = 0; x < 4; x++) out[z * 4 + x] = biomePlace(bytes[512 + (z * 4 + 2) * 16 + x * 4 + 2]);
    return;
  }
  let pos = 512;
  /** @type {{ bits: number, perWord: number, words: number, list: number }|null} */
  let section = null;
  for (let n = 0; n <= BIOME_SECTION && pos < bytes.length; n++) {
    const header = bytes[pos++];
    if (header === 255) continue; // igual que la de abajo
    const bits = header >> 1;
    const perWord = bits ? Math.floor(32 / bits) : 0;
    const words = pos;
    let count = 1;
    if (bits) {
      pos += Math.ceil(4096 / perWord) * 4;
      count = u32(bytes, pos);
      pos += 4;
    }
    section = { bits, perWord, words, list: pos };
    pos += count * 4;
  }
  if (!section) return;
  const { bits, perWord, words, list } = section;
  for (let z = 0; z < 4; z++) {
    for (let x = 0; x < 4; x++) {
      let which = 0;
      if (bits) {
        const i = ((x * 4 + 2) << 8) | ((z * 4 + 2) << 4);
        const word = Math.floor(i / perWord);
        which = (u32(bytes, words + word * 4) >>> ((i - word * perWord) * bits)) & (2 ** bits - 1);
      }
      out[z * 4 + x] = biomePlace(i32(bytes, list + which * 4));
    }
  }
}

/**
 * Recorre los chunks de una x y da, de cada uno, lo que hace falta para verlo desde arriba.
 * @param {ReturnType<typeof import('./leveldb.mjs').createReader>} reader
 * @param {number} x
 * @param {{ blocks?: boolean }} [options]  blocks: false trae solo los biomas
 * @returns {Generator<{ x: number, z: number, dim: 'overworld'|'end', pieces: { y: number, bytes: Uint8Array }[], biomes: { tag: number, bytes: Uint8Array }|null }>}
 */
export function* chunksAt(reader, x, { blocks = true } = {}) {
  /** @type {any} */
  let chunk = null;
  for (const { key, length, value } of reader.entries(xPrefix(x))) {
    const at = parseChunkKey(key, length);
    if (!at || at.dim === 'nether') continue;
    const isBiomes = at.tag === TAG_BIOMES_3D || at.tag === TAG_BIOMES_2D;
    if (!isBiomes && !(blocks && at.tag === TAG_BLOCKS)) continue;
    if (!chunk || chunk.z !== at.z || chunk.dim !== at.dim) {
      if (chunk) yield chunk;
      chunk = { x, z: at.z, dim: at.dim, pieces: [], biomes: null };
    }
    // El de 3D va primero en la base y gana: el de 2D es de versiones viejas.
    if (isBiomes) chunk.biomes ??= { tag: at.tag, bytes: value };
    else chunk.pieces.push({ y: at.y, bytes: value });
  }
  if (chunk) yield chunk;
}
