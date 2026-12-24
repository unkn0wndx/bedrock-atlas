// Qué pedazo del mapa sale en cada imagen fija: las miniaturas de los mundos, el pedazo de Inicio y
// la foto que se guarda antes de cambiar la generación. Las pinta el worker (`image` en tiles.mjs).
// Un área es { x0, z0, width, height, scale }: x0 y z0 en bloques, el tamaño en píxeles y scale en
// bloques por píxel.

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

/**
 * El área que cubre una vista, en celdas completas.
 * @param {{ cx: number, cz: number, bpp: number }} view
 * @param {{ width: number, height: number }} size  en píxeles
 * @returns {ImageArea}
 */
export function previewArea({ cx, cz, bpp }, { width, height }) {
  const scale = SCALES.find((s) => s / bpp >= PREVIEW_CELL_PX) ?? SCALES.at(-1);
  return {
    x0: Math.floor((cx - (width / 2) * bpp) / scale) * scale,
    z0: Math.floor((cz - (height / 2) * bpp) / scale) * scale,
    width: Math.ceil((width * bpp) / scale) + 1,
    height: Math.ceil((height * bpp) / scale) + 1,
    scale,
  };
}
