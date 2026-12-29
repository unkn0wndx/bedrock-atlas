// Cruce entre lo que predice el motor y lo que el usuario marcó.
//
// Una marca se identifica por (mundo, dimensión, tipo, x, z predichos). Dentro de
// una dimensión basta con (tipo, x, z): esa es la llave de estas funciones.
// Una marca cuya llave ya no coincide con ninguna predicción de la generación del
// mundo es "huérfana": no se borra nunca sola (AGENTS.md, regla 5).
// Una estructura que agregaste (`added`, ADR 0037) también es una marca, pero de algo que el motor
// no predijo: su llave es el lugar donde la pusiste y nunca es huérfana.

import { STRUCTURE_STATUS } from '../../../core/api/contract.mjs';
import { inRect } from './view.mjs';

/** Llave de una estructura dentro de una dimensión. */
export function markKey(type, x, z) {
  return `${type}|${x}|${z}`;
}

/**
 * @param {import('../../../core/api/contract.mjs').StructureMark[]} marks
 * @returns {Map<string, import('../../../core/api/contract.mjs').StructureMark>}
 */
export function indexMarks(marks) {
  const map = new Map();
  for (const m of marks ?? []) map.set(markKey(m.type, m.predX, m.predZ), m);
  return map;
}

/**
 * @typedef {object} StructureItem   Lo que se dibuja en el mapa y se muestra en el panel.
 * @property {string} key
 * @property {string} type
 * @property {number} predX
 * @property {number} predZ
 * @property {number} x               Donde se dibuja: la posición real, si la corregiste.
 * @property {number} z
 * @property {import('../../../core/api/contract.mjs').StructureStatus} status
 * @property {boolean} moved          Se sabe dónde está de verdad y no es donde se predijo (isMoved). No es un
 *   estado: una estructura movida puede estar encontrada o completada (ADR 0041).
 * @property {boolean} added          La agregaste tú: el motor no la encontró. Nunca va como `moved`
 *   ni como huérfana: su lugar es el que tú dijiste.
 * @property {boolean} hasPhotos      Le pusiste al menos una foto.
 * @property {boolean} orphan
 * @property {boolean} [predicted]   Se comprobó que el mapa la predice ahí. Sin esto puede ser
 *   huérfana aunque `orphan` sea false: el motor tarda en revisar las marcas.
 * @property {import('../../../core/api/contract.mjs').StructureMark|null} mark
 * @property {true} [ship]           Una ciudad del End con barco, según el cálculo.
 * @property {'zombie'|'skeleton'|'spider'} [mob]  De qué monstruo es una mazmorra, según el cálculo.
 */

const hasRealPlace = (mark) => Number.isFinite(mark?.realX) && Number.isFinite(mark?.realZ);

/** ¿La marca dice que está en otro lugar? Una que agregaste no: su lugar es el que tú dijiste. */
export const isMoved = (mark) => hasRealPlace(mark) && !mark.added && (mark.realX !== mark.predX || mark.realZ !== mark.predZ);

/** @returns {StructureItem} */
export function toItem(type, predX, predZ, mark, orphan = false) {
  const added = mark?.added === true;
  const moved = isMoved(mark);
  const useReal = moved || (added && hasRealPlace(mark));
  return {
    key: markKey(type, predX, predZ),
    type,
    predX,
    predZ,
    x: useReal ? mark.realX : predX,
    z: useReal ? mark.realZ : predZ,
    status: mark?.status ?? 'unchecked',
    moved,
    added,
    hasPhotos: Boolean(mark?.photos?.length),
    orphan: orphan && !added,
    mark: mark ?? null,
  };
}

/**
 * Junta predicciones y marcas en la lista de cosas a dibujar.
 * - Las predicciones salen si su tipo está en `predictedTypes`.
 * - Las marcas salen aunque su capa esté muy lejos para predecir (tipo en `markedTypes`),
 *   si están dentro de `rect`; las huérfanas también, marcadas como tales.
 * @param {{ predictions: {type: string, x: number, z: number, ship?: true, mob?: 'zombie'|'skeleton'|'spider'}[], marks: Map<string, any>,
 *   orphanKeys: Set<string>, predictedTypes: Set<string>, markedTypes: Set<string>,
 *   rect: import('./view.mjs').Rect }} args
 * @returns {StructureItem[]}
 */
export function buildItems({ predictions, marks, orphanKeys, predictedTypes, markedTypes, rect }) {
  const items = new Map();
  for (const p of predictions) {
    if (!predictedTypes.has(p.type)) continue;
    const key = markKey(p.type, p.x, p.z);
    if (items.has(key)) continue;
    const item = toItem(p.type, p.x, p.z, marks.get(key), false);
    if (p.ship) item.ship = true;
    if (p.mob) item.mob = p.mob;
    items.set(key, item);
  }
  for (const [key, m] of marks) {
    if (items.has(key)) continue;
    const orphan = orphanKeys.has(key);
    if (!orphan && !markedTypes.has(m.type)) continue;
    const item = toItem(m.type, m.predX, m.predZ, m, orphan);
    if (inRect(rect, item.x, item.z) || inRect(rect, item.predX, item.predZ)) items.set(key, item);
  }
  return [...items.values()];
}

/**
 * Progreso de la zona: cuántas estructuras del área ya revisaste.
 * Las huérfanas no cuentan (no son parte de la predicción actual), y las que ocultaste tampoco.
 * @param {StructureItem[]} items
 */
export function progressOf(items, rect) {
  const counts = { unchecked: 0, found: 0, completed: 0, missing: 0 };
  let total = 0;
  for (const it of items) {
    if (it.orphan || it.status === 'hidden') continue;
    if (!(it.added ? inRect(rect, it.x, it.z) : inRect(rect, it.predX, it.predZ))) continue;
    total++;
    counts[it.status] = (counts[it.status] ?? 0) + 1;
  }
  const checked = total - counts.unchecked;
  return { total, checked, counts, pct: total ? Math.round((checked / total) * 100) : 0 };
}

/** Marcas huérfanas de la dimensión, de la más reciente a la más vieja. */
export function orphanMarks(marks, orphanKeys) {
  const out = [];
  for (const [key, m] of marks) if (orphanKeys.has(key)) out.push(m);
  out.sort((a, b) => String(b.updatedAt ?? '').localeCompare(String(a.updatedAt ?? '')));
  return out;
}

/**
 * Lo que se manda a window.atlas.marks.set para guardar un cambio. Las fotos van solo si cambian.
 * La generación es la del mundo, salvo en una huérfana, que conserva la suya
 * (fue la versión con la que se hizo esa predicción). Mientras no se sabe si lo es, también.
 */
export function markPayload(item, patch, { dim, genVersion }) {
  const prev = item.mark ?? {};
  return {
    dim,
    type: item.type,
    predX: item.predX,
    predZ: item.predZ,
    status: prev.status ?? 'unchecked',
    realX: prev.realX ?? null,
    realY: prev.realY ?? null,
    realZ: prev.realZ ?? null,
    note: prev.note ?? null,
    genVersion: item.predicted ? genVersion : prev.genVersion ?? genVersion,
    ...patch,
  };
}

/** Texto para copiar: "x y z" listo para /tp. Sin Y conocida se usa "~". */
export function coordsText(x, y, z) {
  return `${x} ${y ?? '~'} ${z}`;
}

// --- Filtro por estado --------------------------------------------------------------

/** El estado de lo que no quieres ver: el único que arranca apagado en los filtros. */
const HIDDEN = 'hidden';

/**
 * Quita del mapa las estructuras cuyo estado está apagado en los filtros. Las huérfanas se ven
 * con cualquier filtro, porque el usuario tiene que decidir qué hacer con ellas (AGENTS.md, regla 5),
 * menos las que él mismo ocultó.
 * @param {Array<{status: string, orphan?: boolean}>} items
 * @param {Set<string>} hidden  estados apagados
 */
export function filterByStatus(items, hidden) {
  if (!hidden?.size) return items;
  return items.filter((it) => {
    const status = it.status ?? 'unchecked';
    return !hidden.has(status) || (Boolean(it.orphan) && status !== HIDDEN);
  });
}

/** Quita los marcadores que ocultaste, si "Oculto" está apagado en los filtros. */
export function filterHiddenMarkers(markers, hidden) {
  return hidden?.has(HIDDEN) ? markers.filter((m) => !m.hidden) : markers;
}

/** Apaga o prende un estado. Devuelve un Set nuevo. */
export function toggleStatus(hidden, status) {
  const next = new Set(hidden);
  if (next.has(status)) next.delete(status);
  else next.add(status);
  return next;
}

/** Estados apagados para ver solo las estructuras sin revisar. */
export function onlyUnchecked() {
  return new Set(STRUCTURE_STATUS.filter((s) => s !== 'unchecked'));
}

/** "Mostrar todas": prende todos los estados. "Oculto" se queda como estaba: se prende por separado. */
export function allStatuses(hidden) {
  return new Set(hidden.has(HIDDEN) ? [HIDDEN] : []);
}

/** ¿Falta algo por ver a causa del filtro? Que no se vea lo que ocultaste es lo normal: no cuenta. */
export function isStatusFiltered(hidden) {
  return [...hidden].some((s) => s !== HIDDEN);
}

/** Texto para localStorage. */
export function serializeHiddenStatuses(hidden) {
  return JSON.stringify({ hidden: STRUCTURE_STATUS.filter((s) => hidden.has(s)) });
}

/**
 * Lee los estados apagados que se guardaron. Antes de que existiera "Oculto" se guardaba solo la
 * lista: a esa se le agrega, igual que cuando no hay nada guardado (o es basura).
 */
export function parseHiddenStatuses(text) {
  let data = null;
  try {
    data = JSON.parse(text ?? 'null');
  } catch {
    data = null;
  }
  const known = (list) => list.filter((s) => STRUCTURE_STATUS.includes(s));
  if (Array.isArray(data?.hidden)) return new Set(known(data.hidden));
  return new Set([...(Array.isArray(data) ? known(data) : []), HIDDEN]);
}
