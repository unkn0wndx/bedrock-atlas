// En la web los datos viven solo en el navegador, y la única copia de afuera es el archivo que uno exporta
// (ADR 0028). Aquí se recuerda cuándo se exportó cada mundo para volver a ofrecerlo si ya hay cambios.

import { isAnnotatedMark } from '../../../../core/worlds/atlas-file.mjs';
import { readStorage, writeStorage } from '../map/storage.js';

const COPIES_KEY = 'atlas.world-copies';
/** Con menos cambios que estos sin copia, el aviso solo estorba. */
const ENOUGH_CHANGES = 5;
/** Si contestó «Ahora no», cuánto se espera para volver a ofrecerlo (ms). */
const SNOOZE_MS = 7 * 24 * 60 * 60_000;

/** @typedef {{ copiedAt?: string, snoozedAt?: string }} CopyNote */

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

/**
 * ¿Ya vale la pena ofrecer una copia? Cuenta lo que se anotó o cambió después de la última.
 * @param {{ marks: any[], markers: any[], note: CopyNote, now?: Date }} state
 */
export function needsWorldCopy({ marks, markers, note, now = new Date() }) {
  if (note.snoozedAt && now.getTime() - Date.parse(note.snoozedAt) < SNOOZE_MS) return false;
  const changed = [...marks.filter(isAnnotatedMark), ...markers].filter((x) => !note.copiedAt || x.updatedAt > note.copiedAt);
  return changed.length >= ENOUGH_CHANGES;
}
