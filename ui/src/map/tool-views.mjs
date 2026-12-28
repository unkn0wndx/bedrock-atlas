// Lo que cada herramienta del mapa calcula, dibuja y resume, con la misma forma para todas.
// Las usa screens/map/use-map-tool.js; cuáles hay y cómo cambian con cada clic está en
// map-tools.mjs. Funciones puras (tool-views.test.mjs).
//
// Todas las funciones son opcionales, menos `summary`:
// - result(tool, ctx): lo que calcula con sus puntos (null si le faltan). ctx es lo que hay en
//   el mundo: { world, dim, portals, worldMarkers, marks, orphanKeys, search }.
// - search: si le pregunta al motor por partes (use-tool-search.js): request(tool, ctx) dice
//   qué buscar (null: nada) y more(tool, ctx), si hace falta otra parte. Lo encontrado hasta
//   ahora llega en ctx.search. `run` es la búsqueda: key(request), start(request) y
//   advance(search, call), que ve la siguiente parte.
// - shapes(tool, result, dim): las figuras para ToolLayer.jsx.
// - summary(tool, result, dim): el renglón del panel de abajo.
// - viewPoints(tool, dim): los puntos que el mapa debe mostrar al escribirlos a mano.
// - focus(tool, result, dim): lo que se muestra en cuanto hay resultado: { key, points, minBpp?,
//   maxBpp?, onlyIfHidden? }. El mapa se mueve cuando cambia `key`; con onlyIfHidden, solo si
//   algún punto no se ve.
//   `fits(rect)`, si la trae, dice si ya se ve bien en esa parte del mapa: entonces no se mueve.
// - cancel(tool): cómo queda con Esc o Atrás; null la cierra, que es lo que pasa sin esto.
// - step(tool, i): la herramienta al tocar una figura con `step: i` (otro de los lugares).

import { advanceBase, baseKey, startBase } from './base-search.mjs';
import { baseFocus, baseRequest, baseResult, baseShapes, baseSummary, baseWantsMore } from './base-tool.mjs';
import { hereFocus, hereResult, hereShapes, hereSummary } from './here-tool.mjs';
import { showPlace } from './map-tools.mjs';
import { markersResult, markersSummary } from './marker-list.mjs';
import { measureSummary } from './measure.mjs';
import { advance, requestKey, startSearch } from './nearest-search.mjs';
import { nearestFocus, nearestRequest, nearestResult, nearestShapes, nearestSummary, nearestWantsMore } from './nearest-tool.mjs';
import { netherShapes, netherSummary, netherToolPlan, netherViewPoints } from './nether-tool.mjs';
import { portalShapes, portalsResult, portalsSummary } from './portals-tool.mjs';
import { clearPicks, pickResult, pickSummary } from './pick-tool.mjs';
import { routeFocus, routeResult, routeShapes, routeSummary } from './route-tool.mjs';
import { slimeResult, slimeShapes, slimeSummary } from './slime-tool.mjs';
import { cancelZone, needsMap, zoneFocus, zoneSummaryText } from './zone-tool.mjs';

/** Acercamiento al mostrar el chunk de slimes: de 4 pixeles por bloque (el chunk mide 64) a 2 bloques por pixel. */
const SLIME_FOCUS = { minBpp: 0.25, maxBpp: 2 };

/**
 * El chunk en el centro, lo más cerca que se pueda sin perder de vista el punto de partida:
 * el punto y su reflejo alrededor del chunk dejan al chunk en medio.
 */
function slimeFocus(tool, r) {
  if (!tool.origin || !r?.found) return null;
  const { x, z } = tool.origin;
  const points = [tool.origin, { x: 2 * r.center.x - x, z: 2 * r.center.z - z }, { x: r.x0, z: r.z0 }, { x: r.x1, z: r.z1 }];
  return { key: `${r.cx},${r.cz}|${x},${z}`, points, ...SLIME_FOCUS };
}

export const TOOL_VIEWS = Object.freeze({
  nearest: {
    search: { request: nearestRequest, more: nearestWantsMore, run: { key: requestKey, start: startSearch, advance } },
    result: nearestResult,
    shapes: nearestShapes,
    summary: nearestSummary,
    focus: nearestFocus,
  },
  base: {
    search: { request: baseRequest, more: baseWantsMore, run: { key: baseKey, start: startBase, advance: advanceBase } },
    result: baseResult,
    shapes: baseShapes,
    summary: baseSummary,
    focus: baseFocus,
    step: showPlace,
  },
  here: {
    result: hereResult,
    shapes: hereShapes,
    summary: hereSummary,
    focus: hereFocus,
  },
  markers: {
    result: (_tool, { worldMarkers }) => markersResult(worldMarkers),
    summary: (_tool, result) => markersSummary(result),
  },
  pick: {
    result: pickResult,
    summary: pickSummary,
    cancel: (tool) => (tool.picked.length ? clearPicks(tool) : null),
  },
  route: {
    result: routeResult,
    shapes: routeShapes,
    summary: routeSummary,
    focus: routeFocus,
  },
  measure: {
    summary: (tool, _result, dim) => measureSummary(tool.points, dim),
  },
  nether: {
    result: (tool, { portals }) => netherToolPlan(tool, portals),
    shapes: (tool, result, dim) => netherShapes(tool, result?.plan ?? null, dim),
    summary: (tool, result) => netherSummary(tool, result?.plan ?? null),
    viewPoints: netherViewPoints,
  },
  portals: {
    result: (_tool, { portals }) => portalsResult(portals),
    shapes: (_tool, result, dim) => portalShapes(result, dim),
    summary: (_tool, result) => portalsSummary(result),
  },
  slime: {
    result: (tool) => slimeResult(tool.origin),
    shapes: (tool, result, dim) => (dim === 'overworld' ? slimeShapes(tool, result) : null),
    summary: slimeSummary,
    focus: slimeFocus,
  },
  // La dibuja ZoneLayer.jsx.
  zone: {
    summary: zoneSummaryText,
    focus: zoneFocus,
    needsMap,
    cancel: cancelZone,
  },
});
