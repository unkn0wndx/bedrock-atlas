// Arma los cuadros del mapa real a partir de los chunks de una copia (ADR 0031). Se trabaja por columnas de
// cuadros: 512 bloques de ancho por todo el largo del mundo. Así cada hilo lee la suya sin ocupar mucha memoria.

import { BIOMES } from './biomes.mjs';
import { MAX_CHUNK, chunksAt, createChunkView, parseChunkKey } from './chunks.mjs';
import { BIOME_STEP, FAR_BYTES, FAR_PIXELS, FAR_SCALE, MAX_PARTS, NEAR_BLOCKS, PART_MAX_BYTES, REAL_MAP_DIMS, REAL_MAP_FORMAT, encodeNear } from './format.mjs';
import { createPainter, shrink } from './paint.mjs';
import { SURFACES } from './surfaces.mjs';
import { t } from '../i18n/index.mjs';

const N = NEAR_BLOCKS;
const ROW = N + 1;
const CHUNKS = N / 16;
const BIOME_ROW = N / BIOME_STEP;
const NO_HEIGHT = -32768;
/** Lado, en píxeles de 16 bloques, de lo que ocupa un cuadro de cerca en uno de lejos. */
const MINI = N / FAR_SCALE;
/** Cuadros de cerca por lado en uno de lejos. */
const PER_FAR = FAR_PIXELS / MINI;

/**
 * @typedef {object} BuiltTile
 * @property {'overworld'|'end'} dim
 * @property {number} tx
 * @property {number} tz
 * @property {number} chunks
 * @property {{ x0: number, z0: number, x1: number, z1: number }} bounds
 * @property {Uint8Array} bytes        El cuadro de cerca, comprimido.
 * @property {Uint8ClampedArray} mini  El mismo cuadro a 16 bloques por píxel (RGBA de 32 × 32).
 */

/**
 * Las x de los chunks que hay, por columna de cuadros y en orden. No lee los bloques: salta de una x a la siguiente.
 * @param {ReturnType<typeof import('./leveldb.mjs').createReader>} reader
 * @returns {Map<number, number[]>}  tx → x de sus chunks
 */
export function tileColumns(reader) {
  const found = [];
  let from = new Uint8Array(4);
  for (;;) {
    const key = reader.firstFrom(from);
    if (!key) break;
    if (key.length >= 4) {
      const chunk = parseChunkKey(key, key.length);
      const x = chunk ? chunk.x : key[0] | (key[1] << 8) | (key[2] << 16) | (key[3] << 24);
      // Si la primera llave no es de un chunk puede haber otras que sí: se mira al leer la columna.
      if (Math.abs(x) <= MAX_CHUNK) found.push(x);
    }
    const next = after(key.length >= 4 ? key.subarray(0, 4) : key);
    if (!next) break;
    from = next;
  }
  const columns = new Map();
  for (const x of found.sort((a, b) => a - b)) {
    const tx = Math.floor(x / CHUNKS);
    if (!columns.has(tx)) columns.set(tx, []);
    columns.get(tx).push(x);
  }
  return columns;
}

/** La llave más chica que va después de todas las que empiezan con `prefix`; null si no hay. */
function after(prefix) {
  const out = prefix.slice();
  for (let i = out.length - 1; i >= 0; i--) {
    if (out[i] < 255) {
      out[i]++;
      return out.slice(0, i + 1);
    }
  }
  return null;
}

/**
 * Lee una columna de cuadros y la entrega ya comprimida.
 * @param {ReturnType<typeof import('./leveldb.mjs').createReader>} reader
 * @param {number} tx
 * @param {number[]} xs   las x de sus chunks (tileColumns)
 * @param {(bytes: Uint8Array) => Uint8Array} deflate  con cabecera de zlib
 * @returns {{ tiles: BuiltTile[], unreadable: number }}  unreadable: chunks de los que no se pudo leer nada
 */
export function buildColumn(reader, tx, xs, deflate) {
  const view = createChunkView();
  const paint = createPainter({ surfaces: [...SURFACES], biomes: [...BIOMES] });
  /** @type {Map<string, any>} */
  const open = new Map();
  let unreadable = 0;

  const tileAt = (dim, tz) => {
    const key = `${dim}|${tz}`;
    let tile = open.get(key);
    if (!tile) {
      tile = {
        dim, tz, chunks: 0, x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity,
        surface: new Uint8Array(N * N), heights: new Int16Array(ROW * ROW).fill(NO_HEIGHT), biomes: new Uint8Array(BIOME_ROW * BIOME_ROW),
      };
      open.set(key, tile);
    }
    return tile;
  };

  const first = tx * CHUNKS;
  // El chunk de al lado, al oeste: de él solo se toma la altura del borde.
  for (const x of [first - 1, ...xs]) {
    for (const chunk of chunksAt(reader, x)) {
      if (!chunk.pieces.length) continue;
      const read = view.read(chunk.pieces, chunk.biomes);
      if (!read.columns) {
        if (read.unreadable && x >= first) unreadable++;
        continue;
      }
      const tz = Math.floor(chunk.z / CHUNKS);
      const row = (chunk.z - tz * CHUNKS) * 16;
      if (x < first) {
        const tile = tileAt(chunk.dim, tz);
        for (let z = 0; z < 16; z++) if (view.surface[z * 16 + 15]) tile.heights[(row + z + 1) * ROW] = view.heights[z * 16 + 15];
        continue;
      }
      const tile = tileAt(chunk.dim, tz);
      const col = (x - first) * 16;
      tile.chunks++;
      tile.x0 = Math.min(tile.x0, x * 16);
      tile.x1 = Math.max(tile.x1, x * 16 + 16);
      tile.z0 = Math.min(tile.z0, chunk.z * 16);
      tile.z1 = Math.max(tile.z1, chunk.z * 16 + 16);
      for (let z = 0; z < 16; z++) {
        const to = (row + z) * N + col;
        const high = (row + z + 1) * ROW + col + 1;
        for (let i = 0; i < 16; i++) {
          const kind = view.surface[z * 16 + i];
          if (!kind) continue;
          tile.surface[to + i] = kind;
          tile.heights[high + i] = view.heights[z * 16 + i];
        }
      }
      for (let z = 0; z < 4; z++) for (let i = 0; i < 4; i++) tile.biomes[(row / 4 + z) * BIOME_ROW + col / 4 + i] = view.biomes[z * 4 + i];
    }
  }

  // El borde del norte sale de la última fila del cuadro de arriba.
  for (const tile of open.values()) {
    const north = open.get(`${tile.dim}|${tile.tz - 1}`);
    if (north) tile.heights.set(north.heights.subarray(N * ROW, N * ROW + ROW), 0);
  }
  /** @type {BuiltTile[]} */
  const tiles = [];
  for (const tile of open.values()) {
    if (!tile.chunks) continue; // solo se tocó para el borde
    fillGaps(tile);
    const mini = shrink(paint(tile), { width: N, size: N, factor: FAR_SCALE });
    const { dim, tz, chunks, x0, z0, x1, z1 } = tile;
    tiles.push({ dim, tx, tz, chunks, bounds: { x0, z0, x1, z1 }, bytes: deflate(encodeNear(tile)), mini });
  }
  return { tiles, unreadable };
}

/** Donde no hay nada se repite la altura de al lado: así la orilla de lo guardado no sale con sombra. */
function fillGaps({ surface, heights }) {
  const there = (x, z) => x > 0 && z > 0 && x < ROW && z < ROW && surface[(z - 1) * N + x - 1] !== 0;
  for (let z = ROW - 1; z >= 0; z--) {
    for (let x = ROW - 1; x >= 0; x--) {
      const i = z * ROW + x;
      if (heights[i] !== NO_HEIGHT) continue;
      if (there(x + 1, z)) heights[i] = heights[i + 1];
      else if (there(x, z + 1)) heights[i] = heights[i + ROW];
      else if (x + 1 < ROW) heights[i] = heights[i + 1];
      else heights[i] = z + 1 < ROW ? heights[i + ROW] : 0;
    }
  }
}

/**
 * Junta las columnas que van llegando de los hilos: reparte los cuadros en archivos, arma los de lejos y,
 * al final, el índice.
 * @param {{
 *   columns: Iterable<number>,                                  las tx que van a llegar
 *   deflate: (bytes: Uint8Array) => Promise<Uint8Array>,
 *   writePart: (n: number, bytes: Uint8Array) => Promise<void>,  n empieza en 1
 * }} options
 */
export function createAssembler({ columns, deflate, writePart }) {
  /** @type {Map<string, { x0: number, z0: number, x1: number, z1: number, chunks: number, near: any[], far: any[] }>} */
  const dims = new Map();
  /** Cuadros de lejos a medio armar. @type {Map<string, { dim: string, fx: number, fz: number, pixels: Uint8Array }>} */
  const far = new Map();
  /** Cuántas columnas faltan para cada fila de cuadros de lejos: al llegar a 0 se guardan y se sueltan. */
  const waiting = new Map();
  for (const tx of columns) {
    const fx = Math.floor(tx / PER_FAR);
    waiting.set(fx, (waiting.get(fx) ?? 0) + 1);
  }
  let part = 1;
  /** @type {Uint8Array[]} */
  let pending = [];
  let used = 0;
  let total = 0;

  async function flush() {
    if (!used) return;
    if (part > MAX_PARTS) throw new Error(t('Este mundo es demasiado grande para guardar su mapa real.'));
    const bytes = new Uint8Array(used);
    let at = 0;
    for (const piece of pending) {
      bytes.set(piece, at);
      at += piece.length;
    }
    pending = [];
    used = 0;
    total += bytes.length;
    await writePart(part, bytes);
    part++;
  }

  /** @returns {Promise<[number, number, number]>} archivo, desde qué byte y cuántos */
  async function place(bytes) {
    if (used + bytes.length > PART_MAX_BYTES) await flush();
    const area = /** @type {[number, number, number]} */ ([part, used, bytes.length]);
    pending.push(bytes);
    used += bytes.length;
    return area;
  }

  const dimension = (dim) => {
    if (!dims.has(dim)) dims.set(dim, { x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity, chunks: 0, near: [], far: [] });
    return /** @type {NonNullable<ReturnType<typeof dims.get>>} */ (dims.get(dim));
  };

  return {
    /** Agrega una columna completa. Se llama de a una. @param {number} tx @param {BuiltTile[]} tiles */
    async add(tx, tiles) {
      const fx = Math.floor(tx / PER_FAR);
      for (const tile of tiles) {
        const to = dimension(tile.dim);
        to.x0 = Math.min(to.x0, tile.bounds.x0);
        to.z0 = Math.min(to.z0, tile.bounds.z0);
        to.x1 = Math.max(to.x1, tile.bounds.x1);
        to.z1 = Math.max(to.z1, tile.bounds.z1);
        to.chunks += tile.chunks;
        to.near.push([tx, tile.tz, ...(await place(tile.bytes))]);

        const fz = Math.floor(tile.tz / PER_FAR);
        const key = `${tile.dim}|${fx}|${fz}`;
        let image = far.get(key);
        if (!image) far.set(key, (image = { dim: tile.dim, fx, fz, pixels: new Uint8Array(FAR_BYTES) }));
        const x = (tx - fx * PER_FAR) * MINI;
        const z = (tile.tz - fz * PER_FAR) * MINI;
        for (let row = 0; row < MINI; row++) image.pixels.set(tile.mini.subarray(row * MINI * 4, (row + 1) * MINI * 4), ((z + row) * FAR_PIXELS + x) * 4);
      }
      const left = (waiting.get(fx) ?? 1) - 1;
      waiting.set(fx, left);
      if (left > 0) return;
      for (const [key, image] of far) {
        if (image.fx !== fx) continue;
        far.delete(key);
        dimension(image.dim).far.push([fx, image.fz, ...(await place(await deflate(image.pixels)))]);
      }
    },

    /**
     * Guarda lo que falta y devuelve el índice.
     * @param {{ id: string, name: string, seed: string|null, gameVersion: string|null, readAt: string, custom: boolean|null }} about
     * @returns {Promise<{ index: import('../api/contract.mjs').RealMapIndex, sizeBytes: number }>}
     */
    async finish(about) {
      await flush();
      if (!dims.size) throw new Error(t('Esta copia no tiene nada construido ni explorado en la superficie.'));
      const sorted = {};
      const byPlace = (a, b) => a[1] - b[1] || a[0] - b[0];
      for (const dim of REAL_MAP_DIMS) {
        const found = dims.get(dim);
        if (found) sorted[dim] = { ...found, near: found.near.sort(byPlace), far: found.far.sort(byPlace) };
      }
      return { index: { format: REAL_MAP_FORMAT, ...about, surfaces: [...SURFACES], biomes: [...BIOMES], dims: sorted }, sizeBytes: total };
    },
  };
}

