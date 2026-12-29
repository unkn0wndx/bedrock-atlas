// El dibujo de un marcador del usuario: un marco cuadrado del color elegido con su ícono adentro y
// la punta en su bloque. Si tiene fotos, una cámara en la esquina de abajo, como las estructuras. Sin DOM ni React: lo usan el mapa (MarkerBadge.jsx) y la foto.

import { MARKER_ICONS } from './marker-icons.mjs';
import { PIN_OUTLINE, markerStyle, mixHex } from './marker-style.mjs';
import { paste, photoBadge } from './pin-sprites.mjs';
import { pieceGrid, scaleGrid } from './pixel-art.mjs';

/** Lado del marco, en cuadritos de 2 px: el ícono de 16 y dos de orilla por lado. */
export const FRAME_GRID = 20;
/** Cuadritos de orilla por lado: el contorno y el color. */
const RIM = 2;
/** De la punta: cuántos cuadritos mide cada fila, sin su contorno. */
const TIP = [8, 6, 4, 2];
/** Alto con la punta y su contorno. */
export const PIN_ROWS = FRAME_GRID + TIP.length;

const grids = new Map();

/**
 * El pin en pixeles de pantalla. Lo que no cabe en el marco (la nariz de un aldeano, el ala del
 * sombrero de la bruja) se recorta en la orilla, sin taparla.
 * @param {{ category?: string, color?: string|null, icon?: string|null, photos?: object[] }} marker
 * @param {{ tip?: boolean, small?: boolean }} [opts]
 *   tip: false da solo el marco; small: a la mitad (los que van en abanico y el de los filtros)
 * @returns {import('./pixel-art.mjs').Grid}  40×48, o 40×40 sin la punta; con small, la mitad
 */
export function markerPinGrid(marker, { tip = true, small = false } = {}) {
  const { color, face, icon } = markerStyle(marker);
  const hasPhotos = Boolean(marker?.photos?.length);
  const key = `${color}|${icon}|${tip}|${small}|${hasPhotos}`;
  const ready = grids.get(key);
  if (ready) return ready;
  const light = mixHex('#FFFFFF', color, 0.4);
  const dark = mixHex('#000000', color, 0.32);
  const last = FRAME_GRID - 1;
  const frame = Array.from({ length: tip ? PIN_ROWS : FRAME_GRID }, () => Array(FRAME_GRID).fill(null));
  for (let y = 0; y <= last; y++) {
    for (let x = 0; x <= last; x++) {
      const edgeX = x === 0 || x === last;
      const edgeY = y === 0 || y === last;
      if (edgeX && edgeY) continue;
      frame[y][x] = edgeX || edgeY ? PIN_OUTLINE : x === 1 || y === 1 ? light : x === last - 1 || y === last - 1 ? dark : face;
    }
  }
  if (tip) {
    TIP.forEach((wide, i) => {
      const from = (FRAME_GRID - wide) / 2;
      const y = last + i;
      for (let x = 0; x < wide; x++) frame[y][from + x] = x < wide / 2 ? color : dark;
      frame[y][from - 1] = PIN_OUTLINE;
      frame[y][from + wide] = PIN_OUTLINE;
    });
    frame[PIN_ROWS - 1][FRAME_GRID / 2 - 1] = PIN_OUTLINE;
    frame[PIN_ROWS - 1][FRAME_GRID / 2] = PIN_OUTLINE;
  }
  const cell = small ? 1 : 2;
  const grid = scaleGrid(frame, cell).map((row) => [...row]);
  const piece = pieceGrid((MARKER_ICONS()[icon] ?? MARKER_ICONS().flag).art, small);
  const side = FRAME_GRID * cell;
  const from = RIM * cell;
  const inside = (v) => v >= from && v < side - from;
  const left = Math.floor((side - piece[0].length) / 2);
  const top = Math.floor((side - piece.length) / 2);
  piece.forEach((row, y) =>
    row.forEach((c, x) => {
      if (c && inside(top + y) && inside(left + x)) grid[top + y][left + x] = c;
    }),
  );
  if (hasPhotos) {
    const camera = photoBadge(small);
    paste(grid, camera, 0, side - camera.length);
  }
  grids.set(key, grid);
  return grid;
}
