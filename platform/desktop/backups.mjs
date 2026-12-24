// Archivos de respaldo en disco. Un respaldo es una copia de atlas.db hecha con la
// API de respaldo en línea de SQLite (consistente aunque la base esté abierta) y
// guardada como un solo archivo .db en modo de diario DELETE (sin -wal ni -shm).

import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync, backup } from 'node:sqlite';
import { formatBackupName, isOwnBackup, parseBackupName } from '../../core/backup/index.mjs';
import { DamagedDatabaseError, isIntact, removeSidecarFiles } from './database.mjs';
import { t } from '../../core/i18n/index.mjs';

/**
 * Carpeta de los respaldos dentro de "Bedrock Atlas". Se llama igual en todos los idiomas: si
 * cambiara con el idioma, los respaldos que ya hay dejarían de aparecer.
 */
export const BACKUPS_DIR = 'Respaldos'; // i18n: no se ve

/** Un respaldo a medias (.tmp) más viejo que esto ya nadie lo está escribiendo. */
const STALE_TMP_MS = 24 * 60 * 60 * 1000;

/**
 * Carpeta por defecto: `OneDrive\Bedrock Atlas\Respaldos` si hay OneDrive, si no
 * `Documentos\Bedrock Atlas\Respaldos`. Las rutas salen del entorno que se pasa (para probar).
 */
export function defaultBackupFolder(env = process.env) {
  const oneDrive = env.OneDrive || env.ONEDRIVE || env.OneDriveConsumer || env.OneDriveCommercial;
  if (oneDrive) return join(oneDrive, 'Bedrock Atlas', BACKUPS_DIR);
  const home = env.USERPROFILE || env.HOME || homedir();
  return join(home, 'Documents', 'Bedrock Atlas', BACKUPS_DIR); // i18n: no se ve
}

/**
 * Copia la base abierta `db` a un respaldo nuevo en `folder`.
 * Escribe primero `<nombre>.tmp` y lo renombra al final: un respaldo a medias nunca
 * aparece en la lista. Crea la carpeta si no está: quien llama ya revisó que no sea una que se movió.
 * @param {DatabaseSync} db
 * @param {string} folder
 * @param {import('../../core/api/contract.mjs').Backup['kind']} kind
 * @param {Date} date
 * @param {{ id: string, name: string }|null} [device] este dispositivo; va en el nombre del archivo
 * @returns {Promise<BackupFile>}
 */
export async function writeBackup(db, folder, kind, date, device = null) {
  mkdirSync(folder, { recursive: true });
  let seq = 1;
  let id = formatBackupName(date, kind, seq, device);
  while (existsSync(join(folder, id))) id = formatBackupName(date, kind, ++seq, device);

  const path = join(folder, id);
  const tmp = `${path}.tmp`;
  const cleanup = () => {
    rmSync(tmp, { force: true });
    removeSidecarFiles(tmp);
  };
  cleanup();
  try {
    await backup(db, tmp);
    const copy = new DatabaseSync(tmp);
    try {
      copy.exec('PRAGMA journal_mode = DELETE'); // un solo archivo, sin -wal
      if (!isIntact(copy)) {
        // ¿Falló la copia (el disco de los respaldos) o ya venía dañado lo que se copió?
        throw isIntact(db) ? new Error(t('la copia quedó dañada')) : new DamagedDatabaseError();
      }
    } finally {
      copy.close();
    }
    renameSync(tmp, path);
  } catch (error) {
    cleanup();
    throw error;
  }
  return describeFile(folder, id);
}

/**
 * @typedef {{ id: string, path: string, kind: import('../../core/api/contract.mjs').Backup['kind'], createdAt: string, seq: number,
 *   device: { tag: string, name: string }|null, sizeBytes: number, mtimeMs: number }} BackupFile
 */

/** @returns {BackupFile|null} */
function describeFile(folder, id) {
  const parsed = parseBackupName(id);
  if (!parsed) return null;
  const path = join(folder, id);
  const st = statSync(path);
  if (!st.isFile()) return null;
  return {
    id,
    path,
    kind: parsed.kind,
    createdAt: parsed.createdAt.toISOString(),
    seq: parsed.seq,
    device: parsed.device,
    sizeBytes: st.size,
    mtimeMs: st.mtimeMs,
  };
}

/** Respaldos de la app que hay en `folder` (los demás archivos se ignoran). */
export function listBackupFiles(folder) {
  let names;
  try {
    names = readdirSync(folder);
  } catch {
    return []; // la carpeta todavía no existe o no se puede leer
  }
  const out = [];
  for (const name of names) {
    if (!parseBackupName(name)) continue;
    try {
      const file = describeFile(folder, name);
      if (file) out.push(file);
    } catch {
      // se borró mientras se leía
    }
  }
  return out;
}

/**
 * Borra los `.tmp` que dejó un respaldo cortado a la mitad (la app se cerró sin esperarlo). Solo
 * los de este dispositivo y los de versiones viejas, que no decían de quién eran, y solo si ya
 * tienen más de un día: nadie los está escribiendo.
 * @param {{ deviceId: string, now: Date }} options
 */
export function removeStaleTemps(folder, { deviceId, now }) {
  let names;
  try {
    names = readdirSync(folder);
  } catch {
    return;
  }
  for (const name of names) {
    const m = /^(.+\.db)\.tmp(?:-wal|-shm|-journal)?$/.exec(name);
    const backup = m && parseBackupName(m[1]);
    if (!backup || (backup.device && !isOwnBackup(backup, deviceId))) continue;
    const path = join(folder, name);
    try {
      if (now.getTime() - statSync(path).mtimeMs > STALE_TMP_MS) rmSync(path);
    } catch {
      // ocupado o ya no está: se intenta la próxima vez
    }
  }
}

/** Ruta de un respaldo a partir de su id, revisando que sea un nombre válido (sin carpetas). */
export function backupFilePath(folder, id) {
  if (!parseBackupName(id)) throw new Error(t('Ese respaldo no es válido'));
  const path = join(folder, id);
  if (!existsSync(path)) throw new Error(t('Ese respaldo ya no está en la carpeta'));
  return path;
}
