// "Lo más cercano" en el mapa: qué se puede buscar, qué cuenta de lo que encontró el motor
// (nearest-search.mjs) según tus marcas, lo que se dibuja y los textos. Funciones puras
// (nearest-tool.test.mjs).
//
// Con las estructuras mandan tus marcas (AGENTS.md, regla 5):
// - "No existe" y "Oculto" nunca salen; la que corregiste sale en su posición real, con cualquier otro estado;
// - la que agregaste sale siempre, y una huérfana que marcaste encontrada o completada, o que corregiste,
//   también: tú la viste;
// - con "Solo sin revisar", ninguna que ya tenga un estado.

import { compareNear, distance, planTravel } from '../../../core/tools/index.mjs';
import { markerName, toward } from './tool-text.js';
import { BIOMES, DEEP_DARK_Y,biomeLabel, biomeSearchY, biomesFor } from './biomes.mjs';
import { WANTS, dungeonNote, insideKnown, wantsOf } from './inside.mjs';
import { foldText, matchName, otherTypeNames } from './map-search.mjs';
import { markKey, toItem } from './marks.mjs';
import { ME_ID } from './map-tools.mjs';
import { formatBlocks } from './measure.mjs';
import { FINE_BLOCKS } from './nearest-search.mjs';
import { GROUP_MIN_BPP } from './pin-layout.mjs';
import { maxBppOf } from './structure-density.mjs';
import { typeInfo } from './structure-types.mjs';
import { isUnreliable } from './type-filter.mjs';
import { compareText, t, tn } from '../../../core/i18n/index.mjs';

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

/** Nombre de lo que se busca. */
export function targetLabel(target) {
  if (!target) return '';
  if (target.want) return WANTS()[target.want].label;
  return target.kind === 'biome' ? biomeLabel(target.id) : typeInfo(target.id).label;
}

/**
 * Todo lo que se puede buscar en la dimensión que se ve: primero las estructuras y después los
 * biomas, cada grupo por nombre. Un tipo sale también con cada condición que se le puede poner
 * ("Iglú con sótano"), si en esa generación se sabe qué hay adentro. Los tipos poco confiables,
 * solo si están prendidos en los filtros.
 * @param {{ dim: 'overworld'|'nether'|'end', genVersion: string, types: string[], enabled: Set<string> }} map
 *   types: los de la dimensión que salen en los filtros (isListedType)
 * @returns {NearestOption[]}
 */
export function nearestOptions({ dim, genVersion, types, enabled }) {
  const byLabel = (a, b) => compareText(a.label, b.label);
  const structures = types
    .filter((type) => !isUnreliable(type) || enabled.has(type))
    .flatMap((id) => [
      { kind: /** @type {const} */ ('structure'), id, label: typeInfo(id).label, others: otherTypeNames(id) },
      ...(insideKnown(genVersion) ? wantsOf(id) : []).map((w) => ({ kind: /** @type {const} */ ('structure'), id, want: w.id, label: w.label, others: `${w.words} ${otherTypeNames(id)}` })),
    ]);
  const biomes = biomesFor(dim, genVersion).map((id) => ({
    kind: /** @type {const} */ ('biome'),
    id,
    label: biomeLabel(id),
    others: `${BIOMES()[id].other ?? ''} ${id.replaceAll('_', ' ')} ${t('bioma')}`,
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
  const markers = worldMarkers.filter((m) => m.dim === dim).map((m) => ({ id: m.id, label: markerName(m), x: m.x, z: m.z, marker: m }));
  return me?.dim === dim ? [{ id: ME_ID, label: t('Tú'), x: me.x, z: me.z }, ...markers] : markers;
}

/**
 * Desde dónde busca al abrirse: "Tú", si dijiste que estás en esta dimensión; si no, el centro
 * del mapa.
 * @param {import('./map-tools.mjs').Place|null} me
 * @param {'overworld'|'nether'|'end'} dim
 * @param {{ x: number, z: number }} center
 */
export function nearestStart(me, dim, center) {
  return me?.dim === dim ? { origin: { x: me.x, z: me.z }, originId: ME_ID } : { origin: center, originId: 'center' };
}

/**
 * Lo que hay que pedirle al motor, o null si falta elegir algo.
 * @param {NearestTool} tool
 * @param {{ world: { seed: string, genVersion: string }, dim: 'overworld'|'nether'|'end', marks?: Map<string, any>, orphanKeys?: Set<string> }} ctx
 * @returns {import('./nearest-search.mjs').SearchRequest|null}
 */
export function nearestRequest(tool, { world, dim, marks, orphanKeys }) {
  if (!tool.target || !tool.origin || !world) return null;
  const { kind, id, want } = tool.target;
  const base = { kind, id, world, dim, origin: tool.origin };
  if (kind === 'biome') return { ...base, y: biomeSearchY(id) };
  return want ? { ...base, want, extra: correctedPlaces(id, marks, orphanKeys) } : base;
}

/** Dónde predijo el motor las que corregiste: con eso se sabe qué tienen adentro. */
function correctedPlaces(type, marks, orphanKeys) {
  const out = [];
  for (const [key, m] of marks ?? []) {
    if (m.type === type && !orphanKeys?.has(key) && toItem(type, m.predX, m.predZ, m).moved) out.push({ x: m.predX, z: m.predZ });
  }
  return out.sort((a, b) => a.x - b.x || a.z - b.z);
}

/** Las estructuras que cuentan, según tus marcas. Las que están más lejos de lo ya visto esperan. */
function structureHits(search, { marks, orphanKeys, onlyUnchecked }) {
  const { id: type, origin, want } = search.request;
  const items = new Map();
  for (const p of search.structures) {
    const key = markKey(type, p.x, p.z);
    items.set(key, toItem(type, p.x, p.z, marks.get(key), false));
  }
  for (const [key, m] of marks) {
    // Con una condición solo cuentan las que se vieron por dentro.
    if (want || m.type !== type || items.has(key)) continue;
    const orphan = orphanKeys.has(key);
    // Una huérfana sin revisar es solo una predicción vieja: ahí no se sabe que haya algo.
    const item = toItem(type, m.predX, m.predZ, m, orphan);
    if (item.added || item.moved || (orphan && m.status !== 'unchecked')) items.set(key, item);
  }
  const hits = [];
  for (const item of items.values()) {
    if (item.status === 'missing' || item.status === 'hidden' || (onlyUnchecked && item.status !== 'unchecked')) continue;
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

/** "A 1,240 bloques hacia el noreste", o que ya estás ahí. */
export function travelText(travel) {
  if (!travel.distance || !travel.direction) return t('Justo en ese punto');
  return t('A {distance} {toward}', { distance: formatBlocks(travel.distance), toward: toward(travel.direction) });
}

/** Cuando no hay ninguno (o ninguno más) hasta el límite. */
export function nearestNoneText(tool, r) {
  const limit = formatBlocks(r.limit);
  if (tool.target.kind === 'structure' && tool.onlyUnchecked) {
    return r.hits.length ? t('No hay otro sin revisar a menos de {limit}.', { limit }) : t('No hay ninguno sin revisar a menos de {limit}.', { limit });
  }
  return r.hits.length ? t('No hay otro a menos de {limit}.', { limit }) : t('No hay ninguno a menos de {limit}.', { limit });
}

/**
 * Lo que conviene saber de un bioma encontrado: a qué altura se buscó y qué tan exacto es.
 * @param {NearestTarget} target
 * @param {NearestHit|null} hit
 * @returns {string[]}
 */
export function biomeNotes(target, hit) {
  if (target?.kind !== 'biome') return [];
  const b = BIOMES()[target.id];
  const notes = [];
  if (b?.caveY !== undefined) {
    notes.push(
      b.caveY === DEEP_DARK_Y
        ? t('Es un bioma de cueva: se busca en Y {y}, la altura de las ciudades antiguas. A otra altura puede haber uno más cerca.', { y: b.caveY })
        : t('Es un bioma de cueva: se busca en Y {y}, la altura donde más hay. A otra altura puede haber uno más cerca.', { y: b.caveY }),
    );
    if (hit && !hit.onMap) notes.push(t('En el mapa no se ve su color: el mapa muestra la altura Y 64.'));
  } else if (hit && !hit.onMap) {
    notes.push(t('Está en la superficie, pero el mapa muestra ahí la cueva que hay debajo (la altura Y 64).'));
  }
  if (hit && hit.distance > FINE_BLOCKS) notes.push(t('A más de {distance} se busca con menos detalle: puede faltar uno muy pequeño.', { distance: formatBlocks(FINE_BLOCKS) }));
  if (b?.note) notes.push(b.note);
  return notes;
}

/**
 * Lo que conviene saber al buscar con una condición: que sale del cálculo, y de cuántas no se supo. De
 * las mazmorras, con condición o sin ella, que son posibles.
 * @param {NearestTarget} target
 * @param {NearestSearch|null} search
 * @returns {string[]}
 */
export function wantNotes(target, search) {
  const dungeon = target?.kind === 'structure' && target.id === 'dungeon';
  if (!target?.want) return dungeon ? [dungeonNote()] : [];
  const notes = [dungeon ? dungeonNote() : t('Sale del cálculo, no de tu partida.')];
  if (search?.unknown) notes.push(tn(search.unknown, 'De {n} no se sabe qué hay adentro: no se cuenta.', 'De {n} no se sabe qué hay adentro: no se cuentan.'));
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
    shapes.push({ kind: 'point', id: 'hit', ...to, variant: 'hit', label: targetLabel({ ...tool.target, want: undefined }) });
  }
  if (!r?.hit || r.travel.distance) shapes.push({ kind: 'point', id: 'origin', ...tool.origin, variant: 'origin', label: t('Desde') });
  return shapes;
}

/**
 * El encontrado al centro, y el punto de partida a la vista si cabe. Nunca tan lejos que la
 * estructura quede junta con otra en un solo ícono o que su tipo ya no se dibuje.
 */
export function nearestFocus(tool, r) {
  if (!r?.hit) return null;
  const { x, z } = r.hit;
  const o = tool.origin;
  const maxBpp = tool.target.kind === 'structure' ? Math.min(GROUP_MIN_BPP, maxBppOf(tool.target.id)) : GROUP_MIN_BPP;
  return {
    key: `${tool.target.kind}|${tool.target.id}|${o.x},${o.z}|${x},${z}`,
    points: [{ x, z }, o, { x: 2 * x - o.x, z: 2 * z - o.z }],
    minBpp: Math.min(FOCUS_MIN_BPP, maxBpp),
    maxBpp,
  };
}

/** Resumen corto para el panel de abajo del teléfono. */
export function nearestSummary(tool, r) {
  if (tool.waiting === 'origin') return t('Lo más cercano: toca el punto de partida');
  if (!tool.target) return t('Lo más cercano: elige qué buscar');
  const name = targetLabel(tool.target);
  if (!tool.origin) return t('{name}: elige desde dónde buscar', { name });
  if (r?.hit) return r.travel.distance ? t('{name}: a {distance} {toward}', { name, distance: formatBlocks(r.travel.distance), toward: toward(r.travel.direction) }) : t('{name}: justo en ese punto', { name });
  if (r?.done) return t('{name}: no hay a menos de {limit}', { name, limit: formatBlocks(r.limit) });
  return t('{name}: buscando…', { name });
}
