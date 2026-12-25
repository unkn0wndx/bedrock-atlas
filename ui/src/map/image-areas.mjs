// Qué pedazo del mapa sale en cada imagen fija: las miniaturas de los mundos, el pedazo de Inicio y
// la foto que se guarda antes de cambiar la generación. Las pinta el worker (`image` en tiles.mjs, y
// `realImage` en real-tiles.mjs las del mapa real).
// Un área es { x0, z0, width, height, scale }: x0 y z0 en bloques, el tamaño en píxeles y scale en
// bloques por píxel.

import { FAR_SCALE } from '../../../core/real-map/index.mjs';
import { levelOf, pickRealScale, realTilesIn } from './real-tiles.mjs';
import { SCALES } from './view.mjs';

/** @typedef {{ x0: number, z0: number, width: number, height: number, scale: number }} ImageArea */

const aroundOrigin = (width, height, scale) => ({ x0: (-width / 2) * scale, z0: (-height / 2) * scale, width, height, scale });

/** Las dos miniaturas muestran lo mismo; la chica es para cuadritos de unos 40 px y cuesta 16 veces menos. */
const THUMBNAILS = { card: aroundOrigin(320, 180, 16), small: aroundOrigin(80, 45, 64) };

/** @param {'card'|'small'} size @returns {ImageArea} */
export const thumbnailArea = (size = 'card') => THUMBNAILS[size];

/** La foto del mapa: 4096 × 2304 bloques alrededor del origen. @returns {ImageArea} */
export const photoArea = () => aroundOrigin(512, 288, 8);

/** Lado mínimo de una celda en el pedazo de mapa de Inicio, en píxeles: se ve bien y es rápido. */
const PREVIEW_CELL_PX = 2;

/** Una vista en celdas completas de una escala. @returns {ImageArea} */
const viewArea = ({ cx, cz, bpp }, { width, height }, scale) => ({
  x0: Math.floor((cx - (width / 2) * bpp) / scale) * scale,
  z0: Math.floor((cz - (height / 2) * bpp) / scale) * scale,
  width: Math.ceil((width * bpp) / scale) + 1,
  height: Math.ceil((height * bpp) / scale) + 1,
  scale,
});

/**
 * El área que cubre una vista, en celdas completas.
 * @param {{ cx: number, cz: number, bpp: number }} view
 * @param {{ width: number, height: number }} size  en píxeles
 * @returns {ImageArea}
 */
export function previewArea(view, size) {
  return viewArea(view, size, SCALES.find((s) => s / view.bpp >= PREVIEW_CELL_PX) ?? SCALES.at(-1));
}

/** Cuadros de cerca que se abren para una imagen, como mucho: los pinta un solo worker, a unos 10 ms cada uno. */
const MAX_NEAR = 96;

/**
 * Lo mismo con el mapa real, a la escala con la que se ve en el mapa. Si son demasiados cuadros, de lejos.
 * @param {import('./real-tiles.mjs').RealView} real
 * @param {{ cx: number, cz: number, bpp: number }} view
 * @param {{ width: number, height: number }} size
 * @returns {ImageArea}
 */
export function realPreviewArea(real, view, size) {
  const area = viewArea(view, size, pickRealScale(view.bpp));
  if (levelOf(area.scale) === 'far') return area;
  const rect = { x0: area.x0, z0: area.z0, x1: area.x0 + area.width * area.scale, z1: area.z0 + area.height * area.scale };
  return realTilesIn(real, 'near', rect).length > MAX_NEAR ? viewArea(view, size, FAR_SCALE) : area;
}

/** Celdas de una imagen que se calculan con la semilla sin que se note la espera. */
const MANY_CELLS = 120_000;

/**
 * El área con la que se calcula lo que va debajo del mapa real en una imagen: la misma o, si son muchas
 * celdas, una que la cubre con celdas más grandes.
 * @param {ImageArea} area
 * @returns {ImageArea}
 */
export function seedAreaUnder(area) {
  const scale = area.width * area.height > MANY_CELLS || !SCALES.includes(area.scale) ? SCALES.find((s) => s >= area.scale * 2) : area.scale;
  if (!scale || scale === area.scale) return area;
  const x0 = Math.floor(area.x0 / scale) * scale;
  const z0 = Math.floor(area.z0 / scale) * scale;
  const cells = (from, end) => Math.ceil((end - from) / scale);
  return { x0, z0, width: cells(x0, area.x0 + area.width * area.scale), height: cells(z0, area.z0 + area.height * area.scale), scale };
}

/** Escalas de la miniatura de un mundo hecho a mano, en la de las tarjetas. */
const CLOSEST = 4;
const FARTHEST = 1024;

/**
 * La miniatura de un mundo hecho a mano: el centro de lo guardado y no el origen, que puede estar vacío. Se
 * aleja mientras el mapa siga llenando la imagen.
 * @param {import('./real-tiles.mjs').RealView} real
 * @param {'card'|'small'} [size]
 * @returns {ImageArea}
 */
export function realThumbnailArea({ index, dim }, size = 'card') {
  const { x0, z0, x1, z1 } = index.dims[dim];
  const { card } = THUMBNAILS;
  let scale = CLOSEST;
  while (scale < FARTHEST && x1 - x0 >= card.width * scale * 2 && z1 - z0 >= card.height * scale * 2) scale *= 2;
  const { width, height } = THUMBNAILS[size];
  scale *= card.width / width; // la chica muestra lo mismo con menos celdas
  const start = (middle, cells) => (Math.floor(middle / scale) - cells / 2) * scale;
  return { x0: start((x0 + x1) / 2, width), z0: start((z0 + z1) / 2, height), width, height, scale };
}
