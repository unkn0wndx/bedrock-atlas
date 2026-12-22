// Cruce entre lo que predice el motor y lo que el usuario marcó.
//
// Una marca se identifica por (mundo, dimensión, tipo, x, z predichos). Dentro de
// una dimensión basta con (tipo, x, z): esa es la llave de estas funciones.
// Una marca cuya llave ya no coincide con ninguna predicción de la generación del
// mundo es "huérfana": no se borra nunca sola (AGENTS.md, regla 5).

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
 * @property {number} x               Donde se dibuja: la posición real si está movida.
 * @property {number} z
 * @property {import('../../../core/api/contract.mjs').StructureStatus} status
 * @property {boolean} moved
 * @property {boolean} orphan
 * @property {import('../../../core/api/contract.mjs').StructureMark|null} mark
 */

/** @returns {StructureItem} */
export function toItem(type, predX, predZ, mark, orphan = false) {
  const status = mark?.status ?? 'unchecked';
  const moved = status === 'moved' && Number.isFinite(mark?.realX) && Number.isFinite(mark?.realZ);
  return {
    key: markKey(type, predX, predZ),
    type,
    predX,
    predZ,
    x: moved ? mark.realX : predX,
    z: moved ? mark.realZ : predZ,
    status,
    moved,
    orphan,
    mark: mark ?? null,
  };
}

/**
 * Junta predicciones y marcas en la lista de cosas a dibujar.
 * - Las predicciones salen si su tipo está en `predictedTypes`.
 * - Las marcas salen aunque su capa esté muy lejos para predecir (tipo en `markedTypes`),
 *   si están dentro de `rect`; las huérfanas también, marcadas como tales.
 * @param {{ predictions: {type: string, x: number, z: number}[], marks: Map<string, any>,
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
    items.set(key, toItem(p.type, p.x, p.z, marks.get(key), false));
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
 * Progreso de la zona: cuántas estructuras predichas del área ya revisaste.
 * Las huérfanas no cuentan (no son parte de la predicción actual).
 * @param {StructureItem[]} items
 */
export function progressOf(items, rect) {
  const counts = { unchecked: 0, found: 0, completed: 0, missing: 0, moved: 0 };
  let total = 0;
  for (const it of items) {
    if (it.orphan || !inRect(rect, it.predX, it.predZ)) continue;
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
 * Lo que se manda a window.atlas.marks.set para guardar un cambio.
 * La generación es la del mundo, salvo en una huérfana, que conserva la suya
 * (fue la versión con la que se hizo esa predicción).
 */
export function markPayload(item, patch, { dim, genVersion }) {
  const prev = item.mark ?? {};
  const next = {
    dim,
    type: item.type,
    predX: item.predX,
    predZ: item.predZ,
    status: prev.status ?? 'unchecked',
    realX: prev.realX ?? null,
    realY: prev.realY ?? null,
    realZ: prev.realZ ?? null,
    note: prev.note ?? null,
    genVersion: item.orphan && prev.genVersion ? prev.genVersion : genVersion,
    ...patch,
  };
  // Al pasar a "Movida" sin coordenadas, se parte de la posición predicha (como en el diseño).
  if (next.status === 'moved') {
    if (next.realX == null) next.realX = item.predX;
    if (next.realZ == null) next.realZ = item.predZ;
  }
  return next;
}

/** Texto para copiar: "x y z" listo para /tp. Sin Y conocida se usa "~". */
export function coordsText(x, y, z) {
  return `${x} ${y ?? '~'} ${z}`;
}

/** Convierte lo que se escribió en un campo de coordenada. Vacío → null; inválido → NaN. */
export function parseCoord(text) {
  const s = String(text ?? '').trim();
  if (s === '') return null;
  if (!/^[-+]?\d+$/.test(s)) return NaN;
  const n = Number(s);
  return Math.abs(n) <= 30_000_000 ? n : NaN;
}
