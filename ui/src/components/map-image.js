// Imágenes fijas del mapa: miniaturas de las tarjetas, el pedazo de mapa de Inicio y la "foto del
// mapa" que se guarda antes de cambiar la generación de un mundo. El worker las calcula
// (shared-engines.js), para no trabar la pantalla. El mapa interactivo vive en ui/src/map.
// Si el mundo tiene mapa real, salen con él; la foto no: guarda lo que daba la semilla.

import { photoArea, previewArea, realPreviewArea, realThumbnailArea, thumbnailArea } from '../map/image-areas.mjs';
import { paintMap, realViewOf } from '../map/real-image.js';
import { realCorners } from '../map/real-tiles.mjs';
import { withImageEngine } from '../map/shared-engines.js';
import { viewToFit } from '../map/view.mjs';
import { t } from '../../../core/i18n/index.mjs';

/** @typedef {{ seed: string, genVersion: string, isCustomMap?: boolean, realMap?: import('../../../core/api/contract.mjs').WorldRealMap|null }} MapWorld */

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

/**
 * @param {import('../map/image-areas.mjs').ImageArea} area
 * @param {import('../map/real-tiles.mjs').RealView|null} [real]  el mapa real con el que se pinta
 */
async function paintArea(world, dim, area, priority = 0, real = null) {
  return toPngBlob(await withImageEngine((client) => paintMap(client, world, dim, real, area, priority)));
}

/** Las miniaturas se recuerdan mientras la app está abierta. */
const thumbnails = new Map();

/**
 * URL (blob:) de una miniatura del mapa alrededor del origen o, en un mundo hecho a mano, de todo su mapa real.
 * @param {MapWorld} world
 * @param {'card'|'small'} [size]
 * @returns {Promise<string>}
 */
export async function worldThumbnailUrl(world, size = 'card') {
  const real = await realViewOf(world, 'overworld', { anyStyle: true });
  const key = [world.seed, world.genVersion, size, real && `${real.index.id}|${Boolean(world.isCustomMap)}`].join('|');
  if (!thumbnails.has(key)) {
    const area = real && world.isCustomMap ? realThumbnailArea(real, size) : thumbnailArea(size);
    const job = paintArea(world, 'overworld', area, 0, real).then((blob) => URL.createObjectURL(blob));
    job.catch(() => thumbnails.delete(key)); // si falló, se puede reintentar luego
    thumbnails.set(key, job);
  }
  return thumbnails.get(key);
}

/**
 * Un pedazo del mapa, como se vería al abrirlo ahí.
 * @param {MapWorld} world
 * @param {{ dim: 'overworld'|'nether'|'end', cx: number, cz: number, bpp: number }} view  el centro en bloques y los bloques por píxel
 * @param {{ width: number, height: number }} size  en píxeles
 * @returns {Promise<{ url: string, left: number, top: number, width: number, height: number }>}
 *   url: blob:, hay que soltarla con URL.revokeObjectURL. left y top: píxeles desde el centro de la vista
 */
export async function mapPreview(world, view, size) {
  const real = await realViewOf(world, view.dim);
  const area = real ? realPreviewArea(real, view, size) : previewArea(view, size);
  const url = URL.createObjectURL(await paintArea(world, view.dim, area, FIRST, real));
  const { cx, cz, bpp } = view;
  return { url, left: (area.x0 - cx) / bpp, top: (area.z0 - cz) / bpp, width: (area.width * area.scale) / bpp, height: (area.height * area.scale) / bpp };
}

/** Dónde aparece tu personaje la primera vez, calculado con el motor. */
function estimateSpawn(world) {
  return withImageEngine((client) => client.call('spawn', { world: worldArg(world) }, { priority: FIRST }));
}

/** Cómo se ve el spawn de un mundo que todavía no se abre: lo mismo que al abrir su mapa. */
const FIRST_BPP = 2;

/**
 * Lo que se ve al abrir por primera vez el mapa de un mundo (MapScreen.jsx): el spawn o, si está hecho a mano,
 * todo su mapa real y, si no lo tiene, el origen.
 * @param {MapWorld} world
 * @param {{ width: number, height: number }} size  en píxeles
 * @returns {Promise<{ start: 'spawn'|'map'|'origin', view: { dim: 'overworld', cx: number, cz: number, bpp: number } }>}
 */
export async function firstView(world, { width, height }) {
  const dim = 'overworld';
  if (!world.isCustomMap) {
    const { x, z } = await estimateSpawn(world);
    return { start: 'spawn', view: { dim, cx: x + 0.5, cz: z + 0.5, bpp: FIRST_BPP } };
  }
  const real = await realViewOf(world, dim);
  if (!real) return { start: 'origin', view: { dim, cx: 0.5, cz: 0.5, bpp: FIRST_BPP } };
  return { start: 'map', view: { dim, ...viewToFit(realCorners(real), width, height, { padding: 24 }) } };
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
