// Cuándo toca un respaldo automático. Se evalúa al cerrar la app y, por si no se pudo cerrar
// bien (Windows se apagó con la app abierta), también al abrirla y cada cierto tiempo.

import { isOwnBackup } from './naming.mjs';

const HOUR = 60 * 60 * 1000;

/**
 * Edad mínima del último respaldo automático para hacer otro. Un poco menos de un
 * día (o una semana) para que quien cierra la app cada noche a horas distintas no
 * se salte días.
 */
export const AUTO_BACKUP_MIN_AGE_MS = Object.freeze({
  'daily-on-close': 20 * HOUR,
  weekly: 7 * 24 * HOUR - 4 * HOUR,
});

/** Con "cada vez que cambie algo", lo menos que se espera entre dos respaldos con la app abierta. */
export const ON_CHANGE_BACKGROUND_MIN_AGE_MS = 4 * HOUR;

/**
 * Fecha del último respaldo automático de este dispositivo. No cuentan los de otros (cada uno
 * lleva su cuenta) ni los que dicen ser del futuro: si el reloj estuvo adelantado una vez, esa
 * fecha dejaría a la app sin automáticos hasta que llegara.
 * @param {{ kind: string, createdAt: string|Date, device?: { tag: string }|null }[]} backups
 * @param {{ deviceId: string, now: Date }} options
 * @returns {Date|null}
 */
export function lastAutoBackupAt(backups, { deviceId, now }) {
  let last = null;
  for (const b of backups) {
    if (b.kind !== 'auto' || !isOwnBackup(b, deviceId)) continue;
    const at = new Date(b.createdAt).getTime();
    if (at <= now.getTime() && (last === null || at > last)) last = at;
  }
  return last === null ? null : new Date(last);
}

const isOlderThan = (at, minAge, now) => {
  if (at == null) return true;
  const time = new Date(at).getTime();
  return Number.isNaN(time) || now.getTime() - time >= minAge;
};

/**
 * ¿Toca al cerrar la app?
 * @param {{
 *   schedule: import('../api/contract.mjs').Settings['backupSchedule'],
 *   now: Date,
 *   lastAutoAt: Date|string|null,        último respaldo automático de este dispositivo en la carpeta actual
 *   changedSinceLastBackup: boolean,     hubo cambios desde el último respaldo (de cualquier tipo)
 * }} input
 */
export function shouldAutoBackup({ schedule, now, lastAutoAt, changedSinceLastBackup }) {
  if (schedule === 'manual') return false;
  if (schedule === 'on-change') return !!changedSinceLastBackup;
  const minAge = AUTO_BACKUP_MIN_AGE_MS[schedule];
  if (minAge == null) return false;
  return isOlderThan(lastAutoAt, minAge, now);
}

/**
 * ¿Toca con la app abierta (al abrirla o cada cierto tiempo)? Igual que al cerrar, pero solo si
 * hay algo que el último respaldo no tiene: después de un cierre normal, abrir la app no respalda.
 * @param {Parameters<typeof shouldAutoBackup>[0]} input
 */
export function shouldAutoBackupWhileOpen(input) {
  if (!input.changedSinceLastBackup || !shouldAutoBackup(input)) return false;
  return input.schedule !== 'on-change' || isOlderThan(input.lastAutoAt, ON_CHANGE_BACKGROUND_MIN_AGE_MS, input.now);
}
