// Qué bioma hay en cada celda de un cuadro, para decir cuál está bajo el cursor y para resaltar uno.
// Del worker salen con su nombre, nunca con su id (AGENTS.md, regla 3). Funciones puras
// (biome-cells.test.mjs); quien las dibuja es MapView.jsx.
// i18n: archivo sin textos

import { shownBiome } from './biomes.mjs';

/**
 * @typedef {{ names: (string|null)[], cells: Uint8Array }} BiomeCells
 *   cells: por filas de z, el lugar de cada celda en `names`
 */

/** Lo que oscurece a los demás biomas cuando se resalta uno: el fondo del mapa, casi opaco. */
export const DIM_COLOR = Object.freeze([0x0b, 0x0f, 0x0d, 205]);

/**
 * @param {ArrayLike<number>} ids                    los del motor
 * @param {(id: number) => string|null} nameOf
 * @returns {BiomeCells}
 */
export function packBiomes(ids, nameOf) {
  const names = [];
  const places = new Map();
  const cells = new Uint8Array(ids.length);
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i];
    if (!places.has(id)) {
      places.set(id, names.length);
      names.push(nameOf(id) ?? null);
    }
    cells[i] = places.get(id);
  }
  return { names, cells };
}

/**
 * El bioma de una celda, con el nombre que tiene en la tabla (biomes.mjs), o null si no se sabe.
 * @param {BiomeCells} biomes
 * @param {number} side  celdas por lado
 */
export function biomeInCell({ names, cells }, side, col, row) {
  return shownBiome(names[cells[row * side + col]]);
}

/**
 * RGBA que tapa todo menos un bioma.
 * @param {BiomeCells} biomes
 * @param {string} biome  como en la tabla
 */
export function dimPixels({ names, cells }, biome) {
  const hide = names.map((name) => shownBiome(name) !== biome);
  const out = new Uint8ClampedArray(cells.length * 4);
  for (let i = 0; i < cells.length; i++) if (hide[cells[i]]) out.set(DIM_COLOR, i * 4);
  return out;
}
