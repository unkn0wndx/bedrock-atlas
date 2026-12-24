// En la web los datos viven solo en el navegador, y la única copia de afuera es el archivo que uno exporta
// (ADR 0028). Aquí se recuerda qué llevaba la última copia de cada mundo para volver a ofrecerla si ya hay
// cambios. Se compara contenido y no fechas: lo que llega al unir un archivo trae la suya, que puede ser
// vieja o del futuro, y lo borrado no deja ninguna.

import { isAnnotatedMark } from '../../../../core/worlds/atlas-file.mjs';
import { readStorage, writeStorage } from '../map/storage.js';

const COPIES_KEY = 'atlas.world-copies';
/** Con menos cambios que estos sin copia, el aviso solo estorba. */
const ENOUGH_CHANGES = 5;
/** Si contestó «Ahora no», cuánto se espera para volver a ofrecerlo (ms). */
const SNOOZE_MS = 7 * 24 * 60 * 60_000;

/** @typedef {{ copied?: Record<string, string>, snoozedAt?: string }} CopyNote  copied: lo que da worldPrint() */

/** @returns {Record<string, CopyNote>} */
function readAll() {
  try {
    return JSON.parse(readStorage(COPIES_KEY) ?? '{}') ?? {};
  } catch {
    return {};
  }
}

/** @returns {CopyNote} */
export const copyNoteOf = (worldId) => readAll()[worldId] ?? {};

/** @param {CopyNote} note */
export function saveCopyNote(worldId, note) {
  writeStorage(COPIES_KEY, JSON.stringify({ ...readAll(), [worldId]: { ...copyNoteOf(worldId), ...note } }));
}

/** Un número corto para un texto (FNV-1a): en localStorage no cabe todo lo anotado. */
function short(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return (hash >>> 0).toString(36);
}

/**
 * Qué hay anotado en un mundo y en qué versión está cada cosa.
 * @param {{ marks: any[], markers: any[] }} notes  de todas las dimensiones
 * @returns {Record<string, string>}
 */
export function worldPrint({ marks, markers }) {
  const print = {};
  for (const m of marks) if (isAnnotatedMark(m)) print[short(`${m.dim}|${m.type}|${m.predX}|${m.predZ}`)] = short(m.updatedAt);
  for (const m of markers) print[short(m.id)] = short(m.updatedAt);
  return print;
}

/**
 * ¿Ya vale la pena ofrecer una copia? Cuenta lo que se agregó, cambió o borró desde la última.
 * @param {{ marks: any[], markers: any[], note: CopyNote, now?: Date }} state
 */
export function needsWorldCopy({ marks, markers, note, now = new Date() }) {
  if (note.snoozedAt && now.getTime() - Date.parse(note.snoozedAt) < SNOOZE_MS) return false;
  const before = note.copied ?? {};
  const print = worldPrint({ marks, markers });
  const changed = Object.keys({ ...before, ...print }).filter((key) => before[key] !== print[key]);
  return changed.length >= ENOUGH_CHANGES;
}
