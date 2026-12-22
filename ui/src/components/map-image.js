// Imágenes chicas del mapa de biomas, hechas con el motor: miniaturas de las tarjetas
// y la "foto del mapa" que se guarda antes de cambiar la generación de un mundo.
// El mapa interactivo vive en ui/src/map; esto solo pinta un rectángulo de biomas.

import { DIM } from '../../../engine/index.mjs';
import { loadSharedEngine } from '../api/generations.js';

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
    const colors = engine.biomeColors;
    const rgba = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < ids.length; i++) {
      const c = (ids[i] & 255) * 3;
      rgba[i * 4] = colors[c];
      rgba[i * 4 + 1] = colors[c + 1];
      rgba[i * 4 + 2] = colors[c + 2];
      rgba[i * 4 + 3] = 255;
    }
    return rgba;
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
  return new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error('No se pudo crear la imagen'))), 'image/png'));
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
