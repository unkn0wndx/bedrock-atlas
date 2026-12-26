// "Ruta de exploración": los lugares que quieres visitar, en el orden en que se camina menos. Lo que ya
// revisaste (cambió su estado) o marcaste con "Ya fui" sale de la ruta. Cálculo en core/tools/route.mjs;
// cómo cambia la herramienta, en map-tools.mjs. Funciones puras (route-tool.test.mjs).

import { planRoute, planTravel } from '../../../core/tools/index.mjs';
import { t, tn } from '../../../core/i18n/index.mjs';
import { ME_ID } from './map-tools.mjs';
import { markKey, toItem } from './marks.mjs';
import { formatBlocks } from './measure.mjs';
import { typeInfo } from './structure-types.mjs';
import { formatDuration, markerName } from './tool-text.js';

/**
 * @typedef {import('./map-tools.mjs').RouteTool} RouteTool
 * @typedef {import('./map-tools.mjs').RouteStop} RouteStop
 * @typedef {object} RoutePlace
 * @property {RouteStop} stop
 * @property {number} x      Donde está ahora: el marcador se pudo mover, y la estructura, corregir.
 * @property {number} z
 * @property {string} name
 * @property {import('./marks.mjs').StructureItem|null} item
 * @property {import('../../../core/api/contract.mjs').Marker|null} marker
 * @property {import('../../../core/tools/travel.mjs').Travel|null} travel  Desde el paso anterior; null en
 *   el primero si no se sabe de dónde sales, y en los que ya visitaste.
 * @typedef {{ steps: RoutePlace[], visited: RoutePlace[], distance: number, walkSeconds: number, sprintSeconds: number, back: number|null }} RouteResult
 *   back: cuánto mide el regreso, si se pidió
 */

/** La marca de una estructura, también si se eligió donde la corregiste. */
function markOf(marks, { type, x, z }) {
  const mark = marks.get(markKey(type, x, z));
  if (mark) return mark;
  for (const m of marks.values()) if (m.type === type && m.realX === x && m.realZ === z) return m;
  return null;
}

/** @returns {RoutePlace & { seen: boolean }} */
function placeOf(stop, { marks, orphanKeys, worldMarkers }) {
  const nothing = { stop, x: stop.x, z: stop.z, item: null, marker: null, travel: null, seen: stop.done };
  if (stop.type) {
    const mark = markOf(marks, stop);
    const [x, z] = mark ? [mark.predX, mark.predZ] : [stop.x, stop.z];
    const item = toItem(stop.type, x, z, mark, orphanKeys.has(markKey(stop.type, x, z)));
    return { ...nothing, x: item.x, z: item.z, name: typeInfo(stop.type).label, item, seen: stop.done || item.status !== stop.was };
  }
  const marker = stop.markerId ? worldMarkers.find((m) => m.id === stop.markerId) ?? null : null;
  if (marker) return { ...nothing, x: marker.x, z: marker.z, name: markerName(marker), marker };
  return { ...nothing, name: t('Un punto del mapa') };
}

/**
 * @param {RouteTool} tool
 * @param {{ marks: Map<string, any>, orphanKeys: Set<string>, worldMarkers: object[] }} ctx
 * @returns {RouteResult|null}  null si todavía no hay lugares
 */
export function routeResult(tool, ctx) {
  if (!tool.stops.length) return null;
  const places = tool.stops.map((stop) => placeOf(stop, ctx));
  const left = places.filter((p) => !p.seen);
  const route = planRoute(left, { from: tool.origin, back: tool.back });
  let at = tool.origin;
  const steps = route.order.map((i) => {
    const travel = at ? planTravel(at, left[i]) : null;
    at = left[i];
    return { ...left[i], travel };
  });
  const whole = planTravel({ x: 0, z: 0 }, { x: Math.round(route.distance), z: 0 });
  return {
    steps,
    visited: places.filter((p) => p.seen),
    distance: whole.distance,
    walkSeconds: whole.walkSeconds,
    sprintSeconds: whole.sprintSeconds,
    back: route.legs.length > route.order.length ? Math.round(route.legs[route.legs.length - 1]) : null,
  };
}

/**
 * Lo que falta revisar de lo que se ve, para agregarlo de una vez: primero lo más cercano a la salida.
 * @param {import('./marks.mjs').StructureItem[]} items
 * @param {RouteTool} tool
 * @returns {import('./map-tools.mjs').NewStop[]}
 */
export function pendingStops(items, tool) {
  const from = tool.origin ?? { x: 0, z: 0 };
  const away = (it) => (it.x - from.x) ** 2 + (it.z - from.z) ** 2;
  const inRoute = new Set(tool.stops.map((s) => `${s.type}|${s.x}|${s.z}`));
  return items
    .filter((it) => it.status === 'unchecked' && !it.orphan && !inRoute.has(`${it.type}|${it.x}|${it.z}`))
    .sort((a, b) => away(a) - away(b))
    .map((it) => ({ x: it.x, z: it.z, type: it.type, status: it.status }));
}

/** "1,240 bloques · 4.8 min caminando · 3.7 min corriendo" */
export const routeTotalText = (r) =>
  t('{distance} · {walking} caminando · {sprinting} corriendo', { distance: formatBlocks(r.distance), walking: formatDuration(r.walkSeconds), sprinting: formatDuration(r.sprintSeconds) });

export function routeShapes(tool, r) {
  if (!r?.steps.length) return [];
  const shapes = [];
  let at = tool.origin;
  r.steps.forEach((step, i) => {
    const to = { x: step.x, z: step.z };
    if (at && (at.x !== to.x || at.z !== to.z)) shapes.push({ kind: 'line', id: `way-${i}`, from: at, to, variant: 'guide', label: i ? null : formatBlocks(step.travel.distance) });
    shapes.push({ kind: 'point', id: `stop-${i}`, ...to, variant: 'stop', text: String(i + 1) });
    at = to;
  });
  if (r.back) shapes.push({ kind: 'line', id: 'way-back', from: at, to: tool.origin, variant: 'guide' });
  // "Tú" ya se dibuja aparte.
  if (tool.origin && tool.originId !== ME_ID) shapes.push({ kind: 'point', id: 'origin', ...tool.origin, variant: 'origin', label: t('Desde') });
  return shapes;
}

/** Al agregar o quitar lugares, toda la ruta a la vista. Al avanzar no se mueve. */
export function routeFocus(tool, r) {
  // Mientras se eligen en el mapa, que no se mueva bajo el dedo.
  if (!r?.steps.length || tool.waiting) return null;
  const points = [...(tool.origin ? [{ x: tool.origin.x, z: tool.origin.z }] : []), ...r.steps.map(({ x, z }) => ({ x, z }))];
  return { key: tool.stops.map((s) => `${s.x},${s.z}`).join('|'), points, minBpp: 0.5, onlyIfHidden: true };
}

/** Resumen corto para el panel de abajo del teléfono. */
export function routeSummary(tool, r) {
  const n = r?.steps.length ?? 0;
  if (tool.waiting === 'origin') return t('Ruta: toca de dónde sales');
  if (tool.waiting === 'stop') return n ? tn(n, 'Ruta: {n} lugar. Toca otro.', 'Ruta: {n} lugares. Toca otro.') : t('Ruta: toca los lugares que quieres visitar');
  if (!r) return t('Ruta de exploración: elige qué visitar');
  if (!n) return t('Ruta terminada: ya fuiste a todos');
  return t('Siguiente: {name}, a {distance}', { name: r.steps[0].name, distance: formatBlocks(r.steps[0].travel?.distance ?? 0) });
}
