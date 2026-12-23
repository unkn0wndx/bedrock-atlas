// Lo que cada herramienta del mapa calcula, dibuja y resume, con la misma forma para todas.
// Las usa screens/map/use-map-tool.js; cuáles hay y cómo cambian con cada clic está en
// map-tools.mjs. Funciones puras (tool-views.test.mjs).
//
// Todas las funciones son opcionales, menos `summary`:
// - result(tool, ctx): lo que calcula con sus puntos (null si le faltan). ctx: { portals }.
// - shapes(tool, result, dim): las figuras para ToolLayer.jsx.
// - summary(tool, result, dim): el renglón del panel de abajo.
// - viewPoints(tool, dim): los puntos que el mapa debe mostrar al escribirlos a mano.
// - focus(tool, result): lo que se muestra en cuanto hay resultado: { key, points, minBpp?,
//   maxBpp? }. El mapa se mueve cuando cambia `key`.

import { measureSummary } from './measure.mjs';
import { netherShapes, netherSummary, netherToolPlan, netherViewPoints } from './nether-tool.mjs';
import { slimeResult, slimeShapes, slimeSummary } from './slime-tool.mjs';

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
  measure: {
    summary: (tool, _result, dim) => measureSummary(tool.points, dim),
  },
  nether: {
    result: (tool, { portals }) => netherToolPlan(tool, portals),
    shapes: (tool, result, dim) => netherShapes(tool, result?.plan ?? null, dim),
    summary: (tool, result) => netherSummary(tool, result?.plan ?? null),
    viewPoints: netherViewPoints,
  },
  slime: {
    result: (tool) => slimeResult(tool.origin),
    shapes: (tool, result, dim) => (dim === 'overworld' ? slimeShapes(tool, result) : null),
    summary: slimeSummary,
    focus: slimeFocus,
  },
});
