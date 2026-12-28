// i18n: archivo sin textos
// El dibujo de una idea de "Buscar una semilla": un pedacito de mapa inventado, con los colores del mapa de
// verdad, que se entiende sin leer: la aldea junto al mar tiene mar y la de la isla, agua alrededor. No es
// una semilla. Funciones puras (idea-art.test.mjs); lo dibuja SeedFinder.jsx.

import { inSea } from '../../map/seed-search.mjs';
import { SEA } from '../../map/base-tool.mjs';

export const IDEA_GRID = Object.freeze({ width: 64, height: 36 });

/** Por si a una generación le falta alguno. */
const FALLBACK = Object.freeze({ plains: '#8DB360', forest: '#4E7A3A', beach: '#E5D9A0', ocean: '#2B3F8C', deep_ocean: '#1F2E6B' });

/** Dónde va cada cosa, en porcentaje del dibujo. El spawn, siempre al centro. */
const ON_LAND = [[31, 40], [62, 66], [40, 74], [66, 30]];
const ON_ISLAND = [[36, 44], [62, 62]];
const AT_SEA = [[89, 28], [11, 74], [89, 78]];

/** Un número de 0 a 1 que siempre sale igual para el mismo lugar. */
function hash(x, y, salt) {
  let h = Math.imul(x, 0x1f1f1f1f) ^ Math.imul(y, 0x27d4eb2d) ^ Math.imul(salt, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

const smooth = (t) => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;

/** Manchas suaves, de 0 a 1, de unas `size` casillas. */
function noise(x, y, size, salt) {
  const [i, j] = [Math.floor(x / size), Math.floor(y / size)];
  const [u, v] = [smooth(x / size - i), smooth(y / size - j)];
  return mix(mix(hash(i, j, salt), hash(i + 1, j, salt), u), mix(hash(i, j + 1, salt), hash(i + 1, j + 1, salt), u), v);
}

/** Con dos tamaños de mancha, la orilla sale irregular, como en el mapa. */
const rough = (x, y, salt) => noise(x, y, 9, salt) * 0.65 + noise(x, y, 4, salt + 7) * 0.35;

const saltOf = (text) => [...text].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7) % 9973;

/** Los biomas que se piden, sin el mar: cada uno cubre una parte de la tierra. */
const patchesOf = (wishes) => wishes.filter((w) => w.kind === 'biome' && !inSea(w)).map((w) => w.id);
const seaOf = (wishes) => wishes.find((w) => w.kind === 'biome' && inSea(w))?.id ?? null;

/**
 * Los colores del dibujo, una casilla por pixel.
 * @param {import('../../map/seed-search.mjs').SeedIdea} idea
 * @param {Record<string, string>|null} colors  el de cada bioma en el mapa
 * @returns {string[][]}
 */
export function ideaGrid(idea, colors) {
  const color = (id) => colors?.[id] ?? FALLBACK[id] ?? FALLBACK.plains;
  const { width, height } = IDEA_GRID;
  const salt = saltOf(idea.id);
  const patches = patchesOf(idea.wishes);
  const sea = seaOf(idea.wishes);
  const water = sea && sea !== SEA ? color(sea) : color('ocean');

  /** Qué tan adentro de la tierra queda una casilla: menos de 0 es mar. */
  function shore(x, y) {
    const wobble = rough(x, y, salt) - 0.5;
    if (idea.island) return 0.78 - Math.hypot((x - width / 2) / (width * 0.42), (y - height / 2) / (height * 0.48)) + wobble * 0.55;
    if (sea) return 0.72 - x / width + wobble * 0.32;
    return 1;
  }
  function at(x, y) {
    const inland = shore(x, y);
    if (inland < -0.24) return color('deep_ocean');
    if (inland < 0) return water;
    if (inland < 0.045) return color('beach');
    // Cada bioma toma un pedazo de izquierda a derecha, alrededor de donde va su estructura.
    for (const [i, id] of patches.entries()) {
      const cx = width * (0.34 + i * 0.3);
      if (Math.hypot((x - cx) / (width * 0.36), (y - height * 0.48) / (height * 0.62)) + (rough(x, y, salt + 3) - 0.5) * 0.9 < 0.86) return color(id);
    }
    return rough(x, y, salt + 11) > 0.6 ? color('forest') : color('plains');
  }
  return Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) => at(x, y)));
}

/**
 * Dónde va el ícono de cada estructura de la idea.
 * @param {import('../../map/seed-search.mjs').SeedIdea} idea
 * @returns {{ type: string, left: number, top: number }[]}  en porcentaje del dibujo
 */
export function ideaPins({ wishes, island }) {
  const land = [...(island ? ON_ISLAND : ON_LAND)];
  const sea = [...AT_SEA];
  return wishes
    .filter((w) => w.kind === 'structure')
    .map((w) => {
      const [left, top] = (inSea(w) ? sea : land).shift();
      return { type: w.id, left, top };
    });
}
