// El formato del mapa real (ADR 0031): qué trae cada cuadro, el índice y la referencia que guarda el mundo.
// Sin Node ni DOM. Lo que llega de otro dispositivo se revisa aquí antes de usarlo.

import { t } from '../i18n/index.mjs';

export const REAL_MAP_FORMAT = 1;
/** Lado de un cuadro de cerca, en bloques: un píxel por bloque. */
export const NEAR_BLOCKS = 512;
/** Cada cuántos bloques se guarda el bioma en los cuadros de cerca. */
export const BIOME_STEP = 4;
/** Lado de un cuadro de lejos, en píxeles, y cuántos bloques junta cada uno. */
export const FAR_PIXELS = 512;
export const FAR_SCALE = 16;
export const FAR_BLOCKS = FAR_PIXELS * FAR_SCALE;
/** Lo que pesa como máximo cada archivo de datos, para que la sincronización lo pase de una vez. */
export const PART_MAX_BYTES = 2 * 1024 * 1024;
/** Unos 400 MB. Un mapa más grande que esto no se guarda. */
export const MAX_PARTS = 200;
export const INDEX_MAX_BYTES = 4 * 1024 * 1024;

const NEAR = NEAR_BLOCKS;
const ROW = NEAR + 1;
const BIOMES = NEAR / BIOME_STEP;
/** Bytes de un cuadro de cerca sin comprimir, y de uno de lejos. */
export const NEAR_BYTES = NEAR * NEAR + ROW * ROW * 2 + BIOMES * BIOMES;
export const FAR_BYTES = FAR_PIXELS * FAR_PIXELS * 4;

/** Las dimensiones que tienen mapa real: el Nether tiene techo y desde arriba no se ve nada. */
export const REAL_MAP_DIMS = Object.freeze(['overworld', 'end']);
/** El mundo llega a 30 millones de bloques del origen. */
const LIMIT = 30_000_000 + FAR_BLOCKS;

/**
 * @typedef {object} NearTile
 * @property {Uint8Array} surface   NEAR × NEAR, por filas de z: lugar en `index.surfaces`; 0 donde no hay nada.
 * @property {Int16Array} heights   (NEAR + 1)²: la primera fila es la del vecino del norte y la primera columna, la del
 *   oeste, para que la sombra case entre cuadros. Donde no hay nada repite una altura de al lado.
 * @property {Uint8Array} biomes    (NEAR / BIOME_STEP)²: lugar en `index.biomes`; 0 si no se sabe.
 */

/**
 * Los bytes de un cuadro de cerca, listos para comprimir. Las alturas van como la diferencia con la de al lado, y
 * los bytes altos aparte: así pesan mucho menos.
 * @param {NearTile} tile
 */
export function encodeNear({ surface, heights, biomes }) {
  const out = new Uint8Array(NEAR_BYTES);
  out.set(surface, 0);
  const low = NEAR * NEAR;
  const high = low + ROW * ROW;
  for (let z = 0; z < ROW; z++) {
    let before = z ? heights[(z - 1) * ROW] : 0;
    for (let x = 0; x < ROW; x++) {
      const i = z * ROW + x;
      const step = heights[i] - before;
      before = heights[i];
      out[low + i] = step;
      out[high + i] = step >> 8;
    }
  }
  out.set(biomes, high + ROW * ROW);
  return out;
}

/** @param {Uint8Array} bytes  ya descomprimidos @returns {NearTile} */
export function decodeNear(bytes) {
  if (bytes.length !== NEAR_BYTES) throw new Error(t('El mapa real está dañado.'));
  const low = NEAR * NEAR;
  const high = low + ROW * ROW;
  const heights = new Int16Array(ROW * ROW);
  for (let z = 0; z < ROW; z++) {
    let before = z ? heights[(z - 1) * ROW] : 0;
    for (let x = 0; x < ROW; x++) {
      const i = z * ROW + x;
      before += bytes[low + i] | (bytes[high + i] << 8);
      heights[i] = before;
      before = heights[i];
    }
  }
  return { surface: bytes.subarray(0, low), heights, biomes: bytes.subarray(high + ROW * ROW) };
}

/**
 * Descomprime un cuadro (`realMaps.tile`). No acepta más bytes que los que puede traer uno.
 * @param {Uint8Array} bytes
 * @param {'near'|'far'} level
 * @returns {Promise<Uint8Array>}
 */
export async function inflateTile(bytes, level) {
  const size = level === 'near' ? NEAR_BYTES : FAR_BYTES;
  const out = new Uint8Array(size);
  let at = 0;
  try {
    const reader = new Blob([/** @type {any} */ (bytes)]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (at + value.length > size) {
        await reader.cancel();
        throw new Error('de más'); // i18n: no se ve
      }
      out.set(value, at);
      at += value.length;
    }
    if (at !== size) throw new Error('de menos'); // i18n: no se ve
  } catch (cause) {
    throw new Error(t('El mapa real está dañado.'), { cause });
  }
  return out;
}

// ---------------------------------------------------------------- índice y referencia

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** ¿Es el id de un mapa real? También sirve para no armar rutas con cualquier texto. */
export const isRealMapId = (id) => typeof id === 'string' && UUID.test(id);

const damaged = () => new Error(t('El mapa real está dañado.'));
const isInt = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const shortText = (v, max) => {
  if (typeof v !== 'string' || !v || v.length > max) throw damaged();
  return v;
};
const optional = (v, max) => (v === null || v === undefined ? null : shortText(v, max));
const isoDate = (v) => {
  if (typeof v !== 'string' || v.length > 40 || Number.isNaN(Date.parse(v))) throw damaged();
  return new Date(v).toISOString();
};

function cleanAreas(list, blocks) {
  if (!Array.isArray(list) || list.length > 100_000) throw damaged();
  const most = Math.ceil(LIMIT / blocks);
  return list.map((area) => {
    if (!Array.isArray(area) || area.length !== 5) throw damaged();
    const [tx, tz, part, offset, length] = area;
    const fits = isInt(tx, -most, most) && isInt(tz, -most, most) && isInt(part, 1, MAX_PARTS) && isInt(offset, 0, PART_MAX_BYTES) && isInt(length, 1, PART_MAX_BYTES);
    if (!fits || offset + length > PART_MAX_BYTES) throw damaged();
    return /** @type {[number, number, number, number, number]} */ ([tx, tz, part, offset, length]);
  });
}

function cleanDimension(dim) {
  if (!isObject(dim)) throw damaged();
  const { x0, z0, x1, z1, chunks } = dim;
  if (![x0, z0, x1, z1].every((v) => isInt(v, -LIMIT, LIMIT)) || x1 <= x0 || z1 <= z0 || !isInt(chunks, 1, 1e9)) throw damaged();
  return { x0, z0, x1, z1, chunks, near: cleanAreas(dim.near, NEAR_BLOCKS), far: cleanAreas(dim.far, FAR_BLOCKS) };
}

/**
 * Revisa un índice que viene de un archivo y devuelve solo lo que se conoce. Falla si no sirve.
 * @param {any} value
 * @returns {import('../api/contract.mjs').RealMapIndex}
 */
export function cleanIndex(value) {
  if (!isObject(value)) throw damaged();
  if (Number.isInteger(value.format) && value.format > REAL_MAP_FORMAT) {
    throw new Error(t('Este mapa real se guardó con una versión más nueva de la app. Actualízala para verlo.'));
  }
  if (value.format !== REAL_MAP_FORMAT || !isRealMapId(value.id) || !isObject(value.dims)) throw damaged();
  const names = (list) => {
    if (!Array.isArray(list) || !list.length || list.length > 256 || list.some((v) => typeof v !== 'string' || v.length > 64)) throw damaged();
    return [...list];
  };
  /** @type {import('../api/contract.mjs').RealMapIndex['dims']} */
  const dims = {};
  for (const dim of REAL_MAP_DIMS) if (value.dims[dim] !== undefined) dims[dim] = cleanDimension(value.dims[dim]);
  if (!Object.keys(dims).length) throw damaged();
  return {
    format: REAL_MAP_FORMAT,
    id: value.id,
    name: shortText(value.name, 200),
    seed: optional(value.seed, 40),
    gameVersion: optional(value.gameVersion, 40),
    readAt: isoDate(value.readAt),
    custom: typeof value.custom === 'boolean' ? value.custom : null,
    surfaces: names(value.surfaces),
    biomes: names(value.biomes),
    dims,
  };
}

/** Cuántos archivos de datos usa un índice. */
export function partsOf(index) {
  let parts = 0;
  for (const dim of Object.values(index.dims)) for (const area of [...dim.near, ...dim.far]) parts = Math.max(parts, area[2]);
  return parts;
}

/**
 * La referencia que guarda el mundo.
 * @param {import('../api/contract.mjs').RealMapIndex} index
 * @param {number} sizeBytes
 * @returns {import('../api/contract.mjs').WorldRealMap}
 */
export const referenceOf = (index, sizeBytes) => ({ id: index.id, name: index.name, readAt: index.readAt, parts: partsOf(index), sizeBytes });

/**
 * Revisa una referencia que viene de otro dispositivo o de la base. Falla si no sirve.
 * @param {any} value
 * @returns {import('../api/contract.mjs').WorldRealMap|null}
 */
export function cleanReference(value) {
  if (value === null || value === undefined) return null;
  if (!isObject(value) || !isRealMapId(value.id) || !isInt(value.parts, 1, MAX_PARTS) || !isInt(value.sizeBytes, 0, (MAX_PARTS + 1) * INDEX_MAX_BYTES)) throw damaged();
  return { id: value.id, name: shortText(value.name, 200), readAt: isoDate(value.readAt), parts: value.parts, sizeBytes: value.sizeBytes };
}

/**
 * Lo que se le dice a la ventana de un mapa recién leído.
 * @param {import('../api/contract.mjs').RealMapIndex} index
 * @param {number} sizeBytes
 * @returns {import('../api/contract.mjs').RealMapInfo}
 */
export function infoOf(index, sizeBytes) {
  const main = /** @type {import('../api/contract.mjs').RealMapDimension} */ (index.dims.overworld ?? index.dims.end);
  const { id, name, seed, gameVersion, readAt, custom } = index;
  const bounds = { x0: main.x0, z0: main.z0, x1: main.x1, z1: main.z1 };
  return { id, name, seed, gameVersion, readAt, parts: partsOf(index), sizeBytes, chunks: main.chunks, bounds, custom };
}

/**
 * Dónde está un cuadro, o null si ahí no hay nada.
 * @param {import('../api/contract.mjs').RealMapIndex} index
 * @param {{ dim: string, level: string, tx: number, tz: number }} tile
 * @returns {{ part: number, offset: number, length: number }|null}
 */
export function findTile(index, { dim, level, tx, tz }) {
  const list = level === 'near' || level === 'far' ? index.dims[dim]?.[level] : null;
  const area = list?.find((a) => a[0] === tx && a[1] === tz);
  return area ? { part: area[2], offset: area[3], length: area[4] } : null;
}
