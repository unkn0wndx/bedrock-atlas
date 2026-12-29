// i18n: archivo sin textos
// La ruta que armaste en cada mundo y dimensión: dura varios días de juego, así que se guarda en este
// equipo (localStorage), como "Tú" (here-memory.mjs). Con otra generación u otra semilla los lugares ya
// no son los mismos: la llave lleva las dos. Funciones puras (route-memory.test.mjs).

import { STRUCTURE_STATUS, currentStatus } from '../../../core/api/contract.mjs';
import { MAX_COORDINATE, MAX_ROUTE_STOPS } from '../../../core/tools/index.mjs';

/** Llave de localStorage. */
export const ROUTE_KEY = 'atlas.map.route';
/** Rutas que se recuerdan; al pasarse, se olvida la que lleva más tiempo sin cambiar. */
export const MAX_ROUTES = 30;

const text = (v) => (typeof v === 'string' && v.length > 0 && v.length <= 100 ? v : null);
const block = (v) => Number.isInteger(v) && Math.abs(v) <= MAX_COORDINATE;

/** @returns {import('./map-tools.mjs').RouteStop|null} */
function cleanStop(s) {
  if (!block(s?.x) || !block(s?.z)) return null;
  const markerId = text(s.markerId);
  const type = markerId ? null : text(s.type);
  const was = currentStatus(s.was);
  return { x: s.x, z: s.z, markerId, type, was: type ? (STRUCTURE_STATUS.includes(was) ? was : 'unchecked') : null, done: s.done === true };
}

/**
 * Lee lo guardado. Lo que esté dañado se ignora.
 * @returns {Record<string, { stops: import('./map-tools.mjs').RouteStop[], back: boolean, at: number }>}
 */
export function parseRoutes(json) {
  let data;
  try {
    data = JSON.parse(json ?? '{}');
  } catch {
    return {};
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
  const out = {};
  for (const [key, r] of Object.entries(data)) {
    const stops = Array.isArray(r?.stops) ? r.stops.map(cleanStop).filter(Boolean).slice(0, MAX_ROUTE_STOPS) : [];
    if (stops.length) out[key] = { stops, back: r.back === true, at: Number.isFinite(r.at) ? r.at : 0 };
  }
  return out;
}

/** Anota la ruta de un mundo y su dimensión, sin tocar las demás. Sin lugares, se olvida. */
export function rememberRoute(all, key, { stops, back }, at) {
  const { [key]: _old, ...others } = all;
  if (!stops.length) return others;
  const entries = [...Object.entries(others), [key, { stops, back, at }]];
  entries.sort((a, b) => b[1].at - a[1].at);
  return Object.fromEntries(entries.slice(0, MAX_ROUTES));
}
