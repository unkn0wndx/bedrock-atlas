// Pinta los cuadros del mapa real: el color de cada superficie, con la luz del noroeste según el terreno.
// Funciones puras: corren en el worker del mapa, en los hilos que leen el mundo y en las pruebas.

import { BIOME_STEP, NEAR_BLOCKS } from './format.mjs';
import { isWater, surfaceColor } from './surfaces.mjs';

const N = NEAR_BLOCKS;
const ROW = N + 1;
/** Cuánto aclara u oscurece cada bloque de diferencia con el vecino, y hasta dónde. */
const PER_BLOCK = 0.075;
const WEST = 0.6;
const DARKEST = -0.34;
const LIGHTEST = 0.22;

/**
 * Prepara los colores de un mapa y devuelve con qué pintar sus cuadros de cerca.
 * @param {{ surfaces: string[], biomes: string[] }} names
 * @returns {(tile: import('./format.mjs').NearTile) => Uint8ClampedArray}  RGBA de NEAR × NEAR; transparente donde no hay nada
 */
export function createPainter({ surfaces, biomes }) {
  const water = Uint8Array.from(surfaces, (s) => (isWater(s) ? 1 : 0));
  const colors = new Float32Array(surfaces.length * biomes.length * 3);
  surfaces.forEach((surface, s) => biomes.forEach((biome, b) => colors.set(surfaceColor(surface, biome), (s * biomes.length + b) * 3)));

  return function paint({ surface, heights, biomes: places }) {
    const out = new Uint8ClampedArray(N * N * 4);
    const biomeRow = N / BIOME_STEP;
    for (let z = 0; z < N; z++) {
      const biomeAt = Math.floor(z / BIOME_STEP) * biomeRow;
      for (let x = 0; x < N; x++) {
        const i = z * N + x;
        const s = surface[i];
        if (!s || s >= surfaces.length) continue;
        const b = places[biomeAt + Math.floor(x / BIOME_STEP)];
        const from = (s * biomes.length + (b < biomes.length ? b : 0)) * 3;
        let light = 1;
        if (!water[s]) {
          const at = (z + 1) * ROW + x + 1;
          const h = heights[at];
          const slope = h - heights[at - ROW] + (h - heights[at - 1]) * WEST;
          light += Math.max(DARKEST, Math.min(LIGHTEST, slope * PER_BLOCK));
        }
        const o = i * 4;
        out[o] = colors[from] * light;
        out[o + 1] = colors[from + 1] * light;
        out[o + 2] = colors[from + 2] * light;
        out[o + 3] = 255;
      }
    }
    return out;
  };
}

/**
 * Achica una imagen: cada píxel nuevo es el promedio de `factor` × `factor`, sin contar los transparentes.
 * @param {ArrayLike<number>} pixels  RGBA de `width` de ancho
 * @param {{ width: number, x?: number, y?: number, size: number, factor: number }} area
 *   `size` es el lado del cuadrado que se toma desde (x, y); tiene que ser múltiplo de `factor`
 * @returns {Uint8ClampedArray} RGBA de (size / factor)²
 */
export function shrink(pixels, { width, x = 0, y = 0, size, factor }) {
  const side = size / factor;
  const out = new Uint8ClampedArray(side * side * 4);
  for (let row = 0; row < side; row++) {
    for (let col = 0; col < side; col++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let j = 0; j < factor; j++) {
        let from = ((y + row * factor + j) * width + x + col * factor) * 4;
        for (let i = 0; i < factor; i++, from += 4) {
          if (!pixels[from + 3]) continue;
          r += pixels[from];
          g += pixels[from + 1];
          b += pixels[from + 2];
          n++;
        }
      }
      if (!n) continue;
      const o = (row * side + col) * 4;
      out[o] = r / n;
      out[o + 1] = g / n;
      out[o + 2] = b / n;
      out[o + 3] = 255;
    }
  }
  return out;
}
