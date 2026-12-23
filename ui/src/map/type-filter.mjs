// Filtro por tipo de estructura y capas extra del mapa (marcadores, spawn, cuadrícula).
// Funciones puras, sin DOM ni React, para probarlas con node:test.
//
// - Lo que el usuario eligió se guarda como "elecciones": { village: false, mineshaft: true }.
//   Un tipo sin elección usa su valor por defecto (el de su capa en LAYER_GROUPS), así que un
//   tipo nuevo del motor sale prendido, salvo que caiga en una capa apagada por defecto.
// - Las poco confiables (geodas, lagos de lava, barrancos) siguen el ajuste showUnreliable:
//   se pueden prender en el mapa, pero esa elección no se guarda y se olvida cuando cambia el
//   ajuste (como hacía la capa "Poco confiables").
// - Cada tipo hereda el maxBpp de su capa: más alejado que eso no se piden sus predicciones.

import { LAYER_GROUPS, MARKER_CATEGORY_LABELS, UNLISTED_TYPES, groupOf, typeInfo } from './structure-types.mjs';

/** Llave de localStorage de las elecciones por tipo. */
export const TYPE_CHOICES_KEY = 'atlas.map.typeChoices';
/** Llave de localStorage de las capas extra. */
export const MAP_LAYERS_KEY = 'atlas.map.layers';

/** Capas extra y su valor si nunca se tocaron. */
export const DEFAULT_MAP_LAYERS = Object.freeze({ markers: true, spawn: true, grid: false });

const TYPE_NAME = /^[a-z0-9_]{1,64}$/;

export function isUnreliable(type) {
  return Boolean(groupOf(type).unreliable);
}

/** Si un tipo se ve cuando el usuario no eligió nada. */
export function defaultTypeOn(type, settings) {
  const g = groupOf(type);
  return g.unreliable ? Boolean(settings?.showUnreliable) : g.defaultOn;
}

export function isTypeOn(choices, type, settings) {
  const c = choices?.[type];
  return typeof c === 'boolean' ? c : defaultTypeOn(type, settings);
}

/** Tipos de la lista que se ven. */
export function enabledTypes(types, choices, settings) {
  return new Set(types.filter((t) => isTypeOn(choices, t, settings)));
}

/** Elecciones con un tipo prendido o apagado. Si queda igual que el valor por defecto, se quita. */
export function setType(choices, type, on, settings) {
  const next = { ...choices };
  if (on === defaultTypeOn(type, settings)) delete next[type];
  else next[type] = on;
  return next;
}

export function toggleType(choices, type, settings) {
  return setType(choices, type, !isTypeOn(choices, type, settings), settings);
}

/** "Mostrar todas": prende todos los tipos de la lista menos los poco confiables, que se prenden uno por uno. */
export function showAllTypes(choices, types, settings) {
  let next = choices;
  for (const t of types) if (!isUnreliable(t)) next = setType(next, t, true, settings);
  return next;
}

/** "Ocultar todas": apaga todos los tipos de la lista. */
export function hideAllTypes(choices, types, settings) {
  let next = choices;
  for (const t of types) next = setType(next, t, false, settings);
  return next;
}

/** Quita las elecciones de los poco confiables (al cambiar el ajuste y antes de guardar). */
export function withoutUnreliable(choices) {
  const entries = Object.entries(choices ?? {}).filter(([t]) => !isUnreliable(t));
  return entries.length === Object.keys(choices ?? {}).length ? choices : Object.fromEntries(entries);
}

/** Texto para localStorage. */
export function serializeTypeChoices(choices) {
  return JSON.stringify(withoutUnreliable(choices));
}

/** Lee las elecciones guardadas. Sin nada guardado (o con basura) quedan los valores por defecto. */
export function parseTypeChoices(text) {
  let data;
  try {
    data = JSON.parse(text ?? '{}');
  } catch {
    return {};
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
  const out = {};
  for (const [t, v] of Object.entries(data)) {
    if (TYPE_NAME.test(t) && typeof v === 'boolean' && !isUnreliable(t)) out[t] = v;
  }
  return out;
}

/** Lee las capas extra guardadas; lo que falte o no sea sí/no queda con su valor por defecto. */
export function parseMapLayers(text) {
  let data = null;
  try {
    data = JSON.parse(text ?? 'null');
  } catch {
    data = null;
  }
  const out = { ...DEFAULT_MAP_LAYERS };
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    for (const k of Object.keys(DEFAULT_MAP_LAYERS)) if (typeof data[k] === 'boolean') out[k] = data[k];
  }
  return out;
}

/**
 * Tipos que hay que dibujar a este acercamiento.
 * @param {string[]} types     los tipos de la dimensión
 * @param {Set<string>} enabled los que el usuario quiere ver
 * @returns {{ predicted: Set<string>, marked: Set<string>, farTypes: Set<string>, tooFar: boolean }}
 *   predicted: se piden al motor; marked: se dibujan si ya tienen una marca tuya (a cualquier
 *   acercamiento); farTypes: prendidos pero ocultos por estar muy lejos.
 */
export function activeTypesFor(types, enabled, bpp) {
  const predicted = new Set();
  const marked = new Set();
  const farTypes = new Set();
  for (const t of types) {
    if (!enabled.has(t)) continue;
    marked.add(t);
    if (bpp <= groupOf(t).maxBpp) predicted.add(t);
    else farTypes.add(t);
  }
  // Los que no salen en los filtros no se pueden apagar: tus marcas de esos tipos se ven siempre.
  for (const t of UNLISTED_TYPES) marked.add(t);
  return { predicted, marked, farTypes, tooFar: farTypes.size > 0 };
}

/** Las ciudades del End no aparecen más cerca del centro que esto. */
const END_EMPTY_RADIUS = 1000;

/**
 * Qué hacer cuando no hay ninguna estructura a la vista (en el End pasa siempre al entrar).
 * @param {{ dim: string, bpp: number, center: { x: number, z: number } }} view
 */
export function emptyViewHint({ dim, bpp, center }) {
  // Al alejarse mucho más que esto, las estructuras se dejan de pedir (maxBpp de su capa).
  const what = bpp <= 4 ? 'aléjate o muévete' : 'muévete';
  if (dim === 'end' && Math.hypot(center.x, center.z) < END_EMPTY_RADIUS) return `Las ciudades del End están a más de 1,000 bloques del centro: ${what}`;
  return `No hay estructuras a la vista: ${what}`;
}

/**
 * Secciones del panel de filtros: las estructuras comunes juntas (en el orden de sus capas),
 * después las numerosas y al final las poco confiables.
 * @param {string[]} types
 * @returns {{ id: string, label: string, hint?: string, unreliable?: boolean, types: string[] }[]}
 */
export function filterSections(types) {
  const here = new Set(types);
  const ordered = LAYER_GROUPS.flatMap((g) => g.types).filter((t) => here.has(t));
  for (const t of types) if (!ordered.includes(t)) ordered.push(t); // tipos nuevos del motor
  const common = ordered.filter((t) => groupOf(t).defaultOn);
  const numerous = ordered.filter((t) => !groupOf(t).defaultOn && !groupOf(t).unreliable);
  const unreliable = ordered.filter((t) => groupOf(t).unreliable);
  const out = [];
  if (common.length) out.push({ id: 'common', label: 'Estructuras', types: common });
  if (numerous.length) out.push({ id: 'numerous', label: 'Minas y tesoros', hint: 'Son muchas: se ven solo de cerca.', types: numerous });
  if (unreliable.length) {
    out.push({
      id: 'unreliable',
      label: 'Poco confiables',
      hint: 'El motor las calcula, pero a veces no coinciden con el juego.',
      unreliable: true,
      types: unreliable,
    });
  }
  return out;
}

/** Cuántos tipos se ven de los que hay en la dimensión. */
export function filterSummary(types, enabled) {
  return { shown: types.filter((t) => enabled.has(t)).length, total: types.length };
}

/**
 * Estructuras de la zona por tipo, de la más numerosa a la menos (empates por nombre).
 * @param {{ type: string }[]} items
 * @returns {{ type: string, label: string, count: number }[]}
 */
export function countByType(items) {
  const counts = new Map();
  for (const it of items) counts.set(it.type, (counts.get(it.type) ?? 0) + 1);
  return [...counts]
    .map(([type, count]) => ({ type, label: typeInfo(type).label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'es'));
}

/**
 * Marcadores de la zona por categoría, en el orden de MARKER_CATEGORY_LABELS.
 * @param {{ category: string }[]} markers
 * @returns {{ category: string, label: string, count: number }[]}
 */
export function countByCategory(markers) {
  const counts = new Map();
  for (const m of markers) counts.set(m.category, (counts.get(m.category) ?? 0) + 1);
  const order = Object.keys(MARKER_CATEGORY_LABELS);
  return [...counts]
    .map(([category, count]) => ({ category, label: MARKER_CATEGORY_LABELS[category] ?? category, count }))
    .sort((a, b) => (order.indexOf(a.category) + 1 || 99) - (order.indexOf(b.category) + 1 || 99));
}
