// Los cuadros del mapa real (ADR 0031) en pantalla: a qué escala se ven, cuáles hay, en qué orden se
// piden y se dibujan, y cómo se pintan. Sin DOM: corre en la ventana, en el worker y en las pruebas.
//
// Un cuadro en pantalla es siempre un cuadro guardado completo: de cerca (`near`), 512 × 512 bloques, y
// de lejos (`far`), 512 × 512 píxeles de 16 bloques. A una escala más gruesa es la misma imagen,
// promediada. Así cada uno se descomprime y se pinta una sola vez, en un solo worker; con cuadros de
// 128 celdas, como los de los biomas, a escala 1 habría que abrir el mismo 16 veces.

import { BIOME_STEP, FAR_BLOCKS, FAR_SCALE, NEAR_BLOCKS, createPainter, decodeNear, inflateTile, shrink } from '../../../core/real-map/index.mjs';
import { LruCache } from './tile-cache.mjs';

/** Bloques por píxel de cada escala. Hasta 4 salen de los cuadros de cerca. */
export const REAL_SCALES = Object.freeze([1, 2, 4, 16, 64, 256]);
/** Una celda mide al menos esto en pantalla. Menos de 1, por el redondeo de la rueda del ratón. */
const MIN_CELL_PX = 0.98;
/** Lo mínimo que se achica una celda de cerca para no pasar todavía al mapa de lejos, y con cuántos cuadros a la vista. */
const SMALLEST_CELL_PX = 0.49;
const MAX_CLOSE = 300;
/** Con más cuadros que estos en pantalla, los de cerca ya no sirven de relevo: tardaría más dibujarlos. */
const MAX_STAND_INS = 600;
/** Lado, en píxeles, de un cuadro sin achicar. Es igual en los dos niveles. */
const SIDE = NEAR_BLOCKS;
/** Donde no hay nada guardado, en `realHeights`. */
export const NO_HEIGHT = -32768;

/**
 * @typedef {'near'|'far'} Level
 * @typedef {import('../../../core/api/contract.mjs').RealMapIndex} RealMapIndex
 * @typedef {{ index: RealMapIndex, dim: string }} RealView   el mapa real que se ve y en qué dimensión
 * @typedef {{ tx: number, tz: number, d: number }} Tile      d: qué tan lejos queda del centro
 */

/**
 * La escala para un acercamiento: la más fina cuya celda se distingue. De 4 a 16 el salto se nota mucho: con
 * `rect`, lo que se ve, los de cerca siguen un poco más allá mientras no sean demasiados (se dibujan suavizados).
 * @param {number} bpp
 * @param {import('./view.mjs').Rect} [rect]
 */
export function pickRealScale(bpp, rect) {
  const scale = REAL_SCALES.find((s) => s / bpp >= MIN_CELL_PX) ?? REAL_SCALES[REAL_SCALES.length - 1];
  const near = FAR_SCALE / 4;
  if (scale !== FAR_SCALE || !rect || near / bpp < SMALLEST_CELL_PX) return scale;
  return ((rect.x1 - rect.x0) / NEAR_BLOCKS) * ((rect.z1 - rect.z0) / NEAR_BLOCKS) <= MAX_CLOSE ? near : scale;
}

/** De qué cuadros guardados sale una escala. @returns {Level} */
export const levelOf = (scale) => (scale < FAR_SCALE ? 'near' : 'far');
/** Bloques que cubre un cuadro de lado. */
export const spanOf = (level) => (level === 'near' ? NEAR_BLOCKS : FAR_BLOCKS);
/** Cuántos píxeles guardados junta cada celda. */
const factorOf = (scale) => (levelOf(scale) === 'near' ? scale : scale / FAR_SCALE);
/** Lo que pesa la imagen de un cuadro, en bytes. */
const weightOf = (scale) => (SIDE / factorOf(scale)) ** 2 * 4;

/** Bloques de un cuadro (x1 y z1 ya no son parte). */
export function realTileRect(level, tx, tz) {
  const span = spanOf(level);
  return { x0: tx * span, z0: tz * span, x1: (tx + 1) * span, z1: (tz + 1) * span };
}

/** Llave de la imagen de un cuadro. El id basta: los datos de un mapa nunca cambian. */
export const realTileKey = ({ index, dim }, scale, tx, tz) => `real|${index.id}|${dim}|${scale}|${tx}|${tz}`;

/**
 * Los cuadros guardados que tocan un área, del centro hacia afuera.
 * @param {RealView} real
 * @param {Level} level
 * @param {import('./view.mjs').Rect} rect
 * @returns {Tile[]}
 */
export function realTilesIn({ index, dim }, level, rect) {
  const span = spanOf(level);
  const mx = (rect.x0 + rect.x1) / 2 / span - 0.5;
  const mz = (rect.z0 + rect.z1) / 2 / span - 0.5;
  const out = [];
  for (const [tx, tz] of index.dims[dim]?.[level] ?? []) {
    if (tx * span >= rect.x1 || (tx + 1) * span <= rect.x0 || tz * span >= rect.z1 || (tz + 1) * span <= rect.z0) continue;
    out.push({ tx, tz, d: Math.hypot(tx - mx, tz - mz) });
  }
  return out.sort((a, b) => a.d - b.d);
}

/** ¿Hay algo guardado en este lugar? Por cuadros: cerca de la orilla también cuenta. */
export const realIsAt = (real, { x, z }) => realTilesIn(real, 'near', { x0: x, z0: z, x1: x + 1, z1: z + 1 }).length > 0;

/** Las dos orillas de lo guardado, como puntos: para que el mapa las muestre todas (viewToFit). */
export function realCorners({ index, dim }) {
  const { x0, z0, x1, z1 } = index.dims[dim];
  return [{ x: x0, z: z0 }, { x: x1 - 1, z: z1 - 1 }];
}

/**
 * Qué cuadros pedir y con qué prioridad (menor = antes). Primero, el mapa de lejos, que es una o dos
 * imágenes y sirve de relevo; después, lo que se ve; al final, una orilla para que arrastrar no muestre huecos.
 * @param {RealView} real
 * @param {number} bpp
 * @param {import('./view.mjs').Rect} rect  lo que se ve
 * @param {number} [room]  bytes de imágenes que caben en memoria: si la orilla no cabe, no se pide
 * @returns {{ scale: number, tx: number, tz: number, priority: number }[]}
 */
export function realTilesToAsk(real, bpp, rect, room = Infinity) {
  const scale = pickRealScale(bpp, rect);
  const level = levelOf(scale);
  const seen = realTilesIn(real, level, rect);
  const out = [];
  if (level === 'near') for (const { tx, tz, d } of realTilesIn(real, 'far', rect)) out.push({ scale: FAR_SCALE, tx, tz, priority: -3 + d * 0.01 });
  for (const { tx, tz, d } of seen) out.push({ scale, tx, tz, priority: -2 + d * 0.01 });
  const span = spanOf(level);
  const ring = realTilesIn(real, level, { x0: rect.x0 - span, z0: rect.z0 - span, x1: rect.x1 + span, z1: rect.z1 + span });
  if (ring.length * weightOf(scale) <= room) {
    const shown = new Set(seen.map((t) => `${t.tx},${t.tz}`));
    for (const { tx, tz, d } of ring) if (!shown.has(`${tx},${tz}`)) out.push({ scale, tx, tz, priority: 1000 + d });
  }
  return out;
}

/** Las otras escalas del mismo cuadro, de la que mejor lo reemplaza a la peor: primero las más finas. */
function otherScales(scale) {
  const same = REAL_SCALES.filter((s) => s !== scale && levelOf(s) === levelOf(scale));
  return [...same.filter((s) => s < scale).reverse(), ...same.filter((s) => s > scale)];
}

/**
 * Qué imágenes se dibujan, en orden. Lo que todavía no llega se cubre con lo que haya de otra escala.
 * @param {RealView} real
 * @param {number} bpp
 * @param {import('./view.mjs').Rect} rect
 * @param {(key: string) => boolean} has  ¿ya está esa imagen?
 * @returns {{ keys: string[], draw: { key: string, level: Level, tx: number, tz: number }[] }}
 *   keys: las de esta escala, estén o no
 */
export function realDrawList(real, bpp, rect, has) {
  const scale = pickRealScale(bpp, rect);
  const level = levelOf(scale);
  const draw = [];
  /** La mejor imagen que haya de un cuadro. */
  const put = (lv, { tx, tz }, scales) => {
    const best = scales.map((s) => realTileKey(real, s, tx, tz)).find(has);
    if (best) draw.push({ key: best, level: lv, tx, tz });
  };
  const seen = realTilesIn(real, level, rect);
  const keys = seen.map(({ tx, tz }) => realTileKey(real, scale, tx, tz));
  const late = keys.some((key) => !has(key));
  if (late && level === 'near') for (const tile of realTilesIn(real, 'far', rect)) put('far', tile, [FAR_SCALE, ...otherScales(FAR_SCALE)]);
  for (const tile of seen) put(level, tile, [scale, ...otherScales(scale)]);
  if (late && level === 'far') {
    const near = realTilesIn(real, 'near', rect);
    if (near.length <= MAX_STAND_INS) for (const tile of near) put('near', tile, [4, 2, 1]);
  }
  return { keys, draw };
}

// ---------------------------------------------------------------- en el worker

/**
 * Pega un cuadro ya achicado en una imagen; lo transparente no tapa nada.
 * @param {Uint8ClampedArray} out  RGBA de area.width × area.height
 * @param {import('./image-areas.mjs').ImageArea} area
 * @param {{ level: Level, tx: number, tz: number }} tile
 * @param {ArrayLike<number>} pixels  RGBA de side × side
 * @param {number} side
 */
export function pasteTile(out, area, { level, tx, tz }, pixels, side) {
  const { x0, z0, width, height, scale } = area;
  const left = (tx * spanOf(level)) / scale - Math.floor(x0 / scale);
  const top = (tz * spanOf(level)) / scale - Math.floor(z0 / scale);
  for (let row = Math.max(0, -top); row < side && top + row < height; row++) {
    for (let col = Math.max(0, -left); col < side && left + col < width; col++) {
      const from = (row * side + col) * 4;
      if (!pixels[from + 3]) continue;
      const to = ((top + row) * width + left + col) * 4;
      for (let i = 0; i < 4; i++) out[to + i] = pixels[from + i];
    }
  }
}

/** ¿Quedó algo transparente en la imagen? */
export function hasHoles(pixels) {
  for (let i = 3; i < pixels.length; i += 4) if (!pixels[i]) return true;
  return false;
}

/**
 * Pone `under` donde la imagen quedó transparente. Cambia `pixels`.
 * @param {Uint8ClampedArray} pixels
 * @param {import('./image-areas.mjs').ImageArea} area
 * @param {ArrayLike<number>} under
 * @param {import('./image-areas.mjs').ImageArea} underArea  cubre a `area`; puede tener las celdas más grandes
 */
export function fillHoles(pixels, area, under, underArea) {
  const cell = (at, from) => Math.floor((at - from) / underArea.scale);
  for (let row = 0, i = 0; row < area.height; row++) {
    const line = cell(area.z0 + row * area.scale, underArea.z0) * underArea.width;
    for (let col = 0; col < area.width; col++, i += 4) {
      if (pixels[i + 3]) continue;
      const from = (line + cell(area.x0 + col * area.scale, underArea.x0)) * 4;
      for (let c = 0; c < 4; c++) pixels[i + c] = under[from + c];
    }
  }
}

/** La Y de cada bloque de un cuadro de cerca, por filas de z; NO_HEIGHT donde no hay nada. */
export function heightsOf({ surface, heights }) {
  const out = new Int16Array(SIDE * SIDE);
  for (let z = 0; z < SIDE; z++) {
    for (let x = 0; x < SIDE; x++) out[z * SIDE + x] = surface[z * SIDE + x] ? heights[(z + 1) * (SIDE + 1) + x + 1] : NO_HEIGHT;
  }
  return out;
}

/** La altura exacta de un bloque en lo que da heightsOf() para su cuadro, o null si ahí no hay nada. */
export function blockHeight(heights, x, z) {
  const at = (v) => ((v % SIDE) + SIDE) % SIDE;
  const y = heights[at(z) * SIDE + at(x)];
  return y === NO_HEIGHT ? null : y;
}

/** El bioma que guardó el juego en un bloque, como lugar en `index.biomes`; 0 si no se sabe. */
export function blockBiome(biomes, x, z) {
  const at = (v) => Math.floor((((v % SIDE) + SIDE) % SIDE) / BIOME_STEP);
  return biomes[at(z) * (SIDE / BIOME_STEP) + at(x)];
}

/**
 * Lo que atiende el worker del mapa real: no usa el motor.
 * `map` es { id, surfaces, biomes } del índice y `bytes`, un cuadro comprimido de `realMaps.tile`.
 * @param {{ keep?: number }} [opts]  cuántos cuadros pintados se guardan (1 MB cada uno)
 */
export function createRealMapService({ keep = 3 } = {}) {
  /** Al cambiar de escala se vuelven a pedir los mismos; el de lejos sirve para tres escalas. */
  const painted = new LruCache(keep);
  const painters = new LruCache(2);

  function painterOf(map) {
    if (!painters.has(map.id)) painters.set(map.id, createPainter(map));
    return painters.get(map.id);
  }

  /** Un cuadro guardado, en RGBA de 512 × 512. */
  async function picture(map, dim, { level, tx, tz, bytes }) {
    const key = `${map.id}|${dim}|${level}|${tx}|${tz}`;
    if (!painted.has(key)) {
      const raw = await inflateTile(bytes, level);
      painted.set(key, level === 'near' ? painterOf(map)(decodeNear(raw)) : raw);
    }
    return painted.get(key);
  }

  const small = (pixels, factor) => shrink(pixels, { width: SIDE, size: SIDE, factor });

  const ops = {
    /** La imagen de un cuadro a una escala. */
    async realTile({ map, dim, scale, tx, tz, bytes }) {
      const factor = factorOf(scale);
      const full = await picture(map, dim, { level: levelOf(scale), tx, tz, bytes });
      // Sin achicar es la que se guarda aquí: se manda una copia.
      const pixels = factor === 1 ? new Uint8ClampedArray(full) : small(full, factor);
      const side = SIDE / factor;
      return { result: { pixels, width: side, height: side }, transfer: [pixels.buffer] };
    },
    /** La altura de cada bloque de un cuadro de cerca y su bioma (cada BIOME_STEP), para lo que hay bajo el cursor. */
    async realGround({ bytes }) {
      const tile = decodeNear(await inflateTile(bytes, 'near'));
      const heights = heightsOf(tile);
      const biomes = tile.biomes.slice();
      return { result: { heights, biomes }, transfer: [heights.buffer, biomes.buffer] };
    },
    /** Una imagen fija (image-areas.mjs) con esos cuadros; transparente donde no hay nada. */
    async realImage({ map, dim, area, tiles }) {
      const factor = factorOf(area.scale);
      const pixels = new Uint8ClampedArray(area.width * area.height * 4);
      for (const tile of tiles) {
        const full = await picture(map, dim, tile);
        pasteTile(pixels, area, tile, factor === 1 ? full : small(full, factor), SIDE / factor);
      }
      return { result: { pixels, width: area.width, height: area.height }, transfer: [pixels.buffer] };
    },
  };

  return {
    /** ¿Es una operación de aquí? */
    has: (op) => Object.hasOwn(ops, op),
    /** @returns {Promise<{ result: any, transfer: Transferable[] }>} */
    handle: (op, args) => ops[op](args),
  };
}

