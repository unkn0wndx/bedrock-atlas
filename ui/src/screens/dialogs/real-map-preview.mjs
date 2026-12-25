// La imagen completa de un mapa real (ADR 0031): junta sus cuadros de lejos y la recorta a lo que hay guardado.
// Sin DOM. La usan la vista previa del diálogo y las tarjetas de Mis mundos (RealMapImage.jsx).

import { FAR_PIXELS, FAR_SCALE, inflateTile } from '../../../../core/real-map/format.mjs';
import { shrink } from '../../../../core/real-map/paint.mjs';

/** Lado más largo de la imagen, en píxeles: un mundo enorme se achica para que quepa en la memoria. */
const MAX_SIDE = 2048;

/**
 * Qué parte se dibuja. Todo en píxeles de la imagen: cada uno junta `factor` × `factor` de los cuadros de lejos.
 * @typedef {{ left: number, top: number, width: number, height: number, factor: number }} PreviewArea
 */

/**
 * @param {{ x0: number, z0: number, x1: number, z1: number }} bounds  en bloques; x1 y z1 ya no son parte
 * @param {number} [maxSide]
 * @returns {PreviewArea}
 */
export function previewArea({ x0, z0, x1, z1 }, maxSide = MAX_SIDE) {
  for (let factor = 1; ; factor *= 2) {
    const blocks = FAR_SCALE * factor;
    const left = Math.floor(x0 / blocks);
    const top = Math.floor(z0 / blocks);
    const width = Math.ceil(x1 / blocks) - left;
    const height = Math.ceil(z1 / blocks) - top;
    if (Math.max(width, height) <= maxSide || factor === FAR_PIXELS) return { left, top, width, height, factor };
  }
}

/**
 * Pone un cuadro de lejos en su lugar; lo que cae fuera del área no se dibuja.
 * @param {Uint8ClampedArray} out  RGBA del área
 * @param {PreviewArea} area
 * @param {{ tx: number, tz: number, pixels: Uint8Array }} tile
 */
export function placeTile(out, { left, top, width, height, factor }, { tx, tz, pixels }) {
  const side = FAR_PIXELS / factor;
  const small = factor === 1 ? pixels : shrink(pixels, { width: FAR_PIXELS, size: FAR_PIXELS, factor });
  const x = tx * side - left;
  const y = tz * side - top;
  const from = Math.max(0, -x);
  const to = Math.min(side, width - x);
  if (from >= to) return;
  for (let row = Math.max(0, -y); row < Math.min(side, height - y); row++) {
    out.set(small.subarray((row * side + from) * 4, (row * side + to) * 4), ((y + row) * width + x + from) * 4);
  }
}

/**
 * @typedef {{ width: number, height: number, pixels: Uint8ClampedArray<ArrayBuffer> }} PreviewImage
 *
 * @param {{
 *   index: (mapId: string) => Promise<import('../../../../core/api/contract.mjs').RealMapIndex|null>,
 *   tile: (mapId: string, tile: { dim: string, level: string, tx: number, tz: number }) => Promise<Uint8Array|null>,
 * }} realMaps  `atlas.realMaps`
 * @param {string} mapId
 * @param {number} [maxSide]
 * @returns {Promise<PreviewImage|null>}  null si los datos no están completos en este dispositivo
 */
export async function loadPreview(realMaps, mapId, maxSide) {
  const index = await realMaps.index(mapId);
  if (!index) return null;
  const dim = index.dims.overworld ? 'overworld' : 'end';
  const area = previewArea(index.dims[dim], maxSide);
  const pixels = new Uint8ClampedArray(area.width * area.height * 4);
  for (const [tx, tz] of index.dims[dim].far) {
    const packed = await realMaps.tile(mapId, { dim, level: 'far', tx, tz });
    if (packed) placeTile(pixels, area, { tx, tz, pixels: await inflateTile(packed, 'far') });
  }
  return { width: area.width, height: area.height, pixels };
}
