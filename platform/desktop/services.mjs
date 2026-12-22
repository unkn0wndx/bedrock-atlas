// Servicios de la app de escritorio: implementan el contrato de core/api/contract.mjs
// sobre SQLite (node:sqlite) y la carpeta de respaldos.
//
// El proceso principal de Electron crea un solo objeto con createServices() y conecta
// cada método a su canal de IPC: 'worlds.list' → services.worlds.list(...args).
// 'dialog.pickFolder' no está aquí: lo maneja el proceso principal con el diálogo de Electron.
// Al cerrar la app: `await services.onQuit()` (respaldo automático si toca) y luego `await services.close()`.
//
// Todas las llamadas pasan por una cola, una a la vez: ninguna ve la base a medio
// restaurar y ningún cambio se pierde mientras se copia un respaldo.

import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { BACKUP_KINDS, WORLD_FILE_EXTENSION } from '../../core/api/contract.mjs';
import {
  backupsToRotate,
  compareNewestFirst,
  isEmptySummary,
  readBackupSummary,
  shouldAutoBackup,
} from '../../core/backup/index.mjs';
import { MIGRATIONS, createRepositories, getSchemaVersion, migrate } from '../../core/db/index.mjs';
import { gameVersionText } from '../../core/db/validate.mjs';
import {
  WORLD_FILE_MAX_BYTES,
  buildWorldFile,
  parseWorldFile,
  serializeWorldFile,
  withWorldFileExtension,
  worldFileCounts,
} from '../../core/worlds/atlas-file.mjs';
import { loadEngine, toSeed } from '../../engine/index.mjs';
import { backupFilePath, defaultBackupFolder, listBackupFiles, writeBackup } from './backups.mjs';
import { bedrockWorldRoots } from './bedrock-worlds.mjs';
import { inspectDatabaseFile, openDatabase, removeSidecarFiles } from './database.mjs';
import { detectLocalWorlds } from './local-worlds.mjs';

export const DB_FILE = 'atlas.db';

// Estado de los respaldos en esta PC (tabla meta). Al restaurar no se toma el del
// respaldo: se conserva el de esta PC, igual que la carpeta de respaldos.
const STATUS_KEYS = ['backup.last_at', 'backup.last_result', 'backup.last_error'];
// Valor de meta.change_seq en el último respaldo: si cambió, hubo cambios desde entonces.
const LAST_SEQ_KEY = 'backup.last_seq';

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
 * }} options
 *   - dataDir: carpeta de datos de la app (en Electron, `app.getPath('userData')`). Ahí vive atlas.db.
 *   - env: variables de entorno de donde salen OneDrive, Documentos y la carpeta del juego.
 *   - now: reloj (para pruebas).
 *   - appVersion: versión de la app; por defecto la de package.json.
 *   - migrations: solo se cambia en pruebas.
 */
export async function createServices({
  dataDir,
  env = process.env,
  now = () => new Date(),
  appVersion = readAppVersion(),
  migrations = MIGRATIONS,
} = /** @type {any} */ ({})) {
  if (!dataDir) throw new Error('Falta la carpeta de datos de la app');
  const dir = resolve(dataDir);
  mkdirSync(dir, { recursive: true });
  const dbPath = join(dir, DB_FILE);
  const defaultFolder = defaultBackupFolder(env);
  const latestSchema = migrations[migrations.length - 1].version;

  /** @type {import('node:sqlite').DatabaseSync|null} */
  let db = null;
  /** @type {import('../../core/db/repositories.mjs').Repositories|null} */
  let repos = null;
  /** Resumen de cada respaldo ya leído: ruta → { sizeBytes, mtimeMs, summary }. */
  const summaryCache = new Map();

  let enginePromise = null;
  const getEngine = () => (enginePromise ??= loadEngine());

  let tail = Promise.resolve();
  /** Corre `fn` cuando terminen las llamadas anteriores. */
  function exclusive(fn) {
    const run = tail.then(() => fn());
    tail = run.catch(() => {});
    return run;
  }

  const r = () => {
    if (!repos) throw new Error('La base de datos está cerrada');
    return repos;
  };

  const repositoriesFor = (conn) => createRepositories(conn, { now, settingsDefaults: { backupFolder: defaultFolder } });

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

  // ---------------------------------------------------------------- respaldos

  const toBackup = (file, summary) => ({
    id: file.id,
    kind: file.kind,
    createdAt: file.createdAt,
    sizeBytes: file.sizeBytes,
    summary,
  });

  /** Hace un respaldo de `conn` (por defecto la base abierta). Supone que ya se tiene la cola. */
  async function makeBackup(kind, { conn = db, rep = repos, folder = undefined } = {}) {
    const target = folder ?? rep.settings.get().backupFolder;
    const seq = rep.meta.changeSeq();
    const summary = readBackupSummary(conn);
    let file;
    try {
      file = await writeBackup(conn, target, kind, now());
    } catch (error) {
      rep.meta.setMany({ 'backup.last_result': 'error', 'backup.last_error': error.message });
      throw new Error(`No se pudo hacer el respaldo en ${target}: ${error.message}`);
    }
    summaryCache.set(file.path, { sizeBytes: file.sizeBytes, mtimeMs: file.mtimeMs, summary });
    rep.meta.setMany({
      'backup.last_at': file.createdAt,
      'backup.last_result': 'ok',
      'backup.last_error': null,
      [LAST_SEQ_KEY]: seq,
    });
    if (kind === 'auto') rotate(target, rep.settings.get().backupKeep);
    return toBackup(file, summary);
  }

  function rotate(folder, keep) {
    for (const id of backupsToRotate(listBackupFiles(folder), keep)) {
      const path = join(folder, id);
      try {
        rmSync(path);
        summaryCache.delete(path);
      } catch {
        // OneDrive puede tenerlo abierto; se vuelve a intentar en la próxima rotación
      }
    }
  }

  function listBackups(folder) {
    const out = [];
    for (const file of listBackupFiles(folder)) {
      let cached = summaryCache.get(file.path);
      if (!cached || cached.sizeBytes !== file.sizeBytes || cached.mtimeMs !== file.mtimeMs) {
        try {
          const info = inspectDatabaseFile(file.path);
          if (info.schemaVersion < 1) continue; // no es un respaldo de la app
          cached = { sizeBytes: file.sizeBytes, mtimeMs: file.mtimeMs, summary: info.summary };
          summaryCache.set(file.path, cached);
        } catch {
          continue; // ilegible: no se ofrece para restaurar
        }
      }
      out.push({ ...file, summary: cached.summary });
    }
    return out.sort(compareNewestFirst).map((f) => toBackup(f, f.summary));
  }

  /** Copia `source` encima de atlas.db (la base tiene que estar cerrada). */
  function replaceDatabaseWith(source) {
    const tmp = `${dbPath}.restore`;
    rmSync(tmp, { force: true });
    copyFileSync(source, tmp);
    removeSidecarFiles(dbPath);
    renameSync(tmp, dbPath);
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

  async function restore(id) {
    const rep = r();
    const folder = rep.settings.get().backupFolder;
    const source = backupFilePath(folder, id);
    const info = inspectDatabaseFile(source, { check: true });
    if (info.schemaVersion < 1) throw new Error('Ese archivo no es un respaldo de Bedrock Atlas');
    if (info.schemaVersion > latestSchema) {
      throw new Error('Ese respaldo es de una versión más nueva de la app. Actualízala para poder restaurarlo.');
    }

    const safety = await makeBackup('pre-restore');
    const safetyPath = join(folder, safety.id);
    const device = { backupFolder: rep.settings.getStored('backupFolder'), status: rep.meta.getMany(STATUS_KEYS) };

    closeDb();
    try {
      replaceDatabaseWith(source);
      openReplaced();
    } catch (error) {
      // Vuelve al estado de antes con la copia que se acaba de hacer.
      closeDb();
      replaceDatabaseWith(safetyPath);
      openReplaced();
      throw new Error(`No se pudo restaurar el respaldo (${error.message}). Tus datos quedaron como estaban.`);
    }

    const restored = r();
    restored.settings.setStored('backupFolder', device.backupFolder);
    restored.meta.setMany(device.status);
    // Lo restaurado ya está en un respaldo: no cuenta como cambio pendiente.
    restored.meta.set(LAST_SEQ_KEY, restored.meta.changeSeq());
    return { safetyBackupId: safety.id };
  }

  // ---------------------------------------------------------------- abrir

  async function open() {
    const conn = openDatabase(dbPath);
    try {
      const version = getSchemaVersion(conn);
      if (version > 0 && version < latestSchema) {
        // Base con datos y esquema viejo: respaldo antes de migrar.
        const rep = repositoriesFor(conn);
        try {
          await makeBackup('pre-migration', { conn, rep });
        } catch {
          // Si la carpeta elegida no está (p. ej. un disco desconectado), se guarda junto a la base.
          await makeBackup('pre-migration', { conn, rep, folder: join(dir, 'Respaldos') });
        }
      }
      migrate(conn, migrations);
    } catch (error) {
      conn.close();
      throw error;
    }
    attach(conn);
  }

  await open();

  // ---------------------------------------------------------------- motor

  async function assertGenVersion(name) {
    if (typeof name !== 'string' || !name) throw new Error('Falta la versión de generación');
    const engine = await getEngine();
    if (!engine.versions.some((v) => v.name === name)) {
      throw new Error(`La generación "${name}" no existe. Elige una de la lista.`);
    }
  }

  /** Un archivo con una generación que este motor no conoce viene de una versión más nueva de la app. */
  async function assertKnownGenVersions(file) {
    const engine = await getEngine();
    const known = new Set(engine.versions.map((v) => v.name));
    const used = [file.world.genVersion, ...file.marks.map((m) => m.genVersion), ...file.snapshots.map((s) => s.genVersion)];
    const unknown = used.find((v) => !known.has(v));
    if (unknown) {
      throw new Error(
        `Lo hizo una versión más nueva de la app: usa la generación ${unknown}, que esta versión todavía no conoce. Actualiza Bedrock Atlas para importarlo.`,
      );
    }
  }

  // ---------------------------------------------------------------- contrato

  return {
    app: {
      info: () =>
        exclusive(async () => {
          const engine = await getEngine();
          return { version: appVersion, newestGenVersion: engine.versions[engine.versions.length - 1].name, dataDir: dir };
        }),
    },

    worlds: {
      list: () => exclusive(async () => r().worlds.list()),
      get: (id) => exclusive(async () => r().worlds.get(id)),

      detectLocal: async () => {
        const added = await exclusive(async () => new Set(r().worlds.sourceFolders().map((f) => f.toLowerCase())));
        return detectLocalWorlds(env, (folder) => added.has(folder.toLowerCase()));
      },

      add: (input) =>
        exclusive(async () => {
          if (!isObject(input)) throw new Error('Mundo: faltan los datos');
          if (input.seed == null || String(input.seed).trim() === '') throw new Error('Falta la seed');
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
          return r().worlds.add({ ...input, seed, genVersion });
        }),

      update: (id, patch) =>
        exclusive(async () => {
          const rep = r();
          const world = rep.worlds.get(id);
          if (!world) throw new Error('No existe ese mundo');
          if (isObject(patch) && patch.genVersion !== undefined && patch.genVersion !== world.genVersion) {
            await assertGenVersion(patch.genVersion);
            await makeBackup('pre-gen-change');
          }
          return r().worlds.update(id, patch);
        }),

      remove: (id) =>
        exclusive(async () => {
          r().worlds.remove(id);
        }),

      // Exportar e importar un mundo (.atlas.json): docs/architecture.md y ADR 0006.
      export: (id, filePath) =>
        exclusive(async () => {
          const rep = r();
          const target = exportTarget(filePath, env);
          const data = rep.transfer.exportData(id);
          const file = buildWorldFile({ appVersion, exportedAt: now().toISOString(), ...data });
          const sizeBytes = writeTextAtomic(target, serializeWorldFile(file));
          return { file: target, sizeBytes, counts: worldFileCounts(file) };
        }),

      previewImport: (filePath) =>
        exclusive(async () => {
          const rep = r();
          const file = readWorldFileAt(filePath);
          await assertKnownGenVersions(file);
          const { name, seed, platform, gameVersion, genVersion } = file.world;
          return {
            format: file.format,
            exportedAt: file.exportedAt,
            world: { name, seed, platform, gameVersion, genVersion },
            counts: worldFileCounts(file),
            sameSeed: rep.worlds
              .list()
              .filter((w) => w.seed === seed)
              .map((w) => ({ id: w.id, name: w.name })),
          };
        }),

      import: (filePath, options) =>
        exclusive(async () => {
          const rep = r();
          if (!isObject(options) || !['new', 'merge'].includes(options.mode)) {
            throw new Error('Elige si el archivo se agrega como mundo nuevo o se une con uno tuyo');
          }
          // Primero todo lo que puede fallar sin tocar nada: el archivo y el mundo destino.
          const file = readWorldFileAt(filePath);
          await assertKnownGenVersions(file);
          if (options.mode === 'merge') {
            const target = rep.worlds.get(options.targetWorldId);
            if (!target) throw new Error('No existe el mundo con el que quieres unir el archivo');
            if (target.seed !== file.world.seed) {
              throw new Error(`No se puede unir con «${target.name}»: tiene otra seed. Solo se unen mundos con la misma seed.`);
            }
          }
          // Respaldo de todo antes de cambiar nada; nunca se borra solo (no rota).
          const safety = await makeBackup('pre-import');
          let result;
          try {
            result = rep.transfer.importFile(file, { mode: options.mode, targetWorldId: options.targetWorldId ?? null });
          } catch (error) {
            throw new Error(`No se pudo importar el archivo (${lowerFirst(error.message)}). Tus datos quedaron como estaban.`);
          }
          return {
            world: rep.worlds.get(result.worldId),
            mode: options.mode,
            added: result.added,
            updated: result.updated,
            safetyBackupId: safety.id,
          };
        }),
    },

    marks: {
      list: (worldId, dim) => exclusive(async () => r().marks.list(worldId, dim)),
      set: (worldId, input) =>
        exclusive(async () => {
          if (isObject(input) && typeof input.genVersion === 'string') await assertGenVersion(input.genVersion);
          return r().marks.set(worldId, input);
        }),
      clear: (worldId, key) =>
        exclusive(async () => {
          r().marks.clear(worldId, key);
        }),
    },

    markers: {
      list: (worldId, dim) => exclusive(async () => r().markers.list(worldId, dim)),
      create: (worldId, input) => exclusive(async () => r().markers.create(worldId, input)),
      update: (id, patch) => exclusive(async () => r().markers.update(id, patch)),
      remove: (id) =>
        exclusive(async () => {
          r().markers.remove(id);
        }),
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
          return {
            lastBackupAt: s['backup.last_at'],
            lastResult: /** @type {'ok'|'error'|null} */ (s['backup.last_result']),
            lastError: s['backup.last_error'],
            folder: rep.settings.get().backupFolder,
          };
        }),
      list: () => exclusive(async () => listBackups(r().settings.get().backupFolder)),
      create: (kind = 'manual') =>
        exclusive(async () => {
          if (!BACKUP_KINDS.includes(kind)) throw new Error(`Tipo de respaldo no válido: "${kind}"`);
          r();
          return makeBackup(kind);
        }),
      restore: (id) => exclusive(() => restore(id)),
    },

    settings: {
      get: () => exclusive(async () => r().settings.get()),
      set: (patch) =>
        exclusive(async () => {
          if (isObject(patch) && patch.backupFolder !== undefined) {
            const folder = typeof patch.backupFolder === 'string' ? patch.backupFolder.trim() : '';
            if (!folder || !isAbsolute(folder)) throw new Error('Elige una carpeta completa para los respaldos');
            try {
              mkdirSync(folder, { recursive: true });
            } catch (error) {
              throw new Error(`No se pudo usar esa carpeta: ${error.message}`);
            }
          }
          return r().settings.set(patch);
        }),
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
    onQuit: () =>
      exclusive(async () => {
        if (!repos) return null;
        try {
          const rep = repos;
          const settings = rep.settings.get();
          const autos = listBackupFiles(settings.backupFolder)
            .filter((b) => b.kind === 'auto')
            .sort(compareNewestFirst);
          const due = shouldAutoBackup({
            schedule: settings.backupSchedule,
            now: now(),
            lastAutoAt: autos[0]?.createdAt ?? null,
            changedSinceLastBackup: rep.meta.changeSeq() > Number(rep.meta.get(LAST_SEQ_KEY) ?? 0),
          });
          if (!due || isEmptySummary(readBackupSummary(db))) return null;
          return await makeBackup('auto');
        } catch {
          return null;
        }
      }),

    /** Cierra la base. Después de esto cualquier llamada falla. */
    close: () => exclusive(async () => closeDb()),
  };
}

// ---------------------------------------------------------------- archivos .atlas.json

const lowerFirst = (text) => (text ? text.charAt(0).toLowerCase() + text.slice(1) : text);

/** ¿`path` está dentro de `folder` (o es esa carpeta)? Sin distinguir mayúsculas, como Windows. */
function isInside(path, folder) {
  const rel = relative(folder.toLowerCase(), path.toLowerCase());
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

/**
 * Ruta final del archivo a exportar: completa, con la extensión y nunca dentro de la
 * carpeta del juego. Si al agregar la extensión el nombre choca con un archivo que ya
 * existe, se usa "nombre (2).atlas.json": el diálogo solo confirmó pisar el que se eligió.
 */
function exportTarget(filePath, env) {
  if (typeof filePath !== 'string' || !filePath.trim()) throw new Error('Falta dónde guardar el archivo');
  const chosen = filePath.trim();
  if (!isAbsolute(chosen)) throw new Error('Elige la carpeta completa donde guardar el archivo');
  let target = resolve(withWorldFileExtension(chosen));
  for (const root of bedrockWorldRoots(env)) {
    if (isInside(target, root.base)) {
      throw new Error('No guardamos archivos en la carpeta de mundos del juego. Elige otra carpeta, por ejemplo Documentos.');
    }
  }
  if (!existsSync(dirname(target))) throw new Error(`No existe la carpeta ${dirname(target)}`);
  if (target !== resolve(chosen)) {
    const base = target.slice(0, -WORLD_FILE_EXTENSION.length);
    for (let n = 2; existsSync(target); n++) target = `${base} (${n})${WORLD_FILE_EXTENSION}`;
  }
  return target;
}

/** Escribe el texto como UTF-8 en `<archivo>.tmp` y lo renombra: nunca queda un archivo a medias. */
function writeTextAtomic(target, text) {
  const tmp = `${target}.tmp`;
  try {
    writeFileSync(tmp, text, 'utf8');
    renameSync(tmp, target);
  } catch (error) {
    rmSync(tmp, { force: true });
    throw new Error(`No se pudo guardar ${basename(target)}: ${error.message}`);
  }
  return statSync(target).size;
}

/** Lee y valida un .atlas.json. Solo lee: nunca escribe ni mueve el archivo. */
function readWorldFileAt(filePath) {
  if (typeof filePath !== 'string' || !filePath.trim()) throw new Error('Falta el archivo');
  const path = resolve(filePath.trim());
  let st;
  try {
    st = statSync(path);
  } catch {
    throw new Error('No se encontró el archivo. Puede que se haya movido o borrado.');
  }
  if (!st.isFile()) throw new Error('Eso no es un archivo');
  if (st.size > WORLD_FILE_MAX_BYTES) throw new Error('El archivo es demasiado grande para ser de Bedrock Atlas.');
  let bytes;
  try {
    bytes = readFileSync(path);
  } catch (error) {
    throw new Error(`No se pudo leer el archivo: ${error.message}`);
  }
  return parseWorldFile(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength));
}
