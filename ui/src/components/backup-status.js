// Lo que dice la pantalla de Respaldos: cómo salió el último, cuántos hay y cuáles no se pueden leer.
// Sin DOM, para probarlo.

import { backupContents, formatDateTime } from './format.js';
import { t, tn } from '../../../core/i18n/index.mjs';

/** @typedef {import('../../../core/api/contract.mjs').Backup} Backup */
/** @typedef {import('../../../core/api/contract.mjs').BackupStatus} BackupStatus */

/** Cuánto tiempo se dice «Hace un momento». */
const RECENT_MS = 60_000;

/**
 * La tarjeta «Último respaldo».
 * @param {BackupStatus|null} status
 * @param {Backup[]|null} list
 * @param {Date} [now]
 * @returns {{ state: 'none'|'ok'|'warn'|'error', headline: string, notes: string[] }}
 */
export function describeLastBackup(status, list, now = new Date()) {
  if (!status) return { state: 'none', headline: '…', notes: [] };
  const { lastBackupAt } = status;
  const lastGood = lastBackupAt ? [t('El último que se guardó bien: {when}.', { when: formatDateTime(lastBackupAt) })] : [];
  // El porqué y qué hacer van en el aviso de arriba.
  if (status.folderMissing) return { state: 'error', headline: t('No está la carpeta'), notes: lastGood };
  if (status.lastResult === 'error') {
    return { state: 'error', headline: t('Falló'), notes: [status.lastError ?? t('El último respaldo no se pudo completar.'), ...lastGood] };
  }
  if (!lastBackupAt) return { state: 'none', headline: t('Todavía no hay'), notes: [t('Haz el primero con «Respaldar ahora».')] };

  const headline = now.getTime() - Date.parse(lastBackupAt) < RECENT_MS ? t('Hace un momento') : formatDateTime(lastBackupAt);
  const latest = list?.find((b) => b.device?.own && b.createdAt === lastBackupAt);
  // Se guardó bien, pero el archivo ya no sirve: decir «Correcto» daría una confianza falsa.
  if (latest?.problem) return { state: 'warn', headline, notes: [latest.problem, t('Haz otro con «Respaldar ahora».')] };
  return { state: 'ok', headline, notes: [latest ? `${t('Correcto')} · ${backupContents(latest.summary)}` : t('Correcto')] };
}

/**
 * "12 copias · 2 no se pueden leer · 5 de 30 automáticas de esta PC": solo esas se borran solas. Las
 * que no se leen también ocupan lugar entre las automáticas.
 * @param {Backup[]} list
 * @param {number} keep
 */
export function historyNote(list, keep) {
  const own = list.filter((b) => b.kind === 'auto' && b.device?.own).length;
  const unreadable = list.filter((b) => b.problem).length;
  return [
    tn(list.length, '{n} copia', '{n} copias'),
    unreadable > 0 && tn(unreadable, '{n} no se puede leer', '{n} no se pueden leer'),
    t('{own} de {keep} automáticas de esta PC', { own, keep }),
  ]
    .filter(Boolean)
    .join(' · ');
}
