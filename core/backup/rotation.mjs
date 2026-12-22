// Rotación: solo los respaldos automáticos se borran solos. Manuales, los de antes
// de restaurar, de migrar o de cambiar la generación se quedan hasta que el usuario los borre.

import { compareNewestFirst } from './naming.mjs';

export const ROTATING_KINDS = Object.freeze(['auto']);

/**
 * Qué respaldos sobran.
 * @param {{ id: string, kind: string, createdAt: string|Date, seq?: number }[]} backups
 * @param {number} keep cuántos automáticos se conservan
 * @returns {string[]} ids a borrar, del más nuevo al más viejo
 */
export function backupsToRotate(backups, keep) {
  const n = Number.isSafeInteger(keep) && keep > 0 ? keep : 1; // nunca se borra el último
  return backups
    .filter((b) => ROTATING_KINDS.includes(b.kind))
    .sort(compareNewestFirst)
    .slice(n)
    .map((b) => b.id);
}
