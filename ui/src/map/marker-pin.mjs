// El dibujo de un marcador del usuario: un marco cuadrado del color elegido con su ícono adentro y
// la punta en su bloque. Sin DOM ni React: lo usan el mapa (MarkerBadge.jsx) y la foto.

import { MARKER_ICONS } from './marker-icons.mjs';
import { PIN_OUTLINE, markerStyle, mixHex } from './marker-style.mjs';
import { gridOf } from './pixel-art.mjs';

/** Lado del marco, en cuadritos: el ícono de 16 y dos de orilla por lado. */
export const FRAME_GRID = 20;
/** De la punta: cuántos cuadritos mide cada fila, sin su contorno. */
const TIP = [8, 6, 4, 2];
/** Alto con la punta y su contorno. */
export const PIN_ROWS = FRAME_GRID + TIP.length;

const grids = new Map();

/**
 * @param {{ category?: string, color?: string|null, icon?: string|null }} marker
 * @param {{ tip?: boolean }} [opts]  tip: false da solo el marco (los que van en abanico)
 * @returns {import('./pixel-art.mjs').Grid}  20×24 cuadritos, o 20×20 sin la punta
 */
export function markerPinGrid(marker, { tip = true } = {}) {
  const { color, face, icon } = markerStyle(marker);
  const key = `${color}|${icon}|${tip}`;
  let grid = grids.get(key);
  if (grid) return grid;
  const light = mixHex('#FFFFFF', color, 0.4);
  const dark = mixHex('#000000', color, 0.32);
  const last = FRAME_GRID - 1;
  grid = Array.from({ length: tip ? PIN_ROWS : FRAME_GRID }, () => Array(FRAME_GRID).fill(null));
  for (let y = 0; y <= last; y++) {
    for (let x = 0; x <= last; x++) {
      const edgeX = x === 0 || x === last;
      const edgeY = y === 0 || y === last;
      if (edgeX && edgeY) continue;
      grid[y][x] = edgeX || edgeY ? PIN_OUTLINE : x === 1 || y === 1 ? light : x === last - 1 || y === last - 1 ? dark : face;
    }
  }
  if (tip) {
    TIP.forEach((wide, i) => {
      const from = (FRAME_GRID - wide) / 2;
      const y = last + i;
      for (let x = 0; x < wide; x++) grid[y][from + x] = x < wide / 2 ? color : dark;
      grid[y][from - 1] = PIN_OUTLINE;
      grid[y][from + wide] = PIN_OUTLINE;
    });
    grid[PIN_ROWS - 1][FRAME_GRID / 2 - 1] = PIN_OUTLINE;
    grid[PIN_ROWS - 1][FRAME_GRID / 2] = PIN_OUTLINE;
  }
  const art = (MARKER_ICONS()[icon] ?? MARKER_ICONS().flag).art;
  const cells = art.cell / 2;
  gridOf(art).forEach((row, y) =>
    row.forEach((c, x) => {
      if (!c) return;
      for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) grid[y * cells + j + 2][x * cells + i + 2] = c;
    }),
  );
  grids.set(key, grid);
  return grid;
}
