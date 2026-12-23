// Servicios del teléfono: implementan el contrato de core/api/contract.mjs sobre core/db,
// con una conexión de SQLite que ya abrió la plataforma (sqlite-wasm en un Worker, ver
// platform/mobile/db-worker.mjs y ADR 0010).
//
// Lo que el teléfono todavía no tiene (mundos de la PC, respaldos en carpeta, archivos
// .atlas.json, diálogos, actualizaciones) igual existe, pero falla con un mensaje en
// español; `app.info().capabilities` le dice a la interfaz qué esconder.
//
// Sin Node ni DOM: corre en el Worker del teléfono y en las pruebas con Node.

import { MOBILE_CAPABILITIES } from '../../core/api/capabilities.mjs';
import { MIGRATIONS, createRepositories, getSchemaVersion, migrate } from '../../core/db/index.mjs';
import { gameVersionText } from '../../core/db/validate.mjs';
import { loadEngine, toSeed } from '../../engine/index.mjs';
import { MOBILE_METHODS } from './methods.mjs';

/** Mensajes de lo que no está en el teléfono. Los ve el usuario. */
export const UNAVAILABLE = Object.freeze({
  localWorlds: 'En el teléfono no se buscan mundos de la PC. Agrega el mundo escribiendo su seed.',
  worldFiles: 'Exportar e importar archivos .atlas.json todavía no está en el teléfono. Hazlo desde la app de la PC.',
  backups: 'Los respaldos en una carpeta solo están en la app de la PC. En el teléfono tus datos se guardan dentro de la app.',
  dialogs: 'En el teléfono todavía no se pueden elegir carpetas ni archivos.',
  showInFolder: 'En el teléfono no hay explorador de archivos.',
  updates: 'La app del teléfono se actualiza instalando la versión nueva.',
});

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

const unavailable = (message) => async () => {
  throw new Error(message);
};

/**
 * @param {{
 *   db: any,
 *   now?: () => Date,
 *   appVersion?: string,
 *   platform?: 'android',
 *   dataDir?: string,
 *   getEngine?: () => Promise<any>,
 *   safetyCopy?: ((kind: 'pre-migration'|'pre-gen-change') => Promise<void>)|null,
 *   migrations?: readonly import('../../core/db/migrations.mjs').Migration[],
 * }} options
 *   - db: conexión abierta con la forma de DatabaseSync (platform/mobile/sqlite.mjs). Los servicios la migran.
 *   - dataDir: dónde viven los datos, solo para mostrarlo.
 *   - getEngine: carga el motor (para elegir y validar generaciones); por defecto `loadEngine()`.
 *   - safetyCopy: copia interna de la base antes de migrar o cambiar la generación de un mundo.
 */
export async function createMobileServices({
  db,
  now = () => new Date(),
  appVersion = '0.0.0',
  platform = 'android',
  dataDir = 'Almacenamiento privado de la app',
  getEngine: loadEngineFn = loadEngine,
  safetyCopy = null,
  migrations = MIGRATIONS,
} = /** @type {any} */ ({})) {
  if (!db) throw new Error('Falta la base de datos');
  const latestSchema = migrations[migrations.length - 1].version;

  let enginePromise = null;
  const getEngine = () => {
    if (!enginePromise) {
      enginePromise = Promise.resolve().then(loadEngineFn);
      enginePromise.catch(() => {
        enginePromise = null; // se puede reintentar
      });
    }
    return enginePromise;
  };

  let tail = Promise.resolve();
  /** Corre `fn` cuando terminen las llamadas anteriores: los cambios llegan en orden. */
  function exclusive(fn) {
    const run = tail.then(() => fn());
    tail = run.catch(() => {});
    return run;
  }

  // ---------------------------------------------------------------- abrir

  const version = getSchemaVersion(db);
  if (version > latestSchema) {
    throw new Error('Tus datos son de una versión más nueva de la app. Actualízala para abrirlos.');
  }
  if (version > 0 && version < latestSchema && safetyCopy) {
    // Base con datos y esquema viejo: copia antes de migrar (como el respaldo pre-migration del escritorio).
    await safetyCopy('pre-migration');
  }
  migrate(db, migrations);

  /** @type {import('../../core/db/repositories.mjs').Repositories|null} */
  let repos = createRepositories(db, { now, settingsDefaults: { backupFolder: '' } });
  const r = () => {
    if (!repos) throw new Error('La base de datos está cerrada');
    return repos;
  };

  async function assertGenVersion(name) {
    if (typeof name !== 'string' || !name) throw new Error('Falta la versión de generación');
    const engine = await getEngine();
    if (!engine.versions.some((v) => v.name === name)) {
      throw new Error(`La generación "${name}" no existe. Elige una de la lista.`);
    }
  }

  const unsupportedUpdates = async () => ({
    state: /** @type {const} */ ('unsupported'),
    currentVersion: appVersion,
    version: null,
    progress: null,
    checkedAt: null,
    error: null,
  });

  // ---------------------------------------------------------------- contrato

  return {
    app: {
      info: () =>
        exclusive(async () => {
          const engine = await getEngine();
          return {
            version: appVersion,
            newestGenVersion: engine.versions[engine.versions.length - 1].name,
            dataDir,
            platform,
            capabilities: { ...MOBILE_CAPABILITIES },
          };
        }),
      showInFolder: unavailable(UNAVAILABLE.showInFolder),
    },

    updates: {
      status: unsupportedUpdates,
      check: unsupportedUpdates,
      install: unavailable(UNAVAILABLE.updates),
    },

    worlds: {
      list: () => exclusive(async () => r().worlds.list()),
      get: (id) => exclusive(async () => r().worlds.get(id)),
      detectLocal: unavailable(UNAVAILABLE.localWorlds),

      add: (input) =>
        exclusive(async () => {
          if (!isObject(input)) throw new Error('Mundo: faltan los datos');
          if (input.seed == null || String(input.seed).trim() === '') throw new Error('Falta la seed');
          const engine = await getEngine();
          const seed = toSeed(input.seed).toString();
          let genVersion = input.genVersion;
          if (genVersion == null) {
            const gameVersion = gameVersionText(input.gameVersion);
            genVersion = gameVersion ? engine.versionForGame(gameVersion).name : engine.versions[engine.versions.length - 1].name;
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
            if (safetyCopy) await safetyCopy('pre-gen-change');
          }
          return r().worlds.update(id, patch);
        }),

      remove: (id) =>
        exclusive(async () => {
          r().worlds.remove(id);
        }),

      export: unavailable(UNAVAILABLE.worldFiles),
      previewImport: unavailable(UNAVAILABLE.worldFiles),
      import: unavailable(UNAVAILABLE.worldFiles),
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
      status: unavailable(UNAVAILABLE.backups),
      list: unavailable(UNAVAILABLE.backups),
      create: unavailable(UNAVAILABLE.backups),
      restore: unavailable(UNAVAILABLE.backups),
    },

    settings: {
      get: () => exclusive(async () => r().settings.get()),
      set: (patch) =>
        exclusive(async () => {
          if (isObject(patch) && patch.backupFolder !== undefined) throw new Error(UNAVAILABLE.backups);
          return r().settings.set(patch);
        }),
    },

    dialog: {
      pickFolder: unavailable(UNAVAILABLE.dialogs),
      saveFile: unavailable(UNAVAILABLE.dialogs),
      openFile: unavailable(UNAVAILABLE.dialogs),
    },

    /** Cierra la base. Después de esto cualquier llamada falla. */
    close: () =>
      exclusive(async () => {
        repos = null;
        db.close();
      }),
  };
}

/**
 * Llama al método `name` ("worlds.list") de los servicios. Es lo que hace el Worker con
 * cada mensaje, igual que el proceso principal de Electron con cada canal de IPC.
 */
export async function dispatch(services, name, args = []) {
  // Solo los métodos del contrato que tiene el teléfono: nada de llegar a close() ni a
  // propiedades heredadas.
  if (!MOBILE_METHODS.includes(name)) throw new Error(`Esta función no está disponible (${name}).`);
  const [ns, fn] = name.split('.');
  const target = Object.hasOwn(services, ns) ? services[ns] : null;
  if (!target || !Object.hasOwn(target, fn) || typeof target[fn] !== 'function') {
    throw new Error(`Esta función no está disponible (${name}).`);
  }
  return target[fn](...(Array.isArray(args) ? args : []));
}
