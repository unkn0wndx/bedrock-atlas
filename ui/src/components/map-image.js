// Imágenes fijas del mapa de biomas: miniaturas de las tarjetas, el pedazo de mapa de Inicio y la
// "foto del mapa" que se guarda antes de cambiar la generación de un mundo. El worker las calcula
// (shared-engines.js), para no trabar la pantalla. El mapa interactivo vive en ui/src/map.

import { photoArea, previewArea, thumbnailArea } from '../map/image-areas.mjs';
import { withImageEngine } from '../map/shared-engines.js';
import { t } from '../../../core/i18n/index.mjs';

/** Lo que espera la persona en la pantalla que abrió va antes que las miniaturas. */
const FIRST = -10;

const worldArg = ({ seed, genVersion }) => ({ seed, genVersion });

function makeCanvas(width, height) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

async function toPngBlob({ pixels, width, height }) {
  const canvas = makeCanvas(width, height);
  canvas.getContext('2d').putImageData(new ImageData(pixels, width, height), 0, 0);
  if (canvas.convertToBlob) return canvas.convertToBlob({ type: 'image/png' });
  return new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error(t('No se pudo crear la imagen')))), 'image/png'));
}

/** @param {import('../map/image-areas.mjs').ImageArea} area */
async function paintArea(world, dim, area, priority = 0) {
  return toPngBlob(await withImageEngine((client) => client.call('image', { world: worldArg(world), dim, ...area }, { priority })));
}

/** Las miniaturas se recuerdan mientras la app está abierta. */
const thumbnails = new Map();

/**
 * URL (blob:) de una miniatura del mapa alrededor del origen.
 * @param {{ seed: string, genVersion: string }} world
 * @param {'card'|'small'} [size]
 * @returns {Promise<string>}
 */
export function worldThumbnailUrl(world, size = 'card') {
  const key = `${world.seed}|${world.genVersion}|${size}`;
  if (!thumbnails.has(key)) {
    const job = paintArea(world, 'overworld', thumbnailArea(size)).then((blob) => URL.createObjectURL(blob));
    job.catch(() => thumbnails.delete(key)); // si falló, se puede reintentar luego
    thumbnails.set(key, job);
  }
  return thumbnails.get(key);
}

/**
 * Un pedazo del mapa, como se vería al abrirlo ahí.
 * @param {{ seed: string, genVersion: string }} world
 * @param {{ dim: 'overworld'|'nether'|'end', cx: number, cz: number, bpp: number }} view  el centro en bloques y los bloques por píxel
 * @param {{ width: number, height: number }} size  en píxeles
 * @returns {Promise<{ url: string, left: number, top: number, width: number, height: number }>}
 *   url: blob:, hay que soltarla con URL.revokeObjectURL. left y top: píxeles desde el centro de la vista
 */
export async function mapPreview(world, view, size) {
  const area = previewArea(view, size);
  const url = URL.createObjectURL(await paintArea(world, view.dim, area, FIRST));
  const { cx, cz, bpp } = view;
  return { url, left: (area.x0 - cx) / bpp, top: (area.z0 - cz) / bpp, width: (area.width * area.scale) / bpp, height: (area.height * area.scale) / bpp };
}

/** Dónde aparece tu personaje la primera vez, calculado con el motor. */
export function estimateSpawn(world) {
  return withImageEngine((client) => client.call('spawn', { world: worldArg(world) }, { priority: FIRST }));
}

/**
 * Foto del mapa de un mundo con su generación actual, lista para `snapshots.save`.
 * @param {{ seed: string, genVersion: string }} world
 */
export async function captureMapPhoto(world, dim = 'overworld') {
  const area = photoArea();
  const blob = await paintArea(world, dim, area, FIRST);
  const { x0, z0, scale } = area;
  return {
    dim,
    genVersion: world.genVersion,
    x0,
    z0,
    x1: x0 + area.width * scale,
    z1: z0 + area.height * scale,
    scale,
    png: new Uint8Array(await blob.arrayBuffer()),
  };
}
