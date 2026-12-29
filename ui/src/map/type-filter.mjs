// Filtro por tipo de estructura y capas extra del mapa (marcadores, spawn, cuadrícula).
// Funciones puras, sin DOM ni React, para probarlas con node:test.
//
// - Lo que el usuario eligió se guarda como "elecciones": { village: false, mineshaft: true }.
//   Un tipo sin elección usa su valor por defecto (el de su capa en LAYER_GROUPS), así que un
//   tipo nuevo del motor sale prendido, salvo que caiga en una capa apagada por defecto.
// - Las poco confiables (geodas, lagos de lava, barrancos) siguen el ajuste showUnreliable:
//   se pueden prender en el mapa, pero esa elección no se guarda y se olvida cuando cambia el
//   ajuste (como hacía la capa "Poco confiables").
// - De lejos, los tipos que más hay se dejan de pedir (structure-density.mjs).

import { typesThatFit } from './structure-density.mjs';
import { LAYER_GROUPS, MARKER_CATEGORY_LABELS, UNLISTED_TYPES, groupOf, isListedType, typeInfo } from './structure-types.mjs';
import { compareText, formatNumber, t } from '../../../core/i18n/index.mjs';

/** Llave de localStorage de las elecciones por tipo. */
export const TYPE_CHOICES_KEY = 'atlas.map.typeChoices';
/** Llave de localStorage de las capas extra. */
export const MAP_LAYERS_KEY = 'atlas.map.layers';

/** Capas extra y su valor si nunca se tocaron. `mine`: las estructuras con una marca tuya, aunque su tipo esté apagado. */
export const DEFAULT_MAP_LAYERS = Object.freeze({ markers: true, mine: false, spawn: true, grid: false });

const TYPE_NAME = /^[a-z0-9_]{1,64}$/;

export function isUnreliable(type) {
  return Boolean(groupOf(type).unreliable);
}

/** Si un tipo se ve cuando el usuario no eligió nada. De los que el motor no calcula solo hay los que marcaste: se ven. */
export function defaultTypeOn(type, settings) {
  if (!isListedType(type)) return true;
  const g = groupOf(type);
  return g.unreliable ? Boolean(settings?.showUnreliable) : g.defaultOn;
}

export function isTypeOn(choices, type, settings) {
  const c = choices?.[type];
  return typeof c === 'boolean' ? c : defaultTypeOn(type, settings);
}

/**
 * Las mazmorras empiezan apagadas porque calcularlas tarda, pero las que marcaste o agregaste se ven
 * mientras no apagues su tipo: antes de que el motor las calculara (ADR 0043) no había que prenderlas.
 */
const KEEPS_MARKS = 'dungeon';

/** Los tipos que nadie ha apagado y de los que se ven tus marcas aunque empiecen apagados. */
export const keptTypes = (choices) => (choices?.[KEEPS_MARKS] === false ? [] : [KEEPS_MARKS]);

/** Elecciones con un tipo prendido o apagado. Si queda igual que el valor por defecto, se quita, menos donde apagarlo dice algo más (keptTypes). */
export function setType(choices, type, on, settings) {
  const next = { ...choices };
  if (on === defaultTypeOn(type, settings) && type !== KEEPS_MARKS) delete next[type];
  else next[type] = on;
  return next;
}

export function toggleType(choices, type, settings) {
  return setType(choices, type, !isTypeOn(choices, type, settings), settings);
}

/** "Mostrar todas": prende todos los tipos de la lista menos los poco confiables, que se prenden uno por uno. */
export function showAllTypes(choices, types, settings) {
  let next = choices;
  for (const type of types) if (!isUnreliable(type)) next = setType(next, type, true, settings);
  return next;
}

/** "Ocultar todas": apaga todos los tipos de la lista. */
export function hideAllTypes(choices, types, settings) {
  let next = choices;
  for (const type of types) next = setType(next, type, false, settings);
  return next;
}

/** Quita las elecciones de los poco confiables (al cambiar el ajuste y antes de guardar). */
export function withoutUnreliable(choices) {
  const entries = Object.entries(choices ?? {}).filter(([type]) => !isUnreliable(type));
  return entries.length === Object.keys(choices ?? {}).length ? choices : Object.fromEntries(entries);
}

/** Texto para localStorage. */
export function serializeTypeChoices(choices) {
  return JSON.stringify(withoutUnreliable(choices));
}

/** De algo que se guardó, solo las elecciones que se entienden. @returns {Record<string, boolean>} */
export function readChoices(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
  return Object.fromEntries(Object.entries(data).filter(([type, v]) => TYPE_NAME.test(type) && typeof v === 'boolean'));
}

/** Lee las elecciones guardadas. Sin nada guardado (o con basura) quedan los valores por defecto. */
export function parseTypeChoices(text) {
  try {
    return withoutUnreliable(readChoices(JSON.parse(text ?? '{}')));
  } catch {
    return {};
  }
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
 * @param {number} bpp
 * @param {boolean} [mine]  «Mis estructuras»: también las que ya marcaste de los apagados
 * @param {string[]} [kept]  keptTypes(): de estos se ven las que marcaste aunque estén apagados
 * @returns {{ predicted: Set<string>, marked: Set<string>, farTypes: Set<string>, tooFar: boolean }}
 *   predicted: se piden al motor; marked: se dibujan si ya tienen una marca tuya (a cualquier
 *   acercamiento); farTypes: prendidos pero ocultos por estar muy lejos.
 */
export function activeTypesFor(types, enabled, bpp, mine = false, kept = []) {
  const predicted = new Set();
  const marked = new Set(mine ? types : kept);
  const farTypes = new Set();
  const on = types.filter((type) => enabled.has(type));
  const fit = typesThatFit(on, bpp);
  for (const type of on) {
    marked.add(type);
    if (fit.has(type) || !isListedType(type)) predicted.add(type);
    else farTypes.add(type);
  }
  // Los que no salen en los filtros no se pueden apagar: si hay una marca suya, se ve.
  for (const type of UNLISTED_TYPES) if (!types.includes(type)) marked.add(type);
  return { predicted, marked, farTypes, tooFar: farTypes.size > 0 };
}

/** Las ciudades del End no aparecen más cerca del centro que esto. */
const END_EMPTY_RADIUS = 1000;

/**
 * Qué hacer cuando no hay ninguna estructura a la vista (en el End pasa siempre al entrar).
 * @param {{ dim: string, bpp: number, center: { x: number, z: number } }} view
 * @returns {{ text: string, find: string|null }}  find: el tipo del que conviene buscar el más cercano
 */
export function emptyViewHint({ dim, bpp, center }) {
  // Al alejarse más que esto se empiezan a ocultar las que más hay (typesThatFit).
  const near = bpp <= 4;
  if (dim === 'end' && Math.hypot(center.x, center.z) < END_EMPTY_RADIUS) {
    const blocks = formatNumber(END_EMPTY_RADIUS);
    const text = near
      ? t('Las ciudades del End están a más de {blocks} bloques del centro: aléjate o muévete', { blocks })
      : t('Las ciudades del End están a más de {blocks} bloques del centro: muévete', { blocks });
    return { text, find: 'end_city' };
  }
  return { text: near ? t('No hay estructuras a la vista: aléjate o muévete') : t('No hay estructuras a la vista: muévete'), find: null };
}

/**
 * Secciones del panel de filtros: las estructuras comunes juntas (en el orden de sus capas),
 * después las numerosas y al final las poco confiables.
 * @param {string[]} types
 * @returns {{ id: string, label: string, hint?: string, unreliable?: boolean, types: string[] }[]}
 */
export function filterSections(types) {
  const here = new Set(types);
  const ordered = LAYER_GROUPS().flatMap((g) => g.types).filter((type) => here.has(type));
  for (const type of types) if (!ordered.includes(type)) ordered.push(type); // tipos nuevos del motor
  const common = ordered.filter((type) => groupOf(type).defaultOn);
  const numerous = ordered.filter((type) => !groupOf(type).defaultOn && !groupOf(type).unreliable);
  const unreliable = ordered.filter((type) => groupOf(type).unreliable);
  const out = [];
  if (common.length) out.push({ id: 'common', label: t('Estructuras'), types: common });
  if (numerous.length) out.push({ id: 'numerous', label: t('Minas y tesoros'), hint: t('Son muchas: se ven solo de cerca.'), types: numerous });
  if (unreliable.length) {
    out.push({
      id: 'unreliable',
      label: t('Poco confiables'),
      hint: t('El motor las calcula, pero a veces no coinciden con el juego.'),
      unreliable: true,
      types: unreliable,
    });
  }
  return out;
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
    .sort((a, b) => b.count - a.count || compareText(a.label, b.label));
}

/**
 * Marcadores de la zona por categoría, en el orden de MARKER_CATEGORY_LABELS.
 * @param {{ category: string }[]} markers
 * @returns {{ category: string, label: string, count: number }[]}
 */
export function countByCategory(markers) {
  const counts = new Map();
  for (const m of markers) counts.set(m.category, (counts.get(m.category) ?? 0) + 1);
  const order = Object.keys(MARKER_CATEGORY_LABELS());
  return [...counts]
    .map(([category, count]) => ({ category, label: MARKER_CATEGORY_LABELS()[category] ?? category, count }))
    .sort((a, b) => (order.indexOf(a.category) + 1 || 99) - (order.indexOf(b.category) + 1 || 99));
}
