// Qué hacer cuando atlas.db está dañada y no se puede abrir (ADR 0015): buscar el último
// respaldo sano, apartar los archivos dañados sin borrarlos y poner en su lugar el respaldo o
// una base nueva. Aquí no se pregunta nada: eso lo hace el proceso principal
// (app/electron/recover-database.mjs), que nunca restaura sin que el usuario lo pida.
//
// También guarda, fuera de la base, los ajustes que son de esta PC: con la base dañada no hay
// otra forma de saber en qué carpeta están los respaldos.

import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { compareNewestFirst, isOwnBackup } from '../../core/backup/index.mjs';
import { LATEST_SCHEMA_VERSION, createRepositories, migrate } from '../../core/db/index.mjs';
import { SYNC_RECOVERED_KEY } from '../../core/db/sync.mjs';
import { BACKUPS_DIR, defaultBackupFolder, listBackupFiles } from './backups.mjs';
import { hasDatabaseFiles, inspectDatabaseFile, isFileBusy, isUnavailableError, moveDatabase, removeSidecarFiles } from './database.mjs';
import { flushToDisk } from './flush.mjs';
import { loadDeviceId, writeTextAtomic } from './sync-folder.mjs';
import { t } from '../../core/i18n/index.mjs';

export const DB_FILE = 'atlas.db';

/** Ajustes de cada dispositivo: restaurar un respaldo no los toma del respaldo. */
export const DEVICE_SETTINGS = Object.freeze(['backupFolder', 'syncFolder', 'deviceName']);
const DEVICE_SETTINGS_FILE = 'device-settings.json';

/** Estado de los respaldos en esta PC (tabla meta). Tampoco se toma del respaldo que se restaura. */
export const STATUS_KEYS = Object.freeze(['backup.last_at', 'backup.last_result', 'backup.last_error']);
/**
 * La carpeta de respaldos que esta PC ya usó. Si después falta es porque se movió o no está conectada:
 * no se crea otra vacía en su lugar (ADR 0023). Tampoco se toma del respaldo que se restaura.
 */
export const USED_FOLDER_KEY = 'backup.used_folder';
/** Valor de meta.change_seq en el último respaldo: si cambió, hubo cambios desde entonces. */
export const LAST_SEQ_KEY = 'backup.last_seq';

/** Carpeta de respaldos de emergencia, junto a la base (si la elegida no está al migrar). */
export const localBackupFolder = (dataDir) => join(dataDir, BACKUPS_DIR);

/** Los ajustes de esta PC que se guardaron fuera de la base, o null si no hay. */
function readDeviceSettings(dataDir) {
  try {
    const raw = JSON.parse(readFileSync(join(dataDir, DEVICE_SETTINGS_FILE), 'utf8'));
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : null;
  } catch {
    return null;
  }
}

/** ¿Ya se abrió la app con esta carpeta de datos? */
export const hasDeviceSettings = (dataDir) => existsSync(join(dataDir, DEVICE_SETTINGS_FILE));

/**
 * Guarda junto a la base los ajustes de esta PC (solo los que el usuario cambió), si cambiaron.
 * Es una copia para recuperarse de un daño: si no se puede escribir, la app sigue igual.
 */
export function saveDeviceSettings(dataDir, settings) {
  const text = `${JSON.stringify(Object.fromEntries(DEVICE_SETTINGS.map((key) => [key, settings.getStored(key)])), null, 2)}\n`;
  const path = join(dataDir, DEVICE_SETTINGS_FILE);
  try {
    if (existsSync(path) && readFileSync(path, 'utf8') === text) return;
    writeTextAtomic(path, text);
  } catch {
    // se intenta la próxima vez
  }
}

/**
 * @typedef {{ path: string, folder: string, createdAt: string, own: boolean, deviceName: string|null,
 *   summary: import('../../core/api/contract.mjs').Backup['summary'] }} HealthyBackup
 */

/** Carpeta (que todavía no existe) donde se guardan los archivos dañados. */
export function damagedFolder(dir, at) {
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())} ${pad(at.getHours())}-${pad(at.getMinutes())}-${pad(at.getSeconds())}`;
  const base = join(dir, `Datos dañados ${stamp}`); // i18n: no se ve; las carpetas de la app se llaman igual en todos los idiomas
  let folder = base;
  for (let n = 2; existsSync(folder); n++) folder = `${base} (${n})`;
  return folder;
}

/**
 * @param {{ dataDir: string, env?: Record<string, string|undefined>, now?: () => Date }} options
 */
export function createRecovery({ dataDir, env = process.env, now = () => new Date() }) {
  const dir = resolve(dataDir);
  const dbPath = join(dir, DB_FILE);
  const known = readDeviceSettings(dir);
  const defaultFolder = defaultBackupFolder(env);
  const chosenFolder = typeof known?.backupFolder === 'string' && known.backupFolder ? known.backupFolder : defaultFolder;
  const folders = [...new Set([chosenFolder, defaultFolder, localBackupFolder(dir)])];

  /**
   * El respaldo más nuevo que se puede leer completo. Primero los de esta PC; si no hay, los de
   * otra o los de versiones viejas, que no dicen de quién son.
   *
   * `unavailable`: uno que iba antes y ahora no se puede leer (otro programa lo tiene abierto o la
   * nube no lo ha bajado). Puede estar sano y ser más nuevo: hay que decirlo.
   * @returns {{ backup: HealthyBackup|null, unavailable: { path: string, createdAt: string }|null }}
   */
  function findBackups() {
    let unavailable = null;
    const deviceId = loadDeviceId(dir);
    const files = folders.flatMap((folder) => listBackupFiles(folder).map((file) => ({ ...file, folder, own: isOwnBackup(file, deviceId) })));
    files.sort((a, b) => Number(b.own) - Number(a.own) || compareNewestFirst(a, b));
    for (const file of files) {
      try {
        const info = inspectDatabaseFile(file.path, { check: true });
        if (info.schemaVersion < 1 || info.schemaVersion > LATEST_SCHEMA_VERSION) continue;
        const { path, folder, createdAt, own } = file;
        return { backup: { path, folder, createdAt, own, deviceName: file.device?.name ?? null, summary: info.summary }, unavailable };
      } catch (error) {
        if (isUnavailableError(error)) unavailable ??= { path: file.path, createdAt: file.createdAt };
      }
    }
    return { backup: null, unavailable };
  }

  /** Solo el respaldo sano de `findBackups()`. */
  const findHealthyBackup = () => findBackups().backup;

  const asideFolder = () => damagedFolder(dir, now());

  /** Los ajustes de esta PC que debe tener la base nueva, o null para dejar los que trae. */
  function deviceSettingsFor(backup) {
    if (known) return known;
    if (!backup || backup.own) return null;
    // De otra PC, o no se sabe: sus carpetas y su nombre no sirven aquí.
    const elsewhere = backup.folder !== defaultFolder && backup.folder !== localBackupFolder(dir);
    return elsewhere ? { backupFolder: backup.folder } : {};
  }

  /**
   * Aparta la base dañada (con su -wal y su -shm) en `aside` y deja en su lugar el respaldo, o
   * una base vacía si no se da uno. Si algo falla, todo queda como estaba.
   * @param {{ backup: HealthyBackup|null, aside: string }} options
   */
  function recover({ backup, aside }) {
    const tmp = `${dbPath}.restore`;
    const discard = () => {
      rmSync(tmp, { force: true });
      removeSidecarFiles(tmp);
    };
    discard();
    try {
      buildReplacement(tmp, backup);
      flushToDisk(tmp);
      if (hasDatabaseFiles(dbPath)) mkdirSync(aside, { recursive: true });
      moveDatabase(dbPath, join(aside, DB_FILE));
      try {
        renameSync(tmp, dbPath);
      } catch (error) {
        moveDatabase(join(aside, DB_FILE), dbPath);
        throw error;
      }
    } catch (error) {
      discard();
      throw new Error(
        isFileBusy(error)
          ? t('Otro programa tiene abierto {dbPath}. Ciérralo y vuelve a abrir Bedrock Atlas. No se cambió nada.', { dbPath })
          : t('No se pudieron recuperar tus datos: {message}. No se cambió nada.', { message: error.message }),
        { cause: error },
      );
    }
  }

  function buildReplacement(path, backup) {
    if (backup) copyFileSync(backup.path, path);
    const conn = new DatabaseSync(path);
    try {
      if (!backup) migrate(conn);
      const repos = createRepositories(conn, { now });
      const device = deviceSettingsFor(backup);
      if (device) for (const key of DEVICE_SETTINGS) repos.settings.setStored(key, device[key]);
      repos.meta.setMany({
        'backup.last_at': backup?.own ? backup.createdAt : null,
        'backup.last_result': backup?.own ? 'ok' : null,
        'backup.last_error': null,
        [USED_FOLDER_KEY]: existsSync(chosenFolder) ? chosenFolder : null,
        [LAST_SEQ_KEY]: repos.meta.changeSeq(), // lo que hay ya está en un respaldo
        // Lo que se cambió después del respaldo puede seguir en el archivo de sincronización (ADR 0014).
        [SYNC_RECOVERED_KEY]: '1',
      });
    } finally {
      conn.close();
    }
  }

  /** ¿Al restaurar `backup` se pierde qué carpeta de sincronización usaba esta PC? */
  const forgetsSync = (backup) => !known && !backup.own;

  return { dbPath, folders, findBackups, findHealthyBackup, forgetsSync, asideFolder, recover };
}
