// Servicios de la app de escritorio: implementan el contrato de core/api/contract.mjs
// sobre SQLite (node:sqlite) y la carpeta de respaldos.
//
// El proceso principal de Electron crea un solo objeto con createServices() y conecta
// cada método a su canal de IPC: 'worlds.list' → services.worlds.list(...args).
// 'dialog.pickFolder' no está aquí: lo maneja el proceso principal con el diálogo de Electron.
// Al cerrar la app: `await services.onQuit()` (escribe el archivo de sincronización y hace el
// respaldo automático si toca) y luego `await services.close()`. Si Windows se apaga con la app
// abierta eso no corre: `startBackgroundBackups()` revisa al abrir y cada cierto tiempo.
// Si atlas.db está dañada, createServices() falla con DamagedDatabaseError y el proceso
// principal ofrece restaurar un respaldo (recovery.mjs).
// La sincronización en segundo plano (ADR 0009) solo corre si se llama a `startBackgroundSync()`.
//
// Todas las llamadas pasan por una cola, una a la vez: ninguna ve la base a medio
// restaurar y ningún cambio se pierde mientras se copia un respaldo. Quedan fuera las que no usan la base:
// leer una copia de un mundo, que tarda, y los cuadros del mapa real, que se piden muchas veces por segundo.

import { existsSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { hostname } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { BACKUP_KINDS, WORLD_FILE_EXTENSION } from '../../core/api/contract.mjs';
import { DESKTOP_CAPABILITIES } from '../../core/api/capabilities.mjs';
import {
  backupsToRotate,
  compareNewestFirst,
  isEmptySummary,
  isOwnBackup,
  lastAutoBackupAt,
  readBackupSummary,
  shouldAutoBackup,
  shouldAutoBackupWhileOpen,
} from '../../core/backup/index.mjs';
import { MIGRATIONS, createRepositories, getSchemaVersion, migrate, readableDbError } from '../../core/db/index.mjs';
import { UNUSED_PHOTOS_KEY, createPhotos, photosIn } from '../../core/db/photos.mjs';
import { UNUSED_MAPS_KEY, createRealMaps } from '../../core/db/real-maps.mjs';
import { SYNC_RECOVERED_KEY, SYNC_REVIVE_KEY } from '../../core/db/sync.mjs';
import { gameVersionText } from '../../core/db/validate.mjs';
import {
  blockedMessage,
  buildSyncFile,
  cleanDeviceName,
  collectRemotes,
  createGoogleDrivePort,
  createPhotoSync,
  createRealMapSync,
  GOOGLE_PLACE,
  isGooglePlace,
  parseReviveRecord,
  planSync,
  reviveRecord,
  safetyKindFor,
  serializeSyncFile,
  syncFileDataKey,
  withConflicts,
} from '../../core/sync/index.mjs';
import { createPortSync } from '../../core/sync/port-sync.mjs';
import { assertKnownGenVersions, checkImportOptions, importWorldFile, previewWorldFile, worldFileText } from '../../core/db/world-files.mjs';
import {
  WORLD_FILE_MAX_BYTES,
  parseWorldFile,
  withWorldFileExtension,
} from '../../core/worlds/atlas-file.mjs';
import { compareVersions, loadEngine, toSeed } from '../../engine/index.mjs';
import { bringPhotosFrom, cleanBackupPhotos, savePhotosTo } from './backup-photos.mjs';
import { backupFilePath, defaultBackupFolder, listBackupFiles, removeStaleTemps, writeBackup } from './backups.mjs';
import {
  DamagedDatabaseError,
  assertDatabaseHeader,
  backupGenVersions,
  copyDatabase,
  inspectDatabaseFile,
  isDamagedError,
  isFileBusy,
  isIntact,
  isUnavailableError,
  openDatabase,
  removeSidecarFiles,
  replaceDatabase,
} from './database.mjs';
import { assertOutsideGameFolder, isInside } from './folders.mjs';
import { createPlayerReader } from './local-player.mjs';
import { createCopyChecks, detectLocalWorlds } from './local-worlds.mjs';
import { PHOTOS_FOLDER, createDiskPhotoStore } from './photo-store.mjs';
import { TEMP_FOLDER, createCopyReading } from './real-map/reading.mjs';
import { MAPS_FOLDER, createDiskStore } from './real-map/store.mjs';
import { DB_FILE, DEVICE_SETTINGS, LAST_SEQ_KEY, STATUS_KEYS, USED_FOLDER_KEY, damagedFolder, hasDeviceSettings, localBackupFolder, saveDeviceSettings } from './recovery.mjs';
import {
  createMapFolder,
  WRITE_RETRIES,
  loadDeviceId,
  ownFileStamp,
  readOtherDevices,
  readOwnDevice,
  readOwnFile,
  suggestedSyncFolder,
  watchOtherDevices,
  writeOwnFile,
  writeTextAtomic,
} from './sync-folder.mjs';
import { t } from '../../core/i18n/index.mjs';

export { DB_FILE };

// En meta: un respaldo descubrió que una parte de la base está dañada. Al abrir la app se ofrece
// restaurar uno sano.
const DAMAGED_KEY = 'db.damaged';

/** Tiempos de la revisión de respaldos con la app abierta (ms). */
const BACKUP_TIMING = Object.freeze({
  start: 20_000, // después de abrir la app, para no competir con la carga de la ventana
  interval: 30 * 60_000,
});

/** Tiempos de la sincronización en segundo plano (ms). */
const SYNC_TIMING = Object.freeze({
  start: 2_000, // después de abrir la app
  interval: 3 * 60_000, // revisión periódica de la carpeta
  watch: 2_000, // después de que cambia el archivo de otro dispositivo
  write: 4_000, // después de un cambio local, para escribir el archivo propio
  retry: 30_000, // si algo falló (la carpeta no estaba, el archivo estaba ocupado)
});

/** Cuánto se espera a Google al cerrar la app (ms). */
const GOOGLE_QUIT_MS = 4_000;

/** Cuánto se espera al cerrar a que se detenga la lectura de una copia y borre lo que llevaba (ms). */
const READING_QUIT_MS = 2_000;

/** Espera a `promise`, pero no más de `ms`. */
function withinTime(promise, ms) {
  let timer;
  return Promise.race([promise, new Promise((resolve) => (timer = setTimeout(resolve, ms)))]).finally(() => clearTimeout(timer));
}

function readAppVersion() {
  try {
    return JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version ?? '0.0.0';
  } catch {
    return '0.0.0';
  }
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * @param {{
 *   dataDir: string,
 *   env?: Record<string, string|undefined>,
 *   now?: () => Date,
 *   appVersion?: string,
 *   migrations?: readonly import('../../core/db/migrations.mjs').Migration[],
 *   hostName?: string,
 *   syncTiming?: Partial<typeof SYNC_TIMING>,
 *   backupTiming?: Partial<typeof BACKUP_TIMING>,
 *   ignoreDamage?: boolean,
 *   google?: { connect: () => Promise<boolean>, getToken: (options?: { rejected?: string }) => Promise<string>, forget: () => Promise<void>, fetch?: typeof globalThis.fetch }|null,
 *   readWorldCopy?: typeof import('./real-map/read.mjs').readWorldCopy|null,
 *   checkWorldCopy?: typeof import('./real-map/read.mjs').checkWorldCopy|null,
 *   readWorldPlayer?: typeof import('./real-map/read.mjs').readWorldPlayer|null,
 *   checkTiming?: Parameters<typeof createCopyChecks>[1],
 * }} options
 *   - dataDir: carpeta de datos de la app (en Electron, `app.getPath('userData')`). Ahí vive atlas.db.
 *   - env: variables de entorno de donde salen OneDrive, Documentos y la carpeta del juego.
 *   - now: reloj (para pruebas).
 *   - appVersion: versión de la app; por defecto la de package.json.
 *   - migrations: solo se cambia en pruebas.
 *   - hostName: nombre de la PC, para el nombre del dispositivo por defecto.
 *   - syncTiming: tiempos de la sincronización en segundo plano (para pruebas).
 *   - backupTiming: tiempos de la revisión de respaldos con la app abierta (para pruebas).
 *   - google: el permiso para Google Drive (platform/desktop/google-auth.mjs); null: la app no trae sus credenciales.
 *   - readWorldCopy, checkWorldCopy, readWorldPlayer: leen una copia de un mundo (para pruebas; por defecto, las de real-map/read.mjs).
 *   - checkTiming: cuánto se espera al comparar los mundos de la PC con su semilla (para pruebas).
 *   - ignoreDamage: abre aunque se sepa que una parte de la base está dañada (lo pidió el usuario).
 */
export async function createServices({
  dataDir,
  env = process.env,
  now = () => new Date(),
  appVersion = readAppVersion(),
  migrations = MIGRATIONS,
  hostName = hostname(),
  syncTiming = {},
  backupTiming = {},
  ignoreDamage = false,
  google = null,
  readWorldCopy = null,
  checkWorldCopy = null,
  readWorldPlayer = null,
  checkTiming = {},
} = /** @type {any} */ ({})) {
  if (!dataDir) throw new Error(t('Falta la carpeta de datos de la app'));
  const dir = resolve(dataDir);
  mkdirSync(dir, { recursive: true });
  const dbPath = join(dir, DB_FILE);
  const defaultFolder = defaultBackupFolder(env);
  const latestSchema = migrations[migrations.length - 1].version;
  const timing = { ...SYNC_TIMING, ...syncTiming };
  const deviceId = loadDeviceId(dir);
  const settingsDefaults = { backupFolder: defaultFolder, deviceName: cleanDeviceName(hostName, t('Esta PC')) };

  /** @type {import('node:sqlite').DatabaseSync|null} */
  let db = null;
  /** @type {import('../../core/db/repositories.mjs').Repositories|null} */
  let repos = null;
  /** Resumen de cada respaldo ya leído: ruta → { sizeBytes, mtimeMs, summary }. */
  const summaryCache = new Map();

  let enginePromise = null;
  const getEngine = () => (enginePromise ??= loadEngine());
  const knownGenVersions = async () => new Set((await getEngine()).versions.map((v) => v.name));

  let tail = Promise.resolve();
  /** Corre `fn` cuando terminen las llamadas anteriores. */
  function exclusive(fn) {
    const run = tail
      .then(() => fn())
      .catch((error) => {
        if (isDamagedError(error)) noteDamage();
        throw readableDbError(error);
      });
    tail = run.catch(() => {});
    return run;
  }

  /** La base tiene una parte dañada: la próxima vez que se abra la app se ofrece restaurar (assertReadable). */
  function noteDamage(rep = repos) {
    try {
      rep?.meta.set(DAMAGED_KEY, '1');
    } catch {
      // tampoco se puede escribir: si no abre, se ofrece igual
    }
  }

  const r = () => {
    if (!repos) throw new Error(t('La base de datos está cerrada'));
    return repos;
  };

  const repositoriesFor = (conn) => createRepositories(conn, { now, settingsDefaults });

  function attach(conn) {
    db = conn;
    repos = repositoriesFor(conn);
  }

  function closeDb() {
    const conn = db;
    db = null;
    repos = null;
    conn?.close();
  }

  /** Las fotos de los marcadores (ADR 0036). Van aparte de la base, también en los respaldos. */
  const photoStore = createDiskPhotoStore(join(dir, PHOTOS_FOLDER));
  const photos = createPhotos({ store: photoStore, repos: r, exclusive, now });

  // ---------------------------------------------------------------- respaldos

  const toBackup = (file, summary, problem = null) => ({
    id: file.id,
    kind: file.kind,
    createdAt: file.createdAt,
    device: file.device && { name: file.device.name, own: isOwnBackup(file, deviceId) },
    sizeBytes: file.sizeBytes,
    summary,
    problem,
  });

  /**
   * Por qué no se puede usar la carpeta de respaldos, o null. Se crea la primera vez (o al elegirla);
   * si esta PC ya la usó y falta, crear otra vacía haría parecer que todo está bien (ADR 0023).
   */
  function missingBackupFolder(rep) {
    const folder = rep.settings.get().backupFolder;
    if (existsSync(folder)) return null;
    const used = rep.meta.get(USED_FOLDER_KEY);
    // Las versiones de antes no anotaban la carpeta: si ya había respaldos, era esta.
    const wasUsed = used === null ? rep.meta.get('backup.last_at') !== null : used.toLowerCase() === folder.toLowerCase();
    if (!wasUsed) return null;
    return t('No se encuentra la carpeta de respaldos. Si la moviste o le cambiaste el nombre, elígela otra vez. Si está en la nube o en otro disco, revisa que esté conectada.');
  }

  /** Hace un respaldo de `conn` (por defecto la base abierta). Supone que ya se tiene la cola. */
  async function makeBackup(kind, { conn = db, rep = repos, folder = undefined } = {}) {
    const settings = rep.settings.get();
    const target = folder ?? settings.backupFolder;
    const seq = rep.meta.changeSeq();
    const summary = readBackupSummary(conn);
    let file;
    try {
      assertOutsideGameFolder(target, env);
      const missing = folder ? null : missingBackupFolder(rep);
      if (missing) throw new Error(missing);
      file = await writeBackup(conn, target, kind, now(), { id: deviceId, name: settings.deviceName });
    } catch (error) {
      const damaged = isDamagedError(error);
      if (damaged) noteDamage(rep);
      const why = damaged
        ? t('Una parte de tus datos está dañada y ya no se pueden respaldar. Cierra Bedrock Atlas y vuelve a abrirlo: te va a ofrecer restaurar el último respaldo sano.')
        : readableDbError(error).message;
      try {
        rep.meta.setMany({ 'backup.last_result': 'error', 'backup.last_error': why });
      } catch {
        // sin espacio tampoco se puede anotar: lo que importa es el error de abajo
      }
      throw new Error(damaged ? why : t('No se pudo hacer el respaldo en {target}: {why}', { target, why }), { cause: error });
    }
    summaryCache.set(file.path, { sizeBytes: file.sizeBytes, mtimeMs: file.mtimeMs, summary });
    // El de emergencia queda junto a la base, donde ya están las fotos.
    const photosProblem = folder ? null : await savePhotosTo(target, photosIn(conn).keys(), photoStore).then(() => null, (error) => t('El respaldo se hizo, pero no se pudieron guardar todas las fotos de tus marcadores: {why}', { why: error.message }));
    rep.meta.setMany({
      'backup.last_at': file.createdAt,
      'backup.last_result': photosProblem ? 'error' : 'ok',
      'backup.last_error': photosProblem,
      ...(folder ? {} : { [USED_FOLDER_KEY]: target }),
      [LAST_SEQ_KEY]: seq,
    });
    if (kind === 'auto') rotate(target, settings.backupKeep, file.id);
    return toBackup(file, summary);
  }

  /** Borra los automáticos que sobran. `made`: el que se acaba de hacer. */
  function rotate(folder, keep, made) {
    for (const id of backupsToRotate(listBackupFiles(folder), keep, deviceId, made)) {
      const path = join(folder, id);
      try {
        rmSync(path);
        summaryCache.delete(path);
      } catch {
        // OneDrive puede tenerlo abierto; se vuelve a intentar en la próxima rotación
      }
    }
  }

  /** Respaldos que hizo la revisión con la app abierta, en esta sesión. */
  const madeWhileOpen = new Set();

  /**
   * Hace un respaldo automático si toca. Supone que ya se tiene la cola. Nunca falla: si no se
   * pudo, el error queda en `backups.status()`.
   *
   * Los que se hicieron con la app abierta no cuentan al cerrar: si no, el de la mañana dejaría
   * sin respaldo lo que se anotó en el día.
   * @param {{ quitting: boolean }} options
   */
  async function autoBackup({ quitting }) {
    if (!repos) return null;
    try {
      const rep = repos;
      const settings = rep.settings.get();
      const at = now();
      const files = listBackupFiles(settings.backupFolder).filter((b) => !quitting || !madeWhileOpen.has(b.id));
      const changed = rep.meta.changeSeq() > Number(rep.meta.get(LAST_SEQ_KEY) ?? 0);
      const input = {
        schedule: settings.backupSchedule,
        now: at,
        lastAutoAt: lastAutoBackupAt(files, { deviceId, now: at }),
        changedSinceLastBackup: changed,
      };
      // Al cerrar, si ya hubo uno en esta sesión y nada cambió después, sería la misma copia.
      const due = quitting ? shouldAutoBackup(input) && (changed || !madeWhileOpen.size) : shouldAutoBackupWhileOpen(input);
      if (!due || isEmptySummary(readBackupSummary(db))) return null;
      const backup = await makeBackup('auto');
      if (!quitting) madeWhileOpen.add(backup.id);
      return backup;
    } catch {
      return null;
    }
  }

  /** Los respaldos de la carpeta. El que no se puede leer también sale, con `problem` y sin resumen. */
  function listBackups(folder) {
    const out = [];
    for (const file of listBackupFiles(folder)) {
      let cached = summaryCache.get(file.path);
      if (!cached || cached.sizeBytes !== file.sizeBytes || cached.mtimeMs !== file.mtimeMs) {
        try {
          const info = inspectDatabaseFile(file.path);
          if (info.schemaVersion < 1) throw new Error('sin datos de la app'); // i18n: no se ve
          cached = { sizeBytes: file.sizeBytes, mtimeMs: file.mtimeMs, summary: info.summary };
          summaryCache.set(file.path, cached);
        } catch (error) {
          const problem = isUnavailableError(error)
            ? t('Ahora no se puede leer: otro programa lo tiene abierto o la nube todavía no lo baja.')
            : t('El archivo está dañado y no se puede restaurar.');
          out.push({ ...file, summary: null, problem });
          continue;
        }
      }
      out.push({ ...file, summary: cached.summary, problem: null });
    }
    return out.sort(compareNewestFirst).map((f) => toBackup(f, f.summary, f.problem));
  }

  /** Abre atlas.db después de reemplazarla. No hace respaldo pre-migration: lo que se abre ya es un respaldo. */
  function openReplaced() {
    const conn = openDatabase(dbPath);
    try {
      migrate(conn, migrations);
    } catch (error) {
      conn.close();
      throw error;
    }
    attach(conn);
  }

  /**
   * Vuelve a abrir la base después de no poder restaurar, para que la app siga sirviendo.
   * @param {string|null} safetyPath la copia de antes, si atlas.db ya se había reemplazado; null si sigue siendo la de siempre
   * @returns {string} cómo quedaron los datos
   */
  function goBack(safetyPath) {
    closeDb();
    let same = true;
    try {
      if (safetyPath) replaceDatabase(dbPath, safetyPath);
    } catch {
      same = false; // no se pudo poner la copia de antes: se abre lo que haya en el disco
    }
    try {
      openReplaced();
    } catch {
      return safetyPath
        ? t('Cierra Bedrock Atlas y vuelve a abrirlo. Hay una copia de todo como estaba en {path}.', { path: safetyPath })
        : t('Cierra Bedrock Atlas y vuelve a abrirlo.');
    }
    return same ? t('Tus datos quedaron como estaban.') : t('Lo que tenías antes está en el respaldo «Antes de restaurar».');
  }

  async function restore(id) {
    const rep = r();
    const folder = rep.settings.get().backupFolder;
    const source = backupFilePath(folder, id);
    const info = inspectDatabaseFile(source, { check: true });
    if (info.schemaVersion < 1) throw new Error(t('Ese archivo no es un respaldo de Bedrock Atlas'));
    if (info.schemaVersion > latestSchema) {
      throw new Error(t('Ese respaldo es de una versión más nueva de la app. Actualízala para poder restaurarlo.'));
    }
    const known = await knownGenVersions();
    const unknown = backupGenVersions(source).find((v) => !known.has(v));
    if (unknown) {
      throw new Error(
        t('Ese respaldo usa la generación {unknown}, que esta versión de la app todavía no conoce. Actualiza Bedrock Atlas para poder restaurarlo.', { unknown }),
      );
    }

    const safety = await makeBackup('pre-restore');
    const safetyPath = join(folder, safety.id);
    const device = {
      settings: Object.fromEntries(DEVICE_SETTINGS.map((key) => [key, rep.settings.getStored(key)])),
      status: rep.meta.getMany([...STATUS_KEYS, USED_FOLDER_KEY]),
      state: rep.sync.exportState(),
      revive: parseReviveRecord(rep.meta.get(SYNC_REVIVE_KEY)),
    };

    closeDb();
    let replaced = false;
    try {
      replaceDatabase(dbPath, source);
      replaced = true;
      openReplaced();
    } catch (error) {
      const why = isFileBusy(error)
        ? t('Otro programa tiene abierto el archivo de tus datos (atlas.db). Ciérralo y vuelve a intentarlo.')
        : readableDbError(error).message.replace(/[^.]$/, '$&.');
      // Tres frases completas: qué falló, por qué y cómo quedaron los datos.
      throw new Error([t('No se pudo restaurar el respaldo.'), why, goBack(replaced ? safetyPath : null)].join(' '), { cause: error });
    }

    const restored = r();
    for (const [key, value] of Object.entries(device.settings)) restored.settings.setStored(key, value);
    restored.meta.setMany(device.status);
    // Lo que el respaldo trae y ya estaba borrado aquí vuelve en la próxima sincronización, en vez
    // de volver a borrarse (planSync, ADR 0009).
    const revive = reviveRecord(device.state.deleted, device.revive, { replaced: device.state, restored: restored.sync.exportState() });
    restored.meta.set(SYNC_REVIVE_KEY, JSON.stringify(revive));
    // Quien restaura quiere lo del respaldo, no lo que quedó en su archivo de sincronización.
    restored.meta.set(SYNC_RECOVERED_KEY, null);
    // Los 30 días de los mapas reales y las fotos que ya nadie usa se cuentan desde hoy, no desde el respaldo.
    restored.meta.set(UNUSED_MAPS_KEY, null);
    restored.meta.set(UNUSED_PHOTOS_KEY, null);
    await bringPhotosFrom([folder], restored.markers.usedPhotos().keys(), photoStore);
    // Lo restaurado ya está en un respaldo: no cuenta como cambio pendiente.
    restored.meta.set(LAST_SEQ_KEY, restored.meta.changeSeq());
    return { safetyBackupId: safety.id };
  }

  const backupTimers = [];

  // ---------------------------------------------------------------- abrir

  /** Falla si la base no se puede usar: lee lo primero que pide la interfaz. */
  function assertReadable(conn) {
    const rep = repositoriesFor(conn);
    rep.settings.get();
    rep.worlds.list();
    if (ignoreDamage || !rep.meta.get(DAMAGED_KEY)) return;
    if (!isIntact(conn)) throw new DamagedDatabaseError(undefined, { openable: true });
    rep.meta.set(DAMAGED_KEY, null);
  }

  /** Base con datos y esquema viejo: respaldo antes de migrar. */
  async function backupBeforeMigrating(conn) {
    const rep = repositoriesFor(conn);
    try {
      await makeBackup('pre-migration', { conn, rep });
    } catch (error) {
      if (isDamagedError(error)) throw error;
      // Si la carpeta elegida no está (p. ej. un disco desconectado), se guarda junto a la base.
      await makeBackup('pre-migration', { conn, rep, folder: localBackupFolder(dir) });
    }
  }

  const trialPath = `${dbPath}.trial`;
  function discardTrial() {
    rmSync(trialPath, { force: true });
    removeSidecarFiles(trialPath);
  }

  /** ¿Una base dañada en parte se puede actualizar y abrir sin perder mundos? Se prueba en una copia. */
  function opensAfterMigrating() {
    /** @type {import('node:sqlite').DatabaseSync|null} */
    let conn = null;
    try {
      copyDatabase(dbPath, trialPath);
      conn = openDatabase(trialPath);
      const worlds = () => JSON.stringify(conn.prepare('SELECT id, name, seed FROM world NOT INDEXED ORDER BY id').all());
      const before = worlds();
      migrate(conn, migrations);
      const rep = repositoriesFor(conn);
      rep.settings.get();
      rep.worlds.list();
      return worlds() === before;
    } catch {
      return false;
    } finally {
      conn?.close();
      discardTrial();
    }
  }

  /** Si la carpeta de respaldos está, se anota como usada: si después falta, es que se movió. */
  function noteBackupFolder() {
    const folder = r().settings.get().backupFolder;
    if (existsSync(folder) && r().meta.get(USED_FOLDER_KEY) !== folder) r().meta.set(USED_FOLDER_KEY, folder);
  }

  async function open() {
    rmSync(`${dbPath}.restore`, { force: true }); // de una restauración que se cortó a la mitad
    discardTrial();
    // Sin atlas.db pero con los ajustes de esta PC al lado, no es una instalación nueva: abrirla vacía
    // escondería los respaldos y dejaría vacío su archivo de sincronización.
    if (!existsSync(dbPath) && hasDeviceSettings(dir)) throw new DamagedDatabaseError(t('No está el archivo de tus datos (atlas.db).'), { missing: true });
    assertDatabaseHeader(dbPath);
    /** @type {import('node:sqlite').DatabaseSync|null} */
    let conn = null;
    try {
      conn = openDatabase(dbPath);
      const version = getSchemaVersion(conn);
      let damaged = false;
      if (version > 0 && version < latestSchema) {
        try {
          await backupBeforeMigrating(conn);
        } catch (error) {
          if (!isDamagedError(error)) throw error;
          // Una base dañada no se puede respaldar. Si el usuario quiere abrirla así, antes de
          // migrar se guarda una copia tal cual.
          conn.close();
          conn = null;
          if (!ignoreDamage) throw new DamagedDatabaseError(undefined, { cause: error, openable: opensAfterMigrating() });
          const aside = damagedFolder(dir, now());
          mkdirSync(aside, { recursive: true });
          copyDatabase(dbPath, join(aside, DB_FILE));
          conn = openDatabase(dbPath);
          damaged = true;
        }
      }
      migrate(conn, migrations);
      if (damaged) noteDamage(repositoriesFor(conn));
      assertReadable(conn);
    } catch (error) {
      conn?.close();
      if (error instanceof DamagedDatabaseError) throw error;
      throw isDamagedError(error) ? new DamagedDatabaseError(undefined, { cause: error }) : readableDbError(error);
    }
    attach(conn);
    noteBackupFolder();
    try {
      saveDeviceSettings(dir, r().settings);
    } catch (error) {
      // Esa copia es solo por si la base se daña del todo: no impide abrir la app.
      if (!isDamagedError(error)) throw error;
      noteDamage();
    }
  }

  await open();

  // ---------------------------------------------------------------- mapas reales (ADR 0031)

  const mapStore = createDiskStore(join(dir, MAPS_FOLDER));
  const maps = createRealMaps({ store: mapStore, repos: r, exclusive, now });
  const reading = createCopyReading({ store: mapStore, tempRoot: join(dir, TEMP_FOLDER), now, readWorldCopy, onSaved: maps.keep });
  // La ventana compañera lo pide seguido: solo lee la base si el juego guardó algo (ADR 0039).
  const playerIn = createPlayerReader(readWorldPlayer ?? (async (folder) => (await import('./real-map/read.mjs')).readWorldPlayer(folder)));
  const findCustom = createCopyChecks(checkWorldCopy ?? (async (folder, options) => (await import('./real-map/read.mjs')).checkWorldCopy(folder, options)), checkTiming);
  /** Borra lo que ya no se usa, sin retrasar el arranque. Si no se puede, se intenta la próxima vez. */
  const tidying = Promise.allSettled([reading.cleanTemp(), maps.cleanUp(), photos.cleanUp(), recoverPhotos()]);

  /** Trae de los respaldos las fotos que se usan y no están: la base pudo salir de un respaldo (recovery.mjs). */
  async function recoverPhotos() {
    const { folder, used } = await exclusive(async () => ({ folder: r().settings.get().backupFolder, used: r().markers.usedPhotos() }));
    if (await bringPhotosFrom([folder], used.keys(), photoStore)) sync.revision++;
  }

  // ---------------------------------------------------------------- sincronización (ADR 0009)

  const suggestedFolder = suggestedSyncFolder(env);
  const sync = {
    running: false,
    lastSyncAt: /** @type {string|null} */ (null),
    lastError: /** @type {string|null} */ (null),
    revision: 0,
    lastChanges: null,
    devices: [],
    /** Mundos que se juntaron en otro desde que se abrió la app (ADR 0014). */
    joined: /** @type {Array<{ name: string, into: string }>} */ ([]),
    /** El último archivo propio escrito: carpeta, contenido y huella en el disco (para no reescribirlo igual). */
    written: { folder: /** @type {string|null} */ (null), key: /** @type {string|null} */ (null), stamp: /** @type {string|null} */ (null) },
  };
  /**
   * Con Google Drive (ADR 0019) todo va por aquí, fuera de la cola de la base: internet puede
   * tardar. Con una carpeta, por lo de abajo. Es una cosa o la otra: cada parte solo ve su ajuste.
   */
  /** Los datos de los mapas reales, por Google o por la carpeta. */
  const mapSync = createRealMapSync({ store: mapStore, onArrived: (id) => maps.forget(id), now });
  const photoSync = createPhotoSync({ store: photoStore, now });
  const cloud = createPortSync({
    realMaps: mapSync,
    photos: photoSync,
    google: google && createGoogleDrivePort({ getToken: google.getToken, forget: google.forget, ...(google.fetch && { fetch: google.fetch }) }),
    deviceId,
    appVersion,
    now,
    exclusive,
    repos: r,
    getEngine,
    safetyCopy: (kind) => makeBackup(kind),
    timing: syncTiming,
  });
  const cloudSettings = (s) => ({ ...s, syncFolder: isGooglePlace(s.syncFolder) ? s.syncFolder : null });
  const onGoogle = () => cloud.status().folder !== null;

  /** Copia de los ajustes de sincronización, para dar el estado sin esperar la cola. */
  let syncConf = { folder: /** @type {string|null} */ (null), deviceName: '' };
  function readSyncConf() {
    const s = r().settings.get();
    cloud.settingsChanged(cloudSettings(s));
    const folder = isGooglePlace(s.syncFolder) ? null : s.syncFolder;
    const changed = folder !== syncConf.folder;
    syncConf = { folder, deviceName: s.deviceName };
    if (changed) {
      mapSync.reset();
      photoSync.reset();
      sync.lastSyncAt = null;
      sync.lastError = null;
      sync.lastChanges = null;
      sync.devices = [];
    }
    return changed;
  }
  readSyncConf();

  /**
   * Escribe el archivo de este dispositivo si no dice lo mismo que la base: porque algo cambió
   * aquí o porque alguien lo borró o lo cambió en la carpeta. Supone que ya se tiene la cola.
   */
  async function writeOwn({ retries = WRITE_RETRIES.normal } = {}) {
    const folder = syncConf.folder;
    if (!folder || !repos) return false;
    if (repos.meta.get(SYNC_RECOVERED_KEY)) return false; // primero hay que unir lo que tiene (syncOnce)
    const file = buildSyncFile({
      appVersion,
      device: { id: deviceId, name: syncConf.deviceName },
      writtenAt: now().toISOString(),
      state: repos.sync.exportState(),
    });
    const key = syncFileDataKey(file);
    const stamp = ownFileStamp(folder, deviceId);
    const known = sync.written.folder === folder && stamp !== null && sync.written.stamp === stamp ? sync.written.key : null;
    if (known === key) return false;
    if (known === null && stamp !== null) {
      // Recién abierta la app, o el archivo cambió en la carpeta: si dice lo mismo, no se toca.
      const onDisk = readOwnFile(folder, deviceId);
      if (onDisk && syncFileDataKey(onDisk) === key) {
        sync.written = { folder, key, stamp };
        return false;
      }
    }
    await writeOwnFile(folder, deviceId, serializeSyncFile(file), { retries });
    sync.written = { folder, key, stamp: ownFileStamp(folder, deviceId) };
    return true;
  }

  /**
   * Pasa por la carpeta los datos de los mapas reales y las fotos que falten, sin esperarlos. Siempre después de escribir el
   * archivo propio: así los demás ya saben que se usan.
   * @param {Partial<import('../../core/sync/real-map-sync.mjs').MapRound>} [round] lo que se leyó en esta vuelta
   */
  function passFiles(round = {}) {
    if (!syncConf.folder || !repos) return;
    const place = createMapFolder(syncConf.folder);
    const about = { ...round, deviceId, onArrived: () => sync.revision++ };
    mapSync.run(place, { ...about, wanted: () => exclusive(async () => r().worlds.realMapIds()) });
    photoSync.run(place, { ...about, wanted: () => exclusive(async () => r().markers.usedPhotos()) });
  }

  /**
   * Lee los archivos de los otros dispositivos, une lo de ellos con la base y escribe el
   * archivo propio. Supone que ya se tiene la cola. Nunca lanza: el error queda en el estado.
   * @param {{ force?: boolean }} [options]  force: lo pidió el usuario
   */
  async function syncOnce({ force = false } = {}) {
    const folder = syncConf.folder;
    if (!folder || !repos) return;
    sync.running = true;
    try {
      const rep = r();
      const entries = readOtherDevices(folder, deviceId);
      const known = await knownGenVersions();
      const { remotes, devices } = collectRemotes(entries, { knownGenVersions: known, previous: sync.devices });
      if (rep.meta.get(SYNC_RECOVERED_KEY)) {
        // La base se dañó y se recuperó: lo que este dispositivo había escrito es una fuente más.
        const before = readOwnDevice(folder, deviceId);
        const own = collectRemotes(before ? [before] : [], { knownGenVersions: known });
        // Lo que no se entiende tampoco se pisa.
        if (before && own.remotes.length < before.files.length) throw new Error(own.devices[0].problem);
        remotes.push(...own.remotes);
      }

      const revive = parseReviveRecord(rep.meta.get(SYNC_REVIVE_KEY));
      const plan = planSync({ local: rep.sync.exportState(), remotes, now: now().toISOString(), revive, removed: rep.sync.removedState() });
      let blocked = null;
      if (plan.hasWork) {
        // Antes de borrar un mundo o cambiarle la generación, un respaldo (no rota).
        const kind = safetyKindFor(plan);
        try {
          if (kind) await makeBackup(kind);
        } catch (error) {
          blocked = blockedMessage(error);
        }
        if (!blocked) rep.sync.applyPlan(plan);
      }
      if (!blocked) rep.meta.set(SYNC_RECOVERED_KEY, null);
      // Antes de escribir: si eso falla, la interfaz igual tiene que mostrar lo que ya llegó.
      if (!blocked && plan.changed) {
        sync.revision++;
        sync.lastChanges = { ...plan.summary };
        sync.joined.push(...plan.worlds.join.map((j) => ({ name: j.name, into: j.intoName })));
      }
      sync.devices = withConflicts(devices, plan.conflicts);
      await writeOwn();

      sync.lastError = blocked;
      if (!blocked) sync.lastSyncAt = now().toISOString();
      passFiles({ remotes: blocked ? null : remotes, force });
      rewatch(); // si la carpeta no estaba y volvió, se vuelve a mirar
    } catch (error) {
      if (isDamagedError(error)) noteDamage();
      sync.lastError = readableDbError(error).message;
      unwatch(); // si la carpeta se movió, lo que se miraba ya no es lo que eligió el usuario
      syncSoon(timing.retry);
    } finally {
      sync.running = false;
    }
  }

  /** @returns {import('../../core/api/contract.mjs').SyncStatus} */
  function syncStatus() {
    const folder = syncConf.folder;
    const drive = cloud.status();
    // Lo que llegó por los dos lados desde que se abrió la app: la interfaz mira si `revision` cambió.
    const revision = sync.revision + drive.revision;
    const joined = [...sync.joined, ...drive.joined].map((j) => ({ ...j }));
    if (drive.folder) return { ...drive, suggestedFolder, revision, joined };
    return {
      ...(folder ? mapSync.status() : { realMaps: null, realMapsError: null }),
      ...(folder ? photoSync.status() : { photos: null, photosError: null }),
      state: !folder ? 'off' : sync.running ? 'syncing' : sync.lastError ? 'error' : 'idle',
      folder,
      suggestedFolder,
      deviceId,
      deviceName: syncConf.deviceName,
      lastSyncAt: folder ? sync.lastSyncAt : null,
      lastError: folder ? sync.lastError : null,
      revision,
      lastChanges: sync.lastChanges ? { ...sync.lastChanges } : null,
      devices: folder ? sync.devices.map((d) => ({ ...d })) : [],
      joined,
    };
  }

  // En segundo plano: al abrir, cada pocos minutos, cuando cambia el archivo de otro
  // dispositivo y poco después de un cambio local (solo escribe el archivo propio).
  let background = false;
  const timers = { soon: null, write: null, interval: null };
  let watching = { folder: /** @type {string|null} */ (null), stop: () => {} };

  function syncSoon(delay) {
    if (!background || !syncConf.folder) return;
    clearTimeout(timers.soon);
    timers.soon = setTimeout(() => exclusive(syncOnce), delay);
    timers.soon.unref?.();
  }

  function writeSoon() {
    cloud.afterChange();
    if (!background || !syncConf.folder) return;
    clearTimeout(timers.write);
    timers.write = setTimeout(
      () =>
        exclusive(async () => {
          try {
            await writeOwn();
            passFiles();
          } catch (error) {
            sync.lastError = readableDbError(error).message;
            syncSoon(timing.retry);
          }
        }),
      timing.write,
    );
    timers.write.unref?.();
  }

  function unwatch() {
    watching.stop();
    watching = { folder: null, stop: () => {} };
  }

  /** Mira la carpeta elegida, si no la mira ya. Si no está, se intenta otra vez cuando vuelva. */
  function rewatch() {
    if (!background || watching.folder === syncConf.folder) return;
    unwatch();
    const folder = syncConf.folder;
    const watcher = folder ? watchOtherDevices(folder, deviceId, () => syncSoon(timing.watch), unwatch) : null;
    if (watcher) watching = { folder, stop: watcher.stop };
  }

  function stopBackground() {
    background = false;
    for (const key of ['soon', 'write']) clearTimeout(timers[key]);
    clearInterval(timers.interval);
    unwatch();
  }

  /** Después de un cambio del usuario: escribir el archivo propio dentro de un rato. */
  const afterChange = (promise) =>
    promise.then((value) => {
      writeSoon();
      return value;
    });

  // ---------------------------------------------------------------- mundos de la PC

  /**
   * Anota la versión del juego en los mundos de esta PC que ya están agregados, solo si subió: el
   * juego no vuelve atrás, y dos PC con el mismo mundo no se la cambian una a la otra.
   * El mapa no cambia (regla 4): con la versión nueva, la app puede avisar que hay otra generación.
   * No cuenta como edición: conserva `updatedAt` y no le gana a nada de otro dispositivo (ADR 0023).
   */
  async function noteGameVersions(found) {
    const seen = new Map(found.filter((d) => d.gameVersion && !d.error).map((d) => [d.sourceFolder.toLowerCase(), d.gameVersion]));
    const read = (w) => (w.sourceFolder ? seen.get(w.sourceFolder.toLowerCase()) : undefined);
    const isNewer = (w) => read(w) !== undefined && (!w.gameVersion || compareVersions(read(w), w.gameVersion) > 0);
    const outdated = () => r().worlds.list().filter(isNewer);
    const unsynced = () => background && (onGoogle() ? !cloud.status().lastSyncAt : Boolean(syncConf.folder) && !sync.lastSyncAt);
    const waitsForGoogle = await exclusive(async () => onGoogle() && unsynced() && outdated().length > 0);
    if (waitsForGoogle) await cloud.now(); // fuera de la cola: la toma para unir
    return exclusive(async () => {
      if (!outdated().length) return;
      // Una edición de otro dispositivo trae la versión que se sabía allá: si se une primero, la que
      // se anota aquí queda puesta. Si no se pudo (sin internet, por ejemplo), se anota igual.
      if (!onGoogle() && unsynced()) await syncOnce();
      for (const w of outdated()) r().worlds.noteGameVersion(w.id, read(w));
      writeSoon();
    });
  }

  // ---------------------------------------------------------------- motor

  async function assertGenVersion(name) {
    if (typeof name !== 'string' || !name) throw new Error(t('Falta la versión de generación'));
    const engine = await getEngine();
    if (!engine.versions.some((v) => v.name === name)) {
      throw new Error(t('La generación "{name}" no existe. Elige una de la lista.', { name }));
    }
  }

  /** Un archivo con una generación que este motor no conoce viene de una versión más nueva de la app. */
  const checkGenVersions = async (file) => assertKnownGenVersions(file, await knownGenVersions());

  // ---------------------------------------------------------------- contrato

  return {
    app: {
      info: () =>
        exclusive(async () => {
          const engine = await getEngine();
          return {
            version: appVersion,
            newestGenVersion: engine.versions[engine.versions.length - 1].name,
            dataDir: dir,
            capabilities: { ...DESKTOP_CAPABILITIES, googleDrive: google !== null },
          };
        }),
    },

    worlds: {
      list: () => exclusive(async () => r().worlds.list()),
      get: (id) => exclusive(async () => r().worlds.get(id)),

      detectLocal: async (options) => {
        const added = await exclusive(async () => new Set(r().worlds.sourceFolders().map((f) => f.toLowerCase())));
        const found = await detectLocalWorlds(env, (folder) => added.has(folder.toLowerCase()), { sizes: options?.sizes !== false, findCustom });
        await noteGameVersions(found);
        return found;
      },

      player: async (id) => {
        const folder = await exclusive(async () => r().worlds.get(id)?.sourceFolder ?? null);
        return folder ? playerIn(folder) : null; // fuera de la cola: lee del disco
      },

      add: (input) =>
        afterChange(exclusive(async () => {
          if (!isObject(input)) throw new Error(t('Mundo: faltan los datos'));
          if (input.seed == null || String(input.seed).trim() === '') throw new Error(t('Falta la semilla'));
          const engine = await getEngine();
          const seed = toSeed(input.seed).toString();
          let genVersion = input.genVersion;
          if (genVersion == null) {
            const gameVersion = gameVersionText(input.gameVersion);
            genVersion = gameVersion
              ? engine.versionForGame(gameVersion).name
              : engine.versions[engine.versions.length - 1].name;
          } else {
            await assertGenVersion(genVersion);
          }
          return r().worlds.add({ ...input, seed, genVersion }, { isFolderGone: (folder) => !existsSync(folder) });
        })),

      update: (id, patch) =>
        afterChange(exclusive(async () => {
          const rep = r();
          const world = rep.worlds.get(id);
          if (!world) throw new Error(t('No existe ese mundo'));
          if (isObject(patch) && patch.genVersion !== undefined && patch.genVersion !== world.genVersion) {
            await assertGenVersion(patch.genVersion);
            await makeBackup('pre-gen-change');
          }
          return r().worlds.update(id, patch);
        })),

      remove: (id) =>
        afterChange(exclusive(async () => {
          const world = r().worlds.get(id);
          if (!world) return; // ya no está
          try {
            await makeBackup('pre-delete');
          } catch (error) {
            throw new Error(t('No se borró «{name}»: antes de borrar un mundo se guarda un respaldo y no se pudo. {message}', { name: world.name, message: error.message }), { cause: error });
          }
          r().worlds.remove(id);
        })),

      // Exportar e importar un mundo (.atlas.json): docs/architecture.md y ADR 0006.
      export: (id, filePath, options) =>
        exclusive(async () => {
          const rep = r();
          const target = exportTarget(filePath, env);
          const { text, counts } = await worldFileText(rep, id, { appVersion, exportedAt: now().toISOString() }, options?.photos === false ? null : photos);
          const sizeBytes = writeTextAtomic(target, text);
          return { file: target, sizeBytes, counts };
        }),

      previewImport: (filePath) =>
        exclusive(async () => {
          const file = readWorldFileAt(filePath);
          await checkGenVersions(file);
          return previewWorldFile(r(), file);
        }),

      import: (filePath, options) =>
        afterChange(exclusive(async () => {
          checkImportOptions(options);
          // Primero todo lo que puede fallar sin tocar nada: el archivo y el mundo destino.
          const file = readWorldFileAt(filePath);
          await checkGenVersions(file);
          // Respaldo de todo antes de cambiar nada; nunca se borra solo (no rota).
          return importWorldFile(r(), file, options, photos, async () => (await makeBackup('pre-import')).id);
        })),
    },

    realMaps: {
      read: async (path) => {
        r(); // con la app cerrándose no se empieza otra
        return reading.read(path);
      },
      progress: async () => reading.progress(),
      cancel: async () => reading.cancel(),
      discard: (mapId) => maps.discard(mapId),
      link: (worldId, mapId) => afterChange(maps.link(worldId, mapId)),
      index: (mapId) => maps.index(mapId),
      tile: (mapId, tile) => maps.tile(mapId, tile),
    },

    marks: {
      list: (worldId, dim) => exclusive(async () => r().marks.list(worldId, dim)),
      set: (worldId, input) =>
        afterChange(exclusive(async () => {
          if (isObject(input) && typeof input.genVersion === 'string') await assertGenVersion(input.genVersion);
          return r().marks.set(worldId, input);
        })),
      setMany: (worldId, inputs) =>
        afterChange(exclusive(async () => {
          const versions = new Set(Array.isArray(inputs) ? inputs.map((input) => input?.genVersion) : []);
          for (const version of versions) if (typeof version === 'string') await assertGenVersion(version);
          return r().marks.setMany(worldId, inputs);
        })),
      clear: (worldId, key) =>
        afterChange(exclusive(async () => {
          r().marks.clear(worldId, key);
        })),
      clearMany: (worldId, keys) =>
        afterChange(exclusive(async () => {
          r().marks.clearMany(worldId, keys);
        })),
    },

    markers: {
      list: (worldId, dim) => exclusive(async () => r().markers.list(worldId, dim)),
      create: (worldId, input) => afterChange(exclusive(async () => r().markers.create(worldId, input))),
      createMany: (worldId, inputs) => afterChange(exclusive(async () => r().markers.createMany(worldId, inputs))),
      update: (id, patch) => afterChange(exclusive(async () => r().markers.update(id, patch))),
      updateMany: (ids, patch) => afterChange(exclusive(async () => r().markers.updateMany(ids, patch))),
      remove: (id) =>
        afterChange(exclusive(async () => {
          r().markers.remove(id);
        })),
      removeMany: (ids) =>
        afterChange(exclusive(async () => {
          r().markers.removeMany(ids);
        })),
    },

    photos: {
      save: (input) => photos.save(input),
      read: (id) => photos.read(id),
    },

    search: {
      query: (worldId, text) => exclusive(async () => r().search.query(worldId, text)),
    },

    snapshots: {
      list: (worldId) => exclusive(async () => r().snapshots.list(worldId)),
      save: (worldId, input) =>
        exclusive(async () => {
          if (isObject(input) && typeof input.genVersion === 'string') await assertGenVersion(input.genVersion);
          return r().snapshots.save(worldId, input);
        }),
      read: (id) => exclusive(async () => r().snapshots.read(id)),
    },

    backups: {
      status: () =>
        exclusive(async () => {
          const rep = r();
          const s = rep.meta.getMany(STATUS_KEYS);
          const missing = missingBackupFolder(rep); // sin esperar a que falle el próximo respaldo
          return {
            lastBackupAt: s['backup.last_at'],
            lastResult: /** @type {'ok'|'error'|null} */ (missing ? 'error' : s['backup.last_result']),
            lastError: missing ?? s['backup.last_error'],
            folder: rep.settings.get().backupFolder,
            ...(missing !== null && { folderMissing: true }),
          };
        }),
      list: () => exclusive(async () => listBackups(r().settings.get().backupFolder)),
      create: (kind = 'manual') =>
        exclusive(async () => {
          if (!BACKUP_KINDS.includes(kind)) throw new Error(t('Tipo de respaldo no válido: "{kind}"', { kind }));
          r();
          return makeBackup(kind);
        }),
      restore: (id) =>
        exclusive(async () => {
          const result = await restore(id);
          if (readSyncConf()) rewatch();
          syncSoon(timing.watch);
          cloud.soon();
          return result;
        }),
    },

    sync: {
      status: async () => syncStatus(),
      now: async () => {
        if (onGoogle()) await cloud.now();
        else {
          await exclusive(async () => {
            if (!syncConf.folder) throw new Error(t('La sincronización está apagada: primero conecta Google o elige una carpeta.'));
            await syncOnce({ force: true });
          });
        }
        return syncStatus();
      },
      connectGoogle: async () => {
        if (!google) throw new Error(t('Esta versión de la app no se puede conectar con Google. Usa una carpeta compartida.'));
        return (await google.connect()) ? GOOGLE_PLACE : null;
      },
    },

    settings: {
      get: () => exclusive(async () => r().settings.get()),
      set: async (patch) => {
        if (isObject(patch) && isGooglePlace(patch.syncFolder)) await cloud.checkFolder(patch.syncFolder);
        return exclusive(async () => {
          if (isObject(patch) && typeof patch.syncFolder === 'string' && !isGooglePlace(patch.syncFolder)) {
            patch = { ...patch, syncFolder: syncFolderTarget(patch.syncFolder, { env, dataDir: dir }) };
          }
          if (isObject(patch) && patch.backupFolder !== undefined) {
            const folder = typeof patch.backupFolder === 'string' ? patch.backupFolder.trim() : '';
            if (!folder || !isAbsolute(folder)) throw new Error(t('Elige una carpeta completa para los respaldos'));
            assertOutsideGameFolder(folder, env);
            try {
              mkdirSync(folder, { recursive: true });
            } catch (error) {
              throw new Error(t('No se pudo usar esa carpeta: {message}', { message: error.message }));
            }
          }
          const settings = r().settings.set(patch);
          saveDeviceSettings(dir, r().settings);
          noteBackupFolder();
          const before = syncConf.deviceName;
          if (readSyncConf()) {
            rewatch();
            syncSoon(timing.watch);
          } else if (syncConf.deviceName !== before) {
            writeSoon();
          }
          return settings;
        });
      },
    },

    /**
     * Empieza la sincronización en segundo plano (solo la app de verdad; las pruebas usan
     * `sync.now()`). `close()` la detiene.
     */
    startBackgroundSync() {
      if (background) return;
      background = true;
      rewatch();
      syncSoon(timing.start);
      cloud.start();
      timers.interval = setInterval(() => exclusive(syncOnce), timing.interval);
      timers.interval.unref?.();
    },

    /**
     * Empieza a revisar si toca un respaldo automático poco después de abrir la app y cada cierto
     * tiempo mientras está abierta: al apagar Windows con la app abierta, `onQuit()` no corre.
     * Solo la app de verdad; `close()` lo detiene.
     */
    startBackgroundBackups() {
      if (backupTimers.length) return;
      const { start, interval } = { ...BACKUP_TIMING, ...backupTiming };
      const check = () => exclusive(() => autoBackup({ quitting: false }));
      const first = setTimeout(async () => {
        await check();
        await exclusive(async () => {
          if (!repos) return;
          for (const folder of [repos.settings.get().backupFolder, localBackupFolder(dir)]) removeStaleTemps(folder, { deviceId, now: now() });
          await cleanBackupPhotos(repos.settings.get().backupFolder, { used: repos.markers.usedPhotos().keys(), now: now() });
        }).catch(() => {});
      }, start);
      backupTimers.push(first, setInterval(check, interval));
      for (const timer of backupTimers) timer.unref?.();
    },

    /**
     * Llamar al cerrar la app. Hace un respaldo automático si toca según el ajuste:
     * - daily-on-close: si el último automático tiene más de ~20 horas (o no hay).
     * - weekly: si tiene más de ~7 días.
     * - on-change: si algo cambió desde el último respaldo.
     * - manual: nunca.
     * Nunca falla: si el respaldo no se pudo hacer, el error queda en `backups.status()`.
     * @returns {Promise<import('../../core/api/contract.mjs').Backup|null>}
     */
    onQuit: async () => {
      const stopped = reading.stop(); // nadie va a ver el mapa que se estaba leyendo
      // Con Google puede no haber internet: se espera poco, para que quede tiempo para el respaldo.
      if (repos) await withinTime(cloud.flush(), GOOGLE_QUIT_MS);
      const backup = await exclusive(async () => {
        if (!repos) return null;
        // Primero el archivo de sincronización: lo último que se cambió llega a los otros dispositivos.
        clearTimeout(timers.write);
        try {
          await writeOwn({ retries: WRITE_RETRIES.quit });
        } catch {
          // sin conexión o la carpeta no está: se escribe la próxima vez que se abra la app
        }
        return autoBackup({ quitting: true });
      });
      await withinTime(stopped, READING_QUIT_MS);
      return backup;
    },

    /** Detiene lo que corre en segundo plano y cierra la base. Después de esto cualquier llamada falla. */
    close: async () => {
      stopBackground();
      cloud.stop();
      for (const timer of backupTimers.splice(0)) clearTimeout(timer);
      await withinTime(Promise.all([reading.stop(), tidying]), READING_QUIT_MS);
      return exclusive(async () => closeDb());
    },
  };
}

// ---------------------------------------------------------------- archivos .atlas.json

/**
 * Ruta final del archivo a exportar: completa, con la extensión y nunca dentro de la
 * carpeta del juego. Si al agregar la extensión el nombre choca con un archivo que ya
 * existe, se usa "nombre (2).atlas.json": el diálogo solo confirmó pisar el que se eligió.
 */
function exportTarget(filePath, env) {
  if (typeof filePath !== 'string' || !filePath.trim()) throw new Error(t('Falta dónde guardar el archivo'));
  const chosen = filePath.trim();
  if (!isAbsolute(chosen)) throw new Error(t('Elige la carpeta completa donde guardar el archivo'));
  let target = resolve(withWorldFileExtension(chosen));
  assertOutsideGameFolder(target, env);
  if (!existsSync(dirname(target))) throw new Error(t('No existe la carpeta {target}', { target: dirname(target) }));
  if (target !== resolve(chosen)) {
    const base = target.slice(0, -WORLD_FILE_EXTENSION.length);
    for (let n = 2; existsSync(target); n++) target = `${base} (${n})${WORLD_FILE_EXTENSION}`;
  }
  return target;
}

/**
 * Carpeta de sincronización elegida: completa, fuera de la carpeta del juego y de los datos
 * de la app, y creada si no existe.
 */
function syncFolderTarget(value, { env, dataDir }) {
  const chosen = value.trim();
  if (!chosen || !isAbsolute(chosen)) throw new Error(t('Elige una carpeta completa para sincronizar'));
  const folder = resolve(chosen);
  assertOutsideGameFolder(folder, env);
  if (isInside(folder, dataDir)) throw new Error(t('Elige una carpeta fuera de los datos de la app, por ejemplo una de OneDrive o Google Drive.'));
  try {
    mkdirSync(folder, { recursive: true }); // solo aquí se crea: si falta después, es que se movió (ADR 0014)
  } catch (error) {
    throw new Error(t('No se pudo usar esa carpeta. Elige otra donde puedas guardar archivos.'), { cause: error });
  }
  return folder;
}

/** Lee y valida un .atlas.json. Solo lee: nunca escribe ni mueve el archivo. */
function readWorldFileAt(filePath) {
  if (typeof filePath !== 'string' || !filePath.trim()) throw new Error(t('Falta el archivo'));
  const path = resolve(filePath.trim());
  let st;
  try {
    st = statSync(path);
  } catch {
    throw new Error(t('No se encontró el archivo. Puede que se haya movido o borrado.'));
  }
  if (!st.isFile()) throw new Error(t('Eso no es un archivo'));
  if (st.size > WORLD_FILE_MAX_BYTES) throw new Error(t('El archivo es demasiado grande para ser de Bedrock Atlas.'));
  let bytes;
  try {
    bytes = readFileSync(path);
  } catch (error) {
    throw new Error(t('No se pudo leer el archivo: {message}', { message: error.message }));
  }
  return parseWorldFile(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength));
}
