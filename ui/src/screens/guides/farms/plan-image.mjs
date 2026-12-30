// i18n: archivo sin textos
// Un plano en letras (core/guides/farms/plans.mjs) como una sola cuadrícula de colores. Función pura.

import { PIECES } from '../../../../../core/guides/farms/plans.mjs';
import { gridOf } from '../../../map/pixel-art.mjs';
import { PALETTE } from '../../../map/pixel-icons.mjs';
import { TILES } from './tiles.mjs';

/** Lo que mide cada bloque. */
export const TILE = 16;
const FLOOR = '_';

/** El color de la línea que separa un bloque del siguiente: el mismo, mucho más oscuro. */
const darker = (color) => `#${[1, 3, 5].map((i) => Math.round(parseInt(color.slice(i, i + 2), 16) * 0.4).toString(16).padStart(2, '0')).join('')}`;

/**
 * Lo que no tiene fondo lleva el piso si el plano se ve desde arriba y el aire si se ve de lado. Cada bloque
 * termina en una línea a la derecha y abajo, para que se distinga del siguiente aunque sean iguales.
 * @param {readonly string[]} rows
 * @returns {import('../../../map/pixel-art.mjs').Grid}  null donde no hay nada
 */
export function planGrid(rows) {
  const under = gridOf(TILES[rows.some((row) => row.includes(FLOOR)) ? 'floor' : 'air'], PALETTE);
  return rows.flatMap((row) => {
    const tiles = [...row].map((c) => TILES[PIECES()[c].id] && gridOf(TILES[PIECES()[c].id], PALETTE));
    return Array.from({ length: TILE }, (_, y) => tiles.flatMap((tile) => (tile ? tile[y].map((c, x) => (x === TILE - 1 || y === TILE - 1 ? darker(c ?? under[y][x]) : (c ?? under[y][x]))) : Array(TILE).fill(null))));
  });
}
