// i18n: archivo sin textos
// Lo que comparten la brújula y el paisaje de la ventana compañera: un lienzo chico de pixeles, colores y
// tramado. Todo se calcula aquí, sin DOM; los pinta PixelCanvas.jsx.

/** @typedef {[number, number, number]} Rgb */
/** @typedef {{ width: number, height: number, data: Uint8ClampedArray }} Pixels  cuatro números por pixel, como ImageData */

/** @returns {Rgb} */
export function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}

/** @returns {Pixels} */
export const createPixels = (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) });

/** Pinta un pixel; con `alpha`, lo mezcla con lo que había. Lo que cae afuera no cuenta. */
export function dot({ width, height, data }, x, y, color, alpha = 1) {
  if (x < 0 || y < 0 || x >= width || y >= height) return;
  const i = (y * width + x) * 4;
  const under = data[i + 3] ? alpha : 1;
  for (let k = 0; k < 3; k++) data[i + k] = color[k] * under + data[i + k] * (1 - under);
  data[i + 3] = data[i + 3] ? 255 : 255 * alpha;
}

export function box(pixels, x, y, w, h, color, alpha) {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) dot(pixels, i, j, color, alpha);
}

/** @param {Rgb} color @param {number} amount  más de 1 aclara; menos de 1 oscurece @returns {Rgb} */
export const shade = (color, amount) => /** @type {Rgb} */ (color.map((v) => Math.max(0, Math.min(255, v * amount))));

/** @returns {Rgb} */
export const blend = (a, b, amount) => /** @type {Rgb} */ (a.map((v, i) => v + (b[i] - v) * amount));

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** Umbral de 0 a 1 para cada pixel: así dos colores hacen un degradado sin salirse del pixel art. */
export const dither = (x, y) => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;

/**
 * El color de un degradado de pocos colores, tramado.
 * @param {Rgb[]} colors
 * @param {number} at  de 0 a 1
 */
export function dithered(colors, at, x, y) {
  const t = Math.max(0, Math.min(0.9999, at)) * (colors.length - 1);
  const i = Math.floor(t);
  return t - i > dither(x, y) ? colors[i + 1] : colors[i];
}

/** Un número de 0 a 1 que siempre es el mismo para el mismo lugar. */
export function noise(x, y = 0, seed = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Lomas: el mismo ruido, suave, de 0 a 1. */
export function hills(x, wide, seed) {
  const i = Math.floor(x / wide);
  const f = x / wide - i;
  const s = f * f * (3 - 2 * f);
  return noise(i, 0, seed) * (1 - s) + noise(i + 1, 0, seed) * s;
}
