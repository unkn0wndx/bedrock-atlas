// Rotación: cada dispositivo borra solo sus propios respaldos automáticos viejos (ADR 0015).
// Manuales, los de antes de restaurar, migrar, borrar un mundo, etc. y todo lo que es de otro
// dispositivo (o de una versión vieja, que no decía de quién era) se quedan hasta que el
// usuario los borre.

import { compareNewestFirst, isOwnBackup } from './naming.mjs';

export const ROTATING_KINDS = Object.freeze(['auto']);

/**
 * Qué respaldos sobran.
 * @param {{ id: string, kind: string, createdAt: string|Date, seq?: number, device?: { tag: string }|null }[]} backups
 * @param {number} keep cuántos automáticos conserva cada dispositivo
 * @param {string} deviceId id de este dispositivo
 * @returns {string[]} ids a borrar, del más nuevo al más viejo
 */
export function backupsToRotate(backups, keep, deviceId) {
  const n = Number.isSafeInteger(keep) && keep > 0 ? keep : 1; // nunca se borra el último
  return backups
    .filter((b) => ROTATING_KINDS.includes(b.kind) && isOwnBackup(b, deviceId))
    .sort(compareNewestFirst)
    .slice(n)
    .map((b) => b.id);
}
