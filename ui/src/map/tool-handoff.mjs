// "Ver en el mapa" desde la pantalla de Herramientas: lo que la tarjeta manda con
// onNavigate('map', params) y cómo el mapa lo convierte en la herramienta abierta.
// No hay router ni URL: params es un objeto que el armazón (App.jsx) le pasa al mapa.
// Funciones puras (tool-handoff.test.mjs).
//
//   { worldId, tool: { id: 'nether', from, to, fromId, toId } }   puntos de la superficie
//   { worldId, tool: { id: 'slime', origin } }
// Un punto que no se pudo leer en la tarjeta va como null: el mapa lo pide al abrir.

import { setNetherPoint, startTool } from './map-tools.mjs';

/** @typedef {{ x: number, z: number }} Point */

/** Un punto con X y Z enteros, o null. */
function cleanPoint(p) {
  return p && Number.isSafeInteger(p.x) && Number.isSafeInteger(p.z) ? { x: p.x + 0, z: p.z + 0 } : null;
}

const cleanId = (id) => (typeof id === 'string' && id ? id : null);

/**
 * Params para abrir el atajo por el Nether en el mapa.
 * @param {string} worldId
 * @param {{ from: Point|null, to: Point|null, fromId?: string|null, toId?: string|null }} points
 */
export function netherHandoff(worldId, { from, to, fromId = null, toId = null }) {
  const a = cleanPoint(from);
  const b = cleanPoint(to);
  return { worldId, tool: { id: 'nether', from: a, to: b, fromId: a ? cleanId(fromId) : null, toId: b ? cleanId(toId) : null } };
}

/**
 * Params para abrir el chunk de slimes más cercano en el mapa.
 * @param {string} worldId
 * @param {Point|null} origin
 */
export function slimeHandoff(worldId, origin) {
  return { worldId, tool: { id: 'slime', origin: cleanPoint(origin) } };
}

/**
 * La herramienta que piden los params, lista para abrir en el mapa de `worldId`.
 * null si no piden ninguna, si son de otro mundo o si no se entienden.
 * @param {any} params
 * @param {string} worldId
 * @returns {import('./map-tools.mjs').MapTool|null}
 */
export function toolFromHandoff(params, worldId) {
  const t = params?.tool;
  if (!t || typeof t !== 'object' || params.worldId !== worldId) return null;
  if (t.id === 'nether') {
    const from = cleanPoint(t.from);
    const to = cleanPoint(t.to);
    let tool = startTool('nether');
    if (from) tool = setNetherPoint(tool, 'from', from, cleanId(t.fromId));
    if (to) tool = setNetherPoint(tool, 'to', to, cleanId(t.toId));
    return tool;
  }
  if (t.id === 'slime') {
    const origin = cleanPoint(t.origin);
    return origin ? { id: 'slime', origin, waiting: null } : startTool('slime');
  }
  return null;
}

/**
 * Bloques de la superficie que el mapa debe mostrar al abrirse con esa herramienta. Del
 * chunk de slimes se encarga el mapa (lo centra al calcularlo).
 * @param {import('./map-tools.mjs').MapTool|null} tool
 * @returns {Point[]}
 */
export function handoffFocus(tool) {
  if (tool?.id === 'nether') return [tool.from, tool.to].filter(Boolean);
  return [];
}
