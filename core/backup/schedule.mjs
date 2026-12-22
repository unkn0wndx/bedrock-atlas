// Cuándo toca un respaldo automático. Se evalúa al cerrar la app.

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

/**
 * @param {{
 *   schedule: import('../api/contract.mjs').Settings['backupSchedule'],
 *   now: Date,
 *   lastAutoAt: Date|string|null,        último respaldo automático en la carpeta actual
 *   changedSinceLastBackup: boolean,     hubo cambios desde el último respaldo (de cualquier tipo)
 * }} input
 */
export function shouldAutoBackup({ schedule, now, lastAutoAt, changedSinceLastBackup }) {
  if (schedule === 'manual') return false;
  if (schedule === 'on-change') return !!changedSinceLastBackup;
  const minAge = AUTO_BACKUP_MIN_AGE_MS[schedule];
  if (minAge == null) return false;
  if (lastAutoAt == null) return true;
  const last = new Date(lastAutoAt).getTime();
  if (Number.isNaN(last)) return true;
  return now.getTime() - last >= minAge;
}
