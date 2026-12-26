// La búsqueda de "Dónde hacer mi base": como la de "Lo más cercano", ve anillos cada vez más
// grandes y para en cuanto hay suficientes lugares. Cada paso (advance) pide al worker las
// estructuras y los biomas del anillo ('structures' y 'baseCells') y, con todo lo visto, los
// lugares ('baseSpots'). Quien encadena los pasos es screens/map/use-tool-search.js.
//
// De tus marcas solo sabe lo que ya trae la petición (`fixes`, de base-tool.mjs): qué
// predicciones no cuentan y qué estructuras están en otro lado.
//
// Si se pide con una condición ("Aldea de zombis", inside.mjs), cada estructura del anillo se ve por
// dentro ('details') y solo cuentan las que cumplen.

import { BASE_CELL, LAND_BIT, squareRing } from '../../../core/tools/index.mjs';
import { fitsWant, insideBatch } from './inside.mjs';
import { markKey } from './marks.mjs';

/** Hasta dónde se dan lugares, en bloques: lo mismo que los biomas de "Lo más cercano". */
export const BASE_LIMIT = 10_000;
const RINGS = [1000, 2000, 3500, 5000, 7500, BASE_LIMIT];
/** Cuadros por pedido al worker: unos 50 ms en una PC, para no estorbarle al mapa. */
const PIECE = 16_000;
/** Pedidos de biomas a la vez. */
const AT_ONCE = 2;
/** Cuántos lugares se dan. */
export const MAX_SPOTS = 5;

/**
 * @typedef {{ x: number, z: number }} Point
 * @typedef {{ kind: 'structure', id: string, want?: import('./inside.mjs').WantId } | { kind: 'biome', id: string, biomes: string[], y: number, wide?: number }} BaseWish  wide: solo manchas de tantos cuadros de ancho
 * @typedef {object} BaseRequest
 * @property {{ seed: string, genVersion: string }} world
 * @property {'overworld'} dim
 * @property {Point} origin
 * @property {number} near          a cuántos bloques o menos debe quedar cada cosa
 * @property {BaseWish[]} wishes
 * @property {Record<string, { skip: string[], add: { key: string, x: number, z: number }[] }>} fixes
 *   por tipo: las predicciones (markKey) que no cuentan y los lugares reales
 *
 * @typedef {object} BaseSearch
 * @property {BaseRequest} request
 * @property {number} step
 * @property {number} reach         hasta dónde ya se vio
 * @property {number} limit
 * @property {boolean} done         ya no se busca más: hay suficientes lugares o se llegó al límite.
 *   Antes de eso ya puede haber lugares; los que falten van después.
 * @property {object[]} spots       BaseSpot; en las estructuras, `key` dice cuál es
 * @property {boolean} complete     cumplen todo
 * @property {number[]} absent      lo que no hay en todo lo que se buscó
 * @property {Record<string, { key: string, x: number, z: number }[]>} points  por cosa pedida (pointsKey)
 * @property {number} unknown       de cuántas no se sabe si cumplen la condición: no cuentan
 * @property {{ rect: import('../../../core/tools/nearest.mjs').Rect, mask: Uint8Array }[]} parts
 */

/** @param {BaseRequest} request @returns {BaseSearch} */
export function startBase(request) {
  const points = Object.fromEntries(request.wishes.filter((w) => w.kind === 'structure').map((w) => [pointsKey(w), []]));
  return { request, step: 0, reach: 0, limit: BASE_LIMIT, done: false, spots: [], complete: false, absent: [], points, parts: [], unknown: 0 };
}

/** "Aldea" y "Aldea de zombis" se buscan a la vez, cada una con sus lugares. */
const pointsKey = (wish) => (wish.want ? `${wish.id}|${wish.want}` : wish.id);

/** Llave de una búsqueda: si cambia, se empieza de nuevo. */
export function baseKey(r) {
  if (!r) return null;
  return JSON.stringify([r.world.genVersion, r.world.seed, r.dim, r.origin.x, r.origin.z, r.near, r.wishes.map((w) => [w.kind, w.id, w.want ?? null]), r.fixes]);
}

/** Un rectángulo en pedazos de PIECE cuadros o menos, por renglones. */
function pieces({ x0, z0, x1, z1 }) {
  const rows = Math.max(1, Math.floor(PIECE / (x1 - x0 + 1)));
  const out = [];
  for (let z = z0; z <= z1; z += rows) out.push({ x0, z0: z, x1, z1: Math.min(z1, z + rows - 1) });
  return out;
}

/** Junta las partes en una sola cuadrícula. */
function joinParts(parts) {
  const cx0 = Math.min(...parts.map((p) => p.rect.x0));
  const cz0 = Math.min(...parts.map((p) => p.rect.z0));
  const w = Math.max(...parts.map((p) => p.rect.x1)) - cx0 + 1;
  const h = Math.max(...parts.map((p) => p.rect.z1)) - cz0 + 1;
  const mask = new Uint8Array(w * h);
  for (const { rect, mask: part } of parts) {
    const pw = rect.x1 - rect.x0 + 1;
    for (let j = 0; j <= rect.z1 - rect.z0; j++) mask.set(part.subarray(j * pw, (j + 1) * pw), (rect.z0 - cz0 + j) * w + rect.x0 - cx0);
  }
  return { cx0, cz0, w, h, mask };
}

/** Qué hay adentro de cada una, donde la predijo el motor (eso dice su llave). null si se canceló. */
async function lookInside(type, list, { world, dim }, call) {
  const details = [];
  const size = insideBatch(type);
  for (let i = 0; i < list.length; i += size) {
    const positions = list.slice(i, i + size).map(({ key }) => {
      const [, x, z] = key.split('|').map(Number);
      return { x, z };
    });
    const some = await call('details', { world, dim, type, positions });
    if (!some) return null;
    details.push(...some);
  }
  return details;
}

/**
 * Ve el siguiente anillo.
 * @param {BaseSearch} search
 * @param {(op: string, args: object) => Promise<any>} call  el worker del motor; null si se canceló
 * @returns {Promise<BaseSearch|null>}  null si se canceló a la mitad
 */
export async function advanceBase(search, call) {
  if (search.done) return search;
  const { world, dim, origin, near, wishes, fixes } = search.request;
  const reach = RINGS[search.step];
  // Alrededor de un lugar en la orilla también hay que saber qué queda a `near` bloques.
  const outer = reach + near;
  const inner = search.step ? RINGS[search.step - 1] + near : -1;

  const points = { ...search.points };
  let { unknown } = search;
  const structures = wishes.filter((w) => w.kind === 'structure');
  const types = [...new Set(structures.map((w) => w.id))];
  if (types.length) {
    // Las que corregiste, donde están de verdad, cuentan desde el principio.
    const fresh = Object.fromEntries(types.map((type) => [type, search.step ? [] : [...(fixes[type]?.add ?? [])]]));
    for (const rect of squareRing(origin, inner, outer)) {
      const res = await call('structures', { world, dim, types, rect });
      if (!res) return null;
      for (const type of types) {
        const skip = new Set(fixes[type]?.skip);
        fresh[type].push(...(res[type] ?? []).map((p) => ({ key: markKey(type, p.x, p.z), x: p.x, z: p.z })).filter((p) => !skip.has(p.key)));
      }
    }
    for (const type of types) {
      const asked = structures.filter((w) => w.id === type);
      const conditions = asked.filter((w) => w.want);
      const details = conditions.length ? await lookInside(type, fresh[type], { world, dim }, call) : [];
      if (!details) return null;
      for (const w of asked) {
        const fit = w.want ? fresh[type].filter((_, i) => fitsWant(w.want, details[i])) : fresh[type];
        points[pointsKey(w)] = [...points[pointsKey(w)], ...fit];
      }
      unknown += details.filter((d) => conditions.some((w) => fitsWant(w.want, d) === null)).length;
    }
  }

  const biomes = wishes.filter((w) => w.kind === 'biome');
  const bitOf = (w) => LAND_BIT << (biomes.indexOf(w) + 1);
  const layers = biomes.map((w) => ({ biomes: w.biomes, y: w.y, bit: bitOf(w) }));
  const center = { x: Math.floor(origin.x / BASE_CELL), z: Math.floor(origin.z / BASE_CELL) };
  // Para saber si una mancha de la orilla es ancha hay que ver un poco más allá.
  const extra = 1 + Math.max(0, ...biomes.map((w) => w.wide ?? 0));
  const cells = (blocks) => (blocks < 0 ? -1 : Math.ceil(blocks / BASE_CELL) + extra);
  const parts = [...search.parts];
  const todo = squareRing(center, cells(inner), cells(outer)).flatMap(pieces);
  for (let i = 0; i < todo.length; i += AT_ONCE) {
    const rects = todo.slice(i, i + AT_ONCE);
    const masks = await Promise.all(rects.map((rect) => call('baseCells', { world, dim, rect, layers })));
    if (masks.some((mask) => !mask)) return null;
    rects.forEach((rect, j) => parts.push({ rect, mask: masks[j] }));
  }

  const step = search.step + 1;
  const last = step >= RINGS.length;
  const found = await call('baseSpots', {
    world,
    dim,
    origin,
    near,
    reach,
    max: MAX_SPOTS,
    done: last,
    grid: joinParts(parts),
    wishes: wishes.map((w) => (w.kind === 'structure' ? { points: points[pointsKey(w)].map(({ x, z }) => ({ x, z })) } : { bit: bitOf(w), biomes: w.biomes, y: w.y, wide: w.wide })),
  });
  if (!found) return null;
  const spots = found.spots.map((s) => ({
    ...s,
    near: s.near.map((q, i) => (q && wishes[i].kind === 'structure' ? { ...q, key: points[pointsKey(wishes[i])][q.index].key } : q)),
  }));
  return { ...search, step, reach, points, parts, unknown, spots, complete: found.complete, absent: found.absent, done: last || found.enough };
}
