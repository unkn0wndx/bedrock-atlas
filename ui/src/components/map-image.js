// Imágenes chicas del mapa de biomas, hechas con el motor: miniaturas de las tarjetas, el
// pedazo de mapa de Inicio y la "foto del mapa" que se guarda antes de cambiar la generación de un mundo.
// El mapa interactivo vive en ui/src/map; esto solo pinta un rectángulo de biomas.

import { DIM } from '../../../engine/index.mjs';
import { loadSharedEngine } from '../api/generations.js';
import { buildPalette, paintIds } from '../map/palette.mjs';
import { SCALES } from '../map/view.mjs';
import { t } from '../../../core/i18n/index.mjs';

// Misma paleta suavizada que el mapa interactivo, para que miniaturas y fotos se vean igual.
let palette = null;

/**
 * Colores de biomas de un área, como RGBA.
 * @param {any} engine  de loadSharedEngine()
 * @param {{ seed: string, genVersion: string, dim?: 'overworld'|'nether'|'end', x0: number, z0: number, width: number, height: number, scale: number }} area
 *   x0, z0 en bloques; width y height en píxeles; scale = bloques por píxel.
 */
export function biomeRgba(engine, { seed, genVersion, dim = 'overworld', x0, z0, width, height, scale }) {
  const world = engine.world({ version: genVersion, seed, dim: DIM[dim] });
  try {
    const ids = world.biomes({ scale, x: Math.floor(x0 / scale), z: Math.floor(z0 / scale), w: width, h: height });
    palette ??= buildPalette(engine.biomeColors);
    return paintIds(ids, palette);
  } finally {
    world.dispose();
  }
}

function makeCanvas(width, height) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

async function toPngBlob(rgba, width, height) {
  const canvas = makeCanvas(width, height);
  canvas.getContext('2d').putImageData(new ImageData(rgba, width, height), 0, 0);
  if (canvas.convertToBlob) return canvas.convertToBlob({ type: 'image/png' });
  return new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error(t('No se pudo crear la imagen')))), 'image/png'));
}

/** Deja respirar a la interfaz entre una imagen y otra. */
const breathe = () => new Promise((done) => setTimeout(done, 0));

// Las miniaturas se calculan de una en una y se recuerdan mientras la app está abierta.
const thumbnails = new Map();
let queue = Promise.resolve();

/**
 * URL (blob:) de una miniatura del mapa alrededor del origen.
 * @param {{ seed: string, genVersion: string }} world
 * @returns {Promise<string>}
 */
export function worldThumbnailUrl(world) {
  const key = `${world.seed}|${world.genVersion}`;
  if (!thumbnails.has(key)) {
    const job = queue.then(async () => {
      const engine = await loadSharedEngine();
      await breathe();
      const width = 320;
      const height = 180;
      const scale = 16;
      const rgba = biomeRgba(engine, { seed: world.seed, genVersion: world.genVersion, x0: (-width / 2) * scale, z0: (-height / 2) * scale, width, height, scale });
      return URL.createObjectURL(await toPngBlob(rgba, width, height));
    });
    queue = job.catch(() => {});
    job.catch(() => thumbnails.delete(key)); // si falló, se puede reintentar luego
    thumbnails.set(key, job);
  }
  return thumbnails.get(key);
}

/** Lado mínimo de una celda en el pedazo de mapa de Inicio, en píxeles: se ve bien y es rápido. */
const PREVIEW_CELL_PX = 2;

/**
 * Un pedazo del mapa, como se vería al abrirlo ahí.
 * @param {{ seed: string, genVersion: string }} world
 * @param {{ dim: 'overworld'|'nether'|'end', cx: number, cz: number, bpp: number }} view  el centro en bloques y los bloques por píxel
 * @param {{ width: number, height: number }} size  en píxeles
 * @returns {Promise<{ url: string, left: number, top: number, width: number, height: number }>}
 *   url: blob:, hay que soltarla con URL.revokeObjectURL. left y top: píxeles desde el centro de la vista
 */
export async function mapPreview(world, { dim, cx, cz, bpp }, { width, height }) {
  const engine = await loadSharedEngine();
  await breathe();
  const scale = SCALES.find((s) => s / bpp >= PREVIEW_CELL_PX) ?? SCALES.at(-1);
  const col = Math.floor((cx - (width / 2) * bpp) / scale);
  const row = Math.floor((cz - (height / 2) * bpp) / scale);
  const cols = Math.ceil((width * bpp) / scale) + 1;
  const rows = Math.ceil((height * bpp) / scale) + 1;
  const rgba = biomeRgba(engine, { seed: world.seed, genVersion: world.genVersion, dim, x0: col * scale, z0: row * scale, width: cols, height: rows, scale });
  const url = URL.createObjectURL(await toPngBlob(rgba, cols, rows));
  return { url, left: (col * scale - cx) / bpp, top: (row * scale - cz) / bpp, width: (cols * scale) / bpp, height: (rows * scale) / bpp };
}

/** Dónde aparece tu personaje la primera vez, calculado con el motor. */
export async function estimateSpawn({ seed, genVersion }) {
  const engine = await loadSharedEngine();
  const world = engine.world({ version: genVersion, seed, dim: DIM.overworld });
  try {
    return world.estimateSpawn();
  } finally {
    world.dispose();
  }
}

/**
 * Foto del mapa de un mundo con su generación actual, lista para `snapshots.save`.
 * Cubre 4096 × 2304 bloques alrededor del origen (1 píxel = 8 bloques).
 * @param {{ seed: string, genVersion: string }} world
 */
export async function captureMapPhoto(world, dim = 'overworld') {
  const engine = await loadSharedEngine();
  await breathe();
  const width = 512;
  const height = 288;
  const scale = 8;
  const x0 = (-width / 2) * scale;
  const z0 = (-height / 2) * scale;
  const rgba = biomeRgba(engine, { seed: world.seed, genVersion: world.genVersion, dim, x0, z0, width, height, scale });
  const blob = await toPngBlob(rgba, width, height);
  return {
    dim,
    genVersion: world.genVersion,
    x0,
    z0,
    x1: x0 + width * scale,
    z1: z0 + height * scale,
    scale,
    png: new Uint8Array(await blob.arrayBuffer()),
  };
}
