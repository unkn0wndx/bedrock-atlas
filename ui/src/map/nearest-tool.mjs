// "Lo más cercano" en el mapa: qué se puede buscar, qué cuenta de lo que encontró el motor
// (nearest-search.mjs) según tus marcas, lo que se dibuja y los textos. Funciones puras
// (nearest-tool.test.mjs).
//
// Con las estructuras mandan tus marcas (AGENTS.md, regla 5):
// - "No existe" nunca sale; "Movida" sale en su posición real;
// - una huérfana que marcaste encontrada, completada o movida también sale: tú la viste;
// - con "Solo sin revisar", ninguna que ya tenga un estado.

import { compareNear, distance, planTravel } from '../../../core/tools/index.mjs';
import { DIRECTION_WORDS, markerName } from '../screens/tools/text.js';
import { BIOMES, CAVE_Y, DEEP_DARK_Y, biomeLabel, biomeSearchY, biomesFor } from './biomes.mjs';
import { foldText, matchName, otherTypeNames } from './map-search.mjs';
import { markKey, toItem } from './marks.mjs';
import { formatBlocks } from './measure.mjs';
import { FINE_BLOCKS } from './nearest-search.mjs';
import { GROUP_MIN_BPP } from './pin-layout.mjs';
import { groupOf, typeInfo } from './structure-types.mjs';
import { isUnreliable } from './type-filter.mjs';

/**
 * @typedef {import('./map-tools.mjs').NearestTool} NearestTool
 * @typedef {import('./map-tools.mjs').NearestTarget} NearestTarget
 * @typedef {import('./nearest-search.mjs').NearestSearch} NearestSearch
 *
 * @typedef {NearestTarget & { label: string, others: string }} NearestOption
 *
 * @typedef {object} NearestHit
 * @property {string} key
 * @property {number} x
 * @property {number} z
 * @property {number} distance
 * @property {import('./marks.mjs').StructureItem} [item]  la estructura
 * @property {boolean} [onMap]  si el mapa muestra ahí ese bioma con su color
 *
 * @typedef {object} NearestResult
 * @property {NearestHit[]} hits     de la más cercana a la más lejana
 * @property {number} at             la que se ve
 * @property {NearestHit|null} hit
 * @property {import('../../../core/tools/travel.mjs').Travel|null} travel
 * @property {number} reach          hasta dónde ya se buscó
 * @property {number} limit
 * @property {boolean} done          ya se buscó hasta el límite
 */

/** Más cerca que esto (bloques por pixel) no se ve qué hay alrededor. */
const FOCUS_MIN_BPP = 0.5;
/** Se busca uno más que el que se ve, para que "Siguiente" responda al momento. */
const AHEAD = 2;

/** Por qué se busca a esa altura (biomes.mjs). */
const CAVE_WHY = { [CAVE_Y]: 'la altura donde más hay', [DEEP_DARK_Y]: 'la altura de las ciudades antiguas' };

/** Nombre de lo que se busca. */
export function targetLabel(target) {
  if (!target) return '';
  return target.kind === 'biome' ? biomeLabel(target.id) : typeInfo(target.id).label;
}

/**
 * Todo lo que se puede buscar en la dimensión que se ve: primero las estructuras y después los
 * biomas, cada grupo por nombre. Los tipos poco confiables, solo si están prendidos en los filtros.
 * @param {{ dim: 'overworld'|'nether'|'end', genVersion: string, types: string[], enabled: Set<string> }} map
 *   types: los de la dimensión que salen en los filtros (isListedType)
 * @returns {NearestOption[]}
 */
export function nearestOptions({ dim, genVersion, types, enabled }) {
  const byLabel = (a, b) => a.label.localeCompare(b.label, 'es');
  const structures = types
    .filter((t) => !isUnreliable(t) || enabled.has(t))
    .map((id) => ({ kind: /** @type {const} */ ('structure'), id, label: typeInfo(id).label, others: otherTypeNames(id) }));
  const biomes = biomesFor(dim, genVersion).map((id) => ({
    kind: /** @type {const} */ ('biome'),
    id,
    label: biomeLabel(id),
    others: `${BIOMES[id].other ?? ''} ${id.replaceAll('_', ' ')} bioma`,
  }));
  return [...structures.sort(byLabel), ...biomes.sort(byLabel)];
}

/**
 * Las opciones que coinciden con lo escrito: primero las que coinciden por su nombre. Sin nada
 * escrito, todas.
 * @param {NearestOption[]} options
 * @param {string} text
 */
export function matchOptions(options, text) {
  if (!foldText(text).trim()) return options;
  const scored = options.map((o) => ({ o, score: matchName(text, o.label, o.others) }));
  return [...scored.filter((s) => s.score === 2), ...scored.filter((s) => s.score === 1)].map((s) => s.o);
}

/**
 * De dónde se puede partir, además de un punto suelto: "Tú" y los marcadores de la dimensión.
 * @param {import('./map-tools.mjs').Place|null} me
 * @param {{ id: string, name: string, dim: string, x: number, z: number }[]} worldMarkers
 * @param {'overworld'|'nether'|'end'} dim
 */
export function originPlaces(me, worldMarkers, dim) {
  const markers = worldMarkers.filter((m) => m.dim === dim).map((m) => ({ id: m.id, label: markerName(m), x: m.x, z: m.z }));
  return me?.dim === dim ? [{ id: 'me', label: 'Tú', x: me.x, z: me.z }, ...markers] : markers;
}

/**
 * Lo que hay que pedirle al motor, o null si falta elegir algo.
 * @param {NearestTool} tool
 * @param {{ world: { seed: string, genVersion: string }, dim: 'overworld'|'nether'|'end' }} ctx
 * @returns {import('./nearest-search.mjs').SearchRequest|null}
 */
export function nearestRequest(tool, { world, dim }) {
  if (!tool.target || !tool.origin || !world) return null;
  const { kind, id } = tool.target;
  return { kind, id, world, dim, origin: tool.origin, ...(kind === 'biome' ? { y: biomeSearchY(id) } : {}) };
}

/** Las estructuras que cuentan, según tus marcas. Las que están más lejos de lo ya visto esperan. */
function structureHits(search, { marks, orphanKeys, onlyUnchecked }) {
  const { id: type, origin } = search.request;
  const items = new Map();
  for (const p of search.structures) {
    const key = markKey(type, p.x, p.z);
    items.set(key, toItem(type, p.x, p.z, marks.get(key), false));
  }
  for (const [key, m] of marks) {
    if (m.type !== type || items.has(key)) continue;
    const orphan = orphanKeys.has(key);
    // Una huérfana sin revisar es solo una predicción vieja: ahí no se sabe que haya algo.
    if (orphan ? m.status !== 'unchecked' : m.status === 'moved') items.set(key, toItem(type, m.predX, m.predZ, m, orphan));
  }
  const hits = [];
  for (const item of items.values()) {
    if (item.status === 'missing' || (onlyUnchecked && item.status !== 'unchecked')) continue;
    const d = distance(origin, item);
    if (d <= search.reach) hits.push({ key: item.key, x: item.x, z: item.z, distance: d, item });
  }
  return hits.sort(compareNear);
}

/**
 * @param {NearestTool} tool
 * @param {{ search: NearestSearch|null, marks: Map<string, any>, orphanKeys: Set<string> }} ctx
 * @returns {NearestResult|null}  null si todavía no hay nada que buscar
 */
export function nearestResult(tool, { search, marks, orphanKeys }) {
  if (!tool.target || !tool.origin || !search) return null;
  const hits =
    search.request.kind === 'biome'
      ? search.patches.filter((p) => p.distance <= search.limit).map((p) => ({ key: `${p.x},${p.z}`, ...p }))
      : structureHits(search, { marks, orphanKeys, onlyUnchecked: tool.onlyUnchecked });
  // Después de la última, y ya sin nada por ver, se queda en la última.
  const at = search.done ? Math.max(0, Math.min(tool.at, hits.length - 1)) : tool.at;
  const hit = hits[at] ?? null;
  return { hits, at, hit, travel: hit ? planTravel(tool.origin, hit) : null, reach: search.reach, limit: search.limit, done: search.done };
}

/** ¿Hay que ver otro anillo? */
export function nearestWantsMore(tool, ctx) {
  const r = nearestResult(tool, ctx);
  return Boolean(r) && !r.done && r.hits.length < tool.at + AHEAD;
}

/** Cuántos se pueden recorrer con "Siguiente": los conocidos y, si se sigue buscando, el que venga. */
export function nearestCount(r) {
  return r.hits.length + (r.done ? 0 : 1);
}

/** "a 1,240 bloques hacia el noreste", o que ya estás ahí. */
export function travelText(travel) {
  if (!travel.distance || !travel.direction) return 'Justo en ese punto';
  return `A ${formatBlocks(travel.distance)} hacia el ${DIRECTION_WORDS[travel.direction]}`;
}

/** Cuando no hay ninguno (o ninguno más) hasta el límite. */
export function nearestNoneText(tool, r) {
  const what = tool.target.kind === 'structure' && tool.onlyUnchecked ? ' sin revisar' : '';
  return r.hits.length ? `No hay otro${what} a menos de ${formatBlocks(r.limit)}.` : `No hay ninguno${what} a menos de ${formatBlocks(r.limit)}.`;
}

/**
 * Lo que conviene saber de un bioma encontrado: a qué altura se buscó y qué tan exacto es.
 * @param {NearestTarget} target
 * @param {NearestHit|null} hit
 * @returns {string[]}
 */
export function biomeNotes(target, hit) {
  if (target?.kind !== 'biome') return [];
  const b = BIOMES[target.id];
  const notes = [];
  if (b?.caveY !== undefined) {
    notes.push(`Es un bioma de cueva: se busca en Y ${b.caveY}, ${CAVE_WHY[b.caveY]}. A otra altura puede haber uno más cerca.`);
    if (hit && !hit.onMap) notes.push('En el mapa no se ve su color: el mapa muestra la altura Y 64.');
  } else if (hit && !hit.onMap) {
    notes.push('Está en la superficie, pero el mapa muestra ahí la cueva que hay debajo (la altura Y 64).');
  }
  if (hit && hit.distance > FINE_BLOCKS) notes.push(`A más de ${formatBlocks(FINE_BLOCKS)} se busca con menos detalle: puede faltar uno muy pequeño.`);
  if (b?.note) notes.push(b.note);
  return notes;
}

/** Texto para "Copiar coordenadas". */
export function nearestCopyText(hit) {
  return `${hit.x} ~ ${hit.z}`;
}

/**
 * Figuras para ToolLayer.jsx: de dónde se busca, el encontrado y una línea entre los dos.
 * @param {NearestTool} tool
 * @param {NearestResult|null} r
 */
export function nearestShapes(tool, r) {
  if (!tool.origin || !tool.target) return [];
  const shapes = [];
  if (r?.hit) {
    const to = { x: r.hit.x, z: r.hit.z };
    if (r.travel.distance) shapes.push({ kind: 'line', id: 'way', from: tool.origin, to, variant: 'guide', label: formatBlocks(r.travel.distance) });
    shapes.push({ kind: 'point', id: 'hit', ...to, variant: 'hit', label: targetLabel(tool.target) });
  }
  if (!r?.hit || r.travel.distance) shapes.push({ kind: 'point', id: 'origin', ...tool.origin, variant: 'origin', label: 'Desde' });
  return shapes;
}

/**
 * El encontrado al centro, y el punto de partida a la vista si cabe. Nunca tan lejos que la
 * estructura quede dentro de un grupo de íconos o que su tipo ya no se dibuje.
 */
export function nearestFocus(tool, r) {
  if (!r?.hit) return null;
  const { x, z } = r.hit;
  const o = tool.origin;
  const maxBpp = tool.target.kind === 'structure' ? Math.min(GROUP_MIN_BPP, groupOf(tool.target.id).maxBpp) : GROUP_MIN_BPP;
  return {
    key: `${tool.target.kind}|${tool.target.id}|${o.x},${o.z}|${x},${z}`,
    points: [{ x, z }, o, { x: 2 * x - o.x, z: 2 * z - o.z }],
    minBpp: Math.min(FOCUS_MIN_BPP, maxBpp),
    maxBpp,
  };
}

/** Resumen corto para el panel de abajo del teléfono. */
export function nearestSummary(tool, r) {
  if (tool.waiting === 'origin') return 'Lo más cercano: toca el punto de partida';
  if (!tool.target) return 'Lo más cercano: elige qué buscar';
  const name = targetLabel(tool.target);
  if (!tool.origin) return `${name}: elige desde dónde buscar`;
  if (r?.hit) return r.travel.distance ? `${name}: a ${formatBlocks(r.travel.distance)} hacia el ${DIRECTION_WORDS[r.travel.direction]}` : `${name}: justo en ese punto`;
  if (r?.done) return `${name}: no hay a menos de ${formatBlocks(r.limit)}`;
  return `${name}: buscando…`;
}
