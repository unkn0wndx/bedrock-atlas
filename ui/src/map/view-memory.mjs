// Dónde estabas en el mapa de cada mundo: la dimensión y, por dimensión, el centro y el
// acercamiento. Se guarda en este equipo (localStorage), como los filtros del mapa: no viaja
// con la sincronización ni con los respaldos. Funciones puras (view-memory.test.mjs); quien
// lee y escribe es screens/map/use-view-memory.js.

import { clampBpp } from './view.mjs';

/** Llave de localStorage. */
export const VIEWS_KEY = 'atlas.map.views';
/** Mundos que se recuerdan; al pasarse, se olvida el que lleva más tiempo sin abrirse. */
export const MAX_WORLDS = 50;

const DIMS = ['overworld', 'nether', 'end'];
/** Más lejos que esto no hay mundo: lo guardado está dañado. */
const MAX_COORD = 60_000_000;

/**
 * @typedef {{ cx: number, cz: number, bpp: number, seenCz?: number }} SavedView
 *   seenCz: el Z del centro de lo que se veía, si el panel del teléfono tapaba una parte
 * @typedef {{ dim: 'overworld'|'nether'|'end', views: Record<string, SavedView>, at: number, sawReal?: true }} WorldViews
 *   sawReal: en este equipo ya se abrió con su mapa real (la primera vez se muestra todo)
 */

/** Una vista guardada, o null si no sirve. El centro va a décimas de bloque (el texto queda corto). */
export function cleanView(v) {
  if (!v || typeof v !== 'object') return null;
  const { cx, cz, bpp } = v;
  if (![cx, cz, bpp].every(Number.isFinite) || Math.abs(cx) > MAX_COORD || Math.abs(cz) > MAX_COORD || bpp <= 0) return null;
  const tenths = (n) => Math.round(n * 10) / 10;
  const clean = { cx: tenths(cx), cz: tenths(cz), bpp: clampBpp(bpp) };
  const seenCz = Number.isFinite(v.seenCz) && Math.abs(v.seenCz) <= MAX_COORD ? tenths(v.seenCz) : clean.cz;
  return seenCz === clean.cz ? clean : { ...clean, seenCz };
}

/** La misma vista, centrada en lo que se veía: para Inicio, donde no hay un panel que tape. */
export const seenView = ({ cx, cz, bpp, seenCz = cz }) => ({ cx, cz: seenCz, bpp });

/** @returns {WorldViews|null} */
function cleanWorld(w) {
  if (!w || typeof w !== 'object' || !DIMS.includes(w.dim)) return null;
  const views = {};
  for (const dim of DIMS) {
    const v = cleanView(w.views?.[dim]);
    if (v) views[dim] = v;
  }
  return views[w.dim] ? { dim: w.dim, views, at: Number.isFinite(w.at) ? w.at : 0, ...(w.sawReal === true && { sawReal: true }) } : null;
}

/**
 * Lee lo guardado. Lo que esté dañado se ignora.
 * @returns {Record<string, WorldViews>}
 */
export function parseViews(text) {
  let data;
  try {
    data = JSON.parse(text ?? '{}');
  } catch {
    return {};
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
  const out = {};
  for (const [id, w] of Object.entries(data)) {
    const clean = cleanWorld(w);
    if (clean) out[id] = clean;
  }
  return out;
}

/**
 * Anota dónde quedó un mundo, sin tocar los demás.
 * @param {Record<string, WorldViews>} all
 * @param {string} worldId
 * @param {{ dim: string, views: Record<string, SavedView>, sawReal?: true }} place
 * @param {number} at  Date.now()
 */
export function rememberViews(all, worldId, place, at) {
  const clean = cleanWorld({ ...place, at });
  if (!clean) return all;
  const entries = Object.entries({ ...all, [worldId]: clean });
  if (entries.length <= MAX_WORLDS) return Object.fromEntries(entries);
  entries.sort((a, b) => b[1].at - a[1].at);
  return Object.fromEntries(entries.slice(0, MAX_WORLDS));
}
