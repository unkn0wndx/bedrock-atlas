// La búsqueda de "Lo más cercano": pide al motor anillos cada vez más grandes alrededor de un
// punto hasta encontrar lo que se busca o llegar al límite. Cada paso (advance) es un anillo, así
// que se puede parar entre uno y otro; quien los encadena es screens/map/use-tool-search.js.
// No sabe de tus marcas: eso lo aplica nearest-tool.mjs sobre lo encontrado.
//
// - Estructuras: la operación 'structures' del worker, la misma del mapa.
// - Biomas: 'biomeCells' por celdas de 64 bloques ('fine' cerca: 16 puntos por celda; lejos,
//   uno), agrupadas en manchas, y 'biomeSpot' para el punto más cercano de cada una.
// - Estructuras con una condición (`want`, inside.mjs): además 'details', de la más cercana a la más
//   lejana y por tandas, porque ver adentro de una aldea tarda. Se para en cuanto una cumple.

import { fitsWant, insideBatch } from './inside.mjs';
import { cellKey, compareNear, distance, nearestPatches, squareRing } from '../../../core/tools/index.mjs';
import { PATCH_CELL } from './biome-scan.mjs';
import { isSlowType } from './structure-density.mjs';

/** Hasta dónde se busca, en bloques. Las estructuras son mucho más rápidas de calcular, menos los tipos lentos (SLOW_RINGS). */
export const SEARCH_LIMIT = Object.freeze({ structure: 20_000, biome: 10_000 });
/** Hasta aquí los biomas se miran de cerca; más lejos se puede pasar una mancha chica. */
export const FINE_BLOCKS = 2048;

/** Radio de cada anillo: bloques en las estructuras, celdas en los biomas. */
const STRUCTURE_RINGS = [500, 1000, 2000, 4000, 6000, 8000, 10_000, 13_000, 16_000, SEARCH_LIMIT.structure];
/** Los de un tipo lento: hasta el último son unos 20 segundos de un worker, y casi siempre basta el primero o el segundo. */
const SLOW_RINGS = [150, 300, 500, 750, 1000];
const structureRings = (type) => (isSlowType(type) ? SLOW_RINGS : STRUCTURE_RINGS);
const BIOME_RINGS = [8, 16, 32, 64, 96, 128, 160];

/** Tandas (insideBatch) por paso. La pantalla se actualiza una vez por paso, no por tanda. */
const BATCHES_PER_STEP = 4;

/**
 * @typedef {{ x: number, z: number }} Point
 * @typedef {object} SearchRequest
 * @property {'structure'|'biome'} kind
 * @property {string} id              tipo de estructura o nombre del bioma
 * @property {{ seed: string, genVersion: string }} world
 * @property {'overworld'|'nether'|'end'} dim
 * @property {Point} origin
 * @property {number} [y]             altura a la que se lee el bioma
 * @property {import('./inside.mjs').WantId} [want]  lo que la estructura tiene que tener adentro
 * @property {Point[]} [extra]        con `want`: otras posiciones predichas que se ven primero (las
 *   que corregiste pueden estar más cerca de lo que dice el mapa)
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
 * @property {(Point & { distance: number })[]} pending  con `want`: las que falta ver por dentro
 * @property {number} unknown         con `want`: de cuántas no se sabe qué hay adentro
 */

/** @param {SearchRequest} request @returns {NearestSearch} */
export function startSearch(request) {
  const limit = request.kind === 'structure' ? structureRings(request.id).at(-1) : SEARCH_LIMIT[request.kind];
  return { request, step: 0, reach: 0, limit, done: false, structures: [], patches: [], cells: [], taken: new Set(), pending: [], unknown: 0 };
}

/** Llave de una búsqueda: si cambia, se empieza de nuevo. */
export function requestKey(r) {
  return r ? [r.kind, r.id, r.world.genVersion, r.world.seed, r.dim, r.origin.x, r.origin.z, r.y ?? '', r.want ?? '', (r.extra ?? []).map((p) => `${p.x},${p.z}`).join(';')].join('|') : null;
}

/**
 * Ve el siguiente anillo.
 * @param {NearestSearch} search
 * @param {(op: string, args: object) => Promise<any>} call  el worker del motor; null si se canceló
 * @returns {Promise<NearestSearch|null>}  null si se canceló a la mitad
 */
export function advance(search, call) {
  if (search.done) return Promise.resolve(search);
  if (search.request.kind === 'biome') return advanceBiome(search, call);
  return search.request.want ? advanceInside(search, call) : advanceStructure(search, call);
}

/** Las posiciones predichas de un anillo; null si se canceló. */
async function structureRing({ id, world, dim, origin }, step, call) {
  const rings = structureRings(id);
  const inner = step ? rings[step - 1] : -1;
  const found = [];
  for (const rect of squareRing(origin, inner, rings[step])) {
    const res = await call('structures', { world, dim, types: [id], rect });
    if (!res) return null;
    found.push(...(res[id] ?? []));
  }
  return found;
}

async function advanceStructure(search, call) {
  const found = await structureRing(search.request, search.step, call);
  if (!found) return null;
  const rings = structureRings(search.request.id);
  const step = search.step + 1;
  return { ...search, step, reach: rings[search.step], structures: [...search.structures, ...found], done: step >= rings.length };
}

/**
 * Ve por dentro las que siguen, de la más cercana a la más lejana, hasta que una cumple o se acaban
 * las tandas de este paso. Lo que queda más lejos que el anillo espera al siguiente: ahí puede haber
 * otra más cerca.
 */
async function advanceInside(search, call) {
  const { id, world, dim, origin, want, extra = [] } = search.request;
  let { step, pending } = search;
  const rings = structureRings(id);
  const ready = (p) => p.distance <= rings[step - 1];
  if (!pending.length || !ready(pending[0])) {
    const found = await structureRing(search.request, step, call);
    if (!found) return null;
    const known = new Set(extra.map((p) => `${p.x},${p.z}`));
    const fresh = found.filter((p) => !known.has(`${p.x},${p.z}`)).map((p) => ({ x: p.x, z: p.z, distance: distance(origin, p) }));
    // Las de `extra` van primero, como si estuvieran en el origen.
    pending = [...(step ? pending : extra.map((p) => ({ x: p.x, z: p.z, distance: 0 }))), ...fresh].sort((a, b) => a.distance - b.distance);
    step += 1;
  }
  const size = insideBatch(id);
  const structures = [...search.structures];
  let { unknown } = search;
  for (let i = 0; i < BATCHES_PER_STEP && structures.length === search.structures.length; i++) {
    const batch = pending.slice(0, size).filter(ready);
    if (!batch.length) break;
    const details = await call('details', { world, dim, type: id, positions: batch.map(({ x, z }) => ({ x, z })) });
    if (!details) return null;
    details.forEach((d, j) => {
      const fits = fitsWant(want, d);
      if (fits === null) unknown += 1;
      else if (fits) structures.push({ x: batch[j].x, z: batch[j].z });
    });
    pending = pending.slice(batch.length);
  }
  const ringDone = !pending.length || !ready(pending[0]);
  const seen = ringDone ? rings[step - 1] : Math.floor(pending[0].distance) - 1;
  return { ...search, step, pending, structures, unknown, reach: Math.max(search.reach, seen), done: ringDone && step >= rings.length };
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
