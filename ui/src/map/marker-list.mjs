// "Mis marcadores": la lista de todos los del mundo, cómo se filtra, cómo se ordena y qué se guarda
// para deshacer un cambio en varios. Funciones puras (marker-list.test.mjs); el panel es
// screens/map/MarkersToolPanel.jsx.
//
// Va por dimensión, primero la que se ve: la distancia se mide en los bloques de cada una, desde
// el punto que le toca ahí. En el End no hay punto que le toque: van por nombre y sin distancia.

import { distance, pointInDim } from '../../../core/tools/index.mjs';
import { compareText, formatNumber, perLanguage, t } from '../../../core/i18n/index.mjs';
import { DIM_LABELS } from './structure-types.mjs';
import { markerName } from './tool-text.js';
import { countByCategory } from './type-filter.mjs';

/**
 * @typedef {'overworld'|'nether'|'end'} Dim
 * @typedef {'me'|'center'|'name'|'new'} MarkerSort
 *   me: cerca de "Tú"; center: cerca del centro de lo que se ve
 * @typedef {import('../../../core/api/contract.mjs').Marker} Marker
 * @typedef {{ marker: Marker, distance: number|null }} MarkerRow
 * @typedef {{ dim: Dim, label: string, rows: MarkerRow[] }} MarkerGroup
 */

const SORT_LABELS = perLanguage(() => ({
  me: t('Más cerca de ti'),
  center: t('Más cerca del centro del mapa'),
  name: t('Por nombre'),
  new: t('Los más nuevos primero'),
}));

/** Cómo se puede ordenar. Sin saber dónde estás, no hay "Más cerca de ti". */
export const markerSorts = (me) => ['me', 'center', 'name', 'new'].filter((id) => id !== 'me' || me).map((id) => ({ value: id, label: SORT_LABELS()[id] }));

const byName = (a, b) => compareText(markerName(a.marker), markerName(b.marker));
const byDate = (a, b) => (a.marker.createdAt < b.marker.createdAt ? 1 : a.marker.createdAt > b.marker.createdAt ? -1 : 0);
const byDistance = (a, b) => a.distance - b.distance || byName(a, b);

/**
 * @param {Marker[]} markers  los de todo el mundo
 * @param {{ dim: Dim, category?: string|null, sort: MarkerSort, me?: { dim: Dim, x: number, z: number }|null, center?: { x: number, z: number }|null }} opts
 *   dim: la que se ve. center: de esa dimensión
 * @returns {MarkerGroup[]}  sin las dimensiones donde no hay
 */
export function markerGroups(markers, { dim, category = null, sort, me = null, center = null }) {
  const view = center && { dim, x: center.x, z: center.z };
  const from = sort === 'center' ? (view ?? me) : (me ?? view);
  const order = { name: byName, new: byDate }[sort] ?? byDistance;
  const dims = Object.keys(DIM_LABELS());
  return [dim, ...dims.filter((d) => d !== dim)]
    .map((d) => {
      const origin = from && pointInDim(from, from.dim, d);
      const rows = markers
        .filter((m) => m.dim === d && (!category || m.category === category))
        .map((marker) => ({ marker, distance: origin ? Math.round(distance(origin, marker)) : null }))
        .sort(order);
      return { dim: d, label: DIM_LABELS()[d], rows };
    })
    .filter((g) => g.rows.length);
}

/** Lo que cuenta el panel y dice el resumen de abajo. null si no hay ninguno. */
export const markersResult = (markers) => (markers?.length ? { total: markers.length, categories: countByCategory(markers) } : null);

export function markersSummary(result) {
  return result ? t('Mis marcadores: {count}', { count: formatNumber(result.total) }) : t('Todavía no tienes marcadores');
}

/**
 * Los que de verdad cambian con `patch`, y cómo regresarlos: por cada valor que tenían, a quiénes.
 * @param {Marker[]} markers
 * @param {Partial<Marker>} patch
 * @returns {{ ids: string[], undo: { ids: string[], patch: Partial<Marker> }[] }}
 */
export function planChange(markers, patch) {
  const fields = Object.keys(patch);
  const changed = markers.filter((m) => fields.some((f) => (m[f] ?? null) !== patch[f]));
  const undo = new Map();
  for (const m of changed) {
    const before = Object.fromEntries(fields.map((f) => [f, m[f] ?? null]));
    const key = JSON.stringify(before);
    if (!undo.has(key)) undo.set(key, { ids: [], patch: before });
    undo.get(key).ids.push(m.id);
  }
  return { ids: changed.map((m) => m.id), undo: [...undo.values()] };
}
