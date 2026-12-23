// La búsqueda de "Lo más cercano": pide al motor anillos cada vez más grandes alrededor de un
// punto hasta encontrar lo que se busca o llegar al límite. Cada paso (advance) es un anillo, así
// que se puede parar entre uno y otro; quien los encadena es screens/map/use-tool-search.js.
// No sabe de tus marcas: eso lo aplica nearest-tool.mjs sobre lo encontrado.
//
// - Estructuras: la operación 'structures' del worker, la misma del mapa.
// - Biomas: 'biomeCells' por celdas de 64 bloques ('fine' cerca: 16 puntos por celda; lejos,
//   uno), agrupadas en manchas, y 'biomeSpot' para el punto más cercano de cada una.

import { cellKey, compareNear, distance, nearestPatches, squareRing } from '../../../core/tools/index.mjs';
import { PATCH_CELL } from './biome-scan.mjs';

/** Hasta dónde se busca, en bloques. Las estructuras son mucho más rápidas de calcular. */
export const SEARCH_LIMIT = Object.freeze({ structure: 20_000, biome: 10_000 });
/** Hasta aquí los biomas se miran de cerca; más lejos se puede pasar una mancha chica. */
export const FINE_BLOCKS = 2048;

/** Radio de cada anillo: bloques en las estructuras, celdas en los biomas. */
const STRUCTURE_RINGS = [500, 1000, 2000, 4000, 6000, 8000, 10_000, 13_000, 16_000, SEARCH_LIMIT.structure];
const BIOME_RINGS = [8, 16, 32, 64, 96, 128, 160];

/**
 * @typedef {{ x: number, z: number }} Point
 * @typedef {object} SearchRequest
 * @property {'structure'|'biome'} kind
 * @property {string} id              tipo de estructura o nombre del bioma
 * @property {{ seed: string, genVersion: string }} world
 * @property {'overworld'|'nether'|'end'} dim
 * @property {Point} origin
 * @property {number} [y]             altura a la que se lee el bioma
 *
 * @typedef {object} NearestSearch
 * @property {SearchRequest} request
 * @property {number} step            anillos ya vistos
 * @property {number} reach           hasta qué distancia ya se vio todo
 * @property {number} limit
 * @property {boolean} done           ya no queda nada por ver
 * @property {{ x: number, z: number }[]} structures  posiciones predichas en lo que ya se vio
 * @property {{ x: number, z: number, distance: number, onMap: boolean }[]} patches  manchas del
 *   bioma, de la más cercana a la más lejana. Solo se agregan al final.
 * @property {import('../../../core/tools/nearest.mjs').Cell[]} cells
 * @property {Set<number>} taken
 */

/** @param {SearchRequest} request @returns {NearestSearch} */
export function startSearch(request) {
  return { request, step: 0, reach: 0, limit: SEARCH_LIMIT[request.kind], done: false, structures: [], patches: [], cells: [], taken: new Set() };
}

/** Llave de una búsqueda: si cambia, se empieza de nuevo. */
export function requestKey(r) {
  return r ? [r.kind, r.id, r.world.genVersion, r.world.seed, r.dim, r.origin.x, r.origin.z, r.y ?? ''].join('|') : null;
}

/**
 * Ve el siguiente anillo.
 * @param {NearestSearch} search
 * @param {(op: string, args: object) => Promise<any>} call  el worker del motor; null si se canceló
 * @returns {Promise<NearestSearch|null>}  null si se canceló a la mitad
 */
export function advance(search, call) {
  if (search.done) return Promise.resolve(search);
  return search.request.kind === 'biome' ? advanceBiome(search, call) : advanceStructure(search, call);
}

async function advanceStructure(search, call) {
  const { id, world, dim, origin } = search.request;
  const inner = search.step ? STRUCTURE_RINGS[search.step - 1] : -1;
  const outer = STRUCTURE_RINGS[search.step];
  const structures = [...search.structures];
  for (const rect of squareRing(origin, inner, outer)) {
    const res = await call('structures', { world, dim, types: [id], rect });
    if (!res) return null;
    structures.push(...(res[id] ?? []));
  }
  const step = search.step + 1;
  return { ...search, step, reach: outer, structures, done: step >= STRUCTURE_RINGS.length };
}

async function advanceBiome(search, call) {
  const { id, world, dim, origin, y } = search.request;
  const inner = search.step ? BIOME_RINGS[search.step - 1] : -1;
  const outer = BIOME_RINGS[search.step];
  const center = { x: Math.floor(origin.x / PATCH_CELL), z: Math.floor(origin.z / PATCH_CELL) };
  const cells = [...search.cells];
  for (const rect of squareRing(center, inner, outer)) {
    const flat = await call('biomeCells', { world, dim, biome: id, y, rect, fine: outer * PATCH_CELL <= FINE_BLOCKS, origin });
    if (!flat) return null;
    for (let i = 0; i < flat.length; i += 4) {
      const p = { x: flat[i + 2], z: flat[i + 3] };
      cells.push({ cx: flat[i], cz: flat[i + 1], ...p, distance: distance(origin, p) });
    }
  }
  // El origen está dentro de su celda: hasta la orilla del cuadrado hay `outer` celdas o más.
  const reach = Math.min(outer * PATCH_CELL, search.limit);
  const taken = new Set(search.taken);
  const fresh = [];
  for (const cell of nearestPatches(cells, { reach, taken })) {
    const spot = await call('biomeSpot', { world, dim, biome: id, y, near: { x: cell.x, z: cell.z }, origin });
    if (!spot) return null;
    taken.add(cellKey(cell.cx, cell.cz));
    fresh.push({ x: spot.x, z: spot.z, onMap: spot.onMap, distance: distance(origin, spot) });
  }
  const step = search.step + 1;
  return { ...search, step, reach, cells, taken, patches: [...search.patches, ...fresh.sort(compareNear)], done: step >= BIOME_RINGS.length };
}
