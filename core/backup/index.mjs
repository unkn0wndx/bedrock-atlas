// Lógica de respaldos que no depende de la plataforma: nombres, rotación,
// cuándo toca uno automático y resumen de su contenido. Copiar archivos es trabajo
// de la plataforma (platform/desktop/backups.mjs).

export { BACKUP_EXTENSION, backupDeviceTag, compareNewestFirst, formatBackupName, isOwnBackup, parseBackupName } from './naming.mjs';
export { ROTATING_KINDS, backupsToRotate } from './rotation.mjs';
export {
  AUTO_BACKUP_MIN_AGE_MS,
  ON_CHANGE_BACKGROUND_MIN_AGE_MS,
  lastAutoBackupAt,
  shouldAutoBackup,
  shouldAutoBackupWhileOpen,
} from './schedule.mjs';
export { isEmptySummary, readBackupSummary } from './summary.mjs';
