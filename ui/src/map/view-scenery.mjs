// i18n: archivo sin textos
// El pedacito de mapa detrás de los íconos en la ficha de una vista guardada (FilterViews.jsx). Es un
// paisaje inventado, siempre el mismo para la misma vista: no es ningún lugar del mundo. Con la
// cuadrícula o los chunks de slimes prendidos en la vista, también se ven aquí.
// Funciones puras (view-scenery.test.mjs).

import { shadeHex } from './pixel-art.mjs';

/** De lo más bajo a lo más alto: hasta qué altura (0 a 1) llega cada color. Tonos apagados: arriba van los íconos. */
const LAND = Object.freeze({
  overworld: [[0.36, '#2C4A86'], [0.46, '#3A61A8'], [0.51, '#CDBB82'], [0.7, '#5E9440'], [1, '#3C6E31']],
  nether: [[0.34, '#C4581C'], [0.4, '#7A2A1C'], [0.68, '#5A2023'], [1, '#3F151B']],
  end: [[0.44, '#120E1E'], [0.5, '#8F8A62'], [0.74, '#CFC98F'], [1, '#B7B078']],
});
const SLIME = '#57D38C';
/** Cada cuántas casillas va una línea de la cuadrícula. */
const LINE_EVERY = 7;

/** Un número de 0 a 1 que siempre sale igual para el mismo punto. */
function hash(x, y, seed) {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ seed;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

const smooth = (t) => t * t * (3 - 2 * t);

/** Lomas suaves de `size` casillas de ancho. */
function hills(x, y, size, seed) {
  const x0 = Math.floor(x / size);
  const y0 = Math.floor(y / size);
  const a = smooth(x / size - x0);
  const b = smooth(y / size - y0);
  const top = hash(x0, y0, seed) * (1 - a) + hash(x0 + 1, y0, seed) * a;
  const bottom = hash(x0, y0 + 1, seed) * (1 - a) + hash(x0 + 1, y0 + 1, seed) * a;
  return top * (1 - b) + bottom * b;
}

const seedOf = (text) => [...text].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 0x01000193), 0x811c9dc5) >>> 0;

const drawn = new Map();

/**
 * @param {{ id: string, dim: keyof typeof LAND, grid?: boolean, slimes?: boolean }} look
 * @param {number} w  casillas de ancho
 * @param {number} h
 * @returns {import('./pixel-art.mjs').Grid}  el mismo objeto si se pide otra vez igual: su imagen ya está hecha
 */
export function sceneryGrid({ id, dim, grid = false, slimes = false }, w, h) {
  const key = [id, dim, grid, slimes, w, h].join('|');
  let out = drawn.get(key);
  if (out) return out;
  const seed = seedOf(`${id}|${dim}`);
  const colors = LAND[dim];
  out = Array.from({ length: h }, (_, y) =>
    Array.from({ length: w }, (_unused, x) => {
      const height = hills(x, y, 9, seed) * 0.7 + hills(x, y, 4, seed + 1) * 0.3;
      let color = colors.find(([top]) => height <= top)[1];
      // Los slimes salen por cuadros completos y solo en la superficie, como en el juego.
      if (slimes && dim === 'overworld' && hash(x >> 2, y >> 2, seed + 2) < 0.14) color = SLIME;
      if (grid && (x % LINE_EVERY === 3 || y % LINE_EVERY === 3)) return shadeHex(color, 1.25);
      return shadeHex(color, hash(x, y, seed + 3) < 0.5 ? 1 : 0.93);
    }),
  );
  drawn.set(key, out);
  return out;
}
