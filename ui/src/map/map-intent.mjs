// Lo que otra pantalla (Inicio, la guía) le pide al mapa al abrirlo: una herramienta, un lugar o
// el diálogo de un marcador. MapScreen lo hace una sola vez, cuando ya cargó. Funciones puras
// (map-intent.test.mjs).

import { biomesFor } from './biomes.mjs';
import { setNearest, toolAvailable, toolDef } from './map-tools.mjs';
import { targetLabel } from './nearest-tool.mjs';

/**
 * @typedef {'overworld'|'nether'|'end'} Dim
 * @typedef {{ type: 'tool', tool: string, dim?: Dim, target?: import('./map-tools.mjs').NearestTarget }} ToolIntent
 *   target: solo con 'nearest', lo que se busca
 * @typedef {{ type: 'pick', pick: object, dim?: Dim }} PickIntent
 *   pick: un resultado como los de la búsqueda del mapa (map-search.mjs, `kind`)
 * @typedef {{ type: 'marker', initial?: object, dim?: Dim }} MarkerIntent
 * @typedef {ToolIntent|PickIntent|MarkerIntent} MapIntent
 */

/** "Buscar en mi mapa": lo más cercano de una estructura o un bioma. */
export function findIntent({ kind, id, dim }) {
  return { type: 'tool', tool: 'nearest', dim, target: { kind, id } };
}

/**
 * La dimensión donde hay que hacerlo: la que pide, la que se ve o, si la herramienta no sirve
 * ahí, la primera donde sí.
 * @param {MapIntent} intent
 * @param {Dim} dim  la que se ve
 * @returns {Dim}
 */
export function intentDim(intent, dim) {
  if (intent.dim) return intent.dim;
  if (intent.type === 'tool' && !toolAvailable(intent.tool, dim)) return toolDef(intent.tool)?.dims[0] ?? dim;
  return dim;
}

/**
 * Por qué no se puede buscar eso en este mundo, o null si se puede.
 * @param {import('./map-tools.mjs').NearestTarget} target
 * @param {{ dim: Dim, genVersion: string, types: string[] }} here  types: los que calcula el motor aquí
 */
export function targetProblem(target, { dim, genVersion, types }) {
  const known = target.kind === 'biome' ? biomesFor(dim, genVersion).includes(target.id) : types.includes(target.id);
  return known ? null : `El mapa de este mundo es de la generación ${genVersion} y ahí no hay “${targetLabel(target)}”.`;
}

/**
 * Cómo abre la herramienta: "Lo más cercano" busca desde "Tú" si ya dijiste dónde estás.
 * @param {ToolIntent} intent
 * @param {Dim} dim
 * @param {import('./map-tools.mjs').Place|null} me
 * @returns {((tool: import('./map-tools.mjs').MapTool) => import('./map-tools.mjs').MapTool)|undefined}
 */
export function intentStart(intent, dim, me) {
  if (intent.tool !== 'nearest' || !intent.target) return undefined;
  const origin = me?.dim === dim ? { origin: { x: me.x, z: me.z }, originId: 'me' } : {};
  return (tool) => setNearest(tool, { target: intent.target, ...origin });
}
