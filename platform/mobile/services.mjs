// Servicios del teléfono: implementan el contrato de core/api/contract.mjs sobre core/db,
// con una conexión de SQLite que ya abrió la plataforma (sqlite-wasm en un Worker, ver
// platform/mobile/db-worker.mjs y ADR 0010).
//
// Lo que el teléfono todavía no tiene (mundos de la PC, respaldos en carpeta, archivos
// .atlas.json, diálogos) igual existe, pero falla con un mensaje en
// español; `app.info().capabilities` le dice a la interfaz qué esconder.
//
// La sincronización por carpeta (ADR 0009) está en core/sync/port-sync.mjs: la carpeta se lee y se escribe
// con el plugin FolderAccess desde la ventana (`folder`, ver host.mjs). La sincronización en
// segundo plano solo corre si se llama a `startBackgroundSync()`; `lifecycle` dice cuándo la
// app se va al fondo o vuelve. Ninguno de los dos es parte de window.atlas.
//
// La web usa estos mismos servicios (platform/web/db-worker.mjs, ADR 0028): sin sincronización, y con
// archivos .atlas.json que la ventana le pasa (`files`).
//
// Los mapas reales (ADR 0031) se leen en la PC. Aquí se ligan y se dibujan los que llegan con la sincronización.
//
// Sin Node ni DOM: corre en el Worker del teléfono y en las pruebas con Node.

import { MOBILE_CAPABILITIES, WEB_CAPABILITIES } from '../../core/api/capabilities.mjs';
import { MIGRATIONS, createRepositories, getSchemaVersion, migrate, readableDbError } from '../../core/db/index.mjs';
import { createPhotos } from '../../core/db/photos.mjs';
import { createRealMaps } from '../../core/db/real-maps.mjs';
import { SYNC_RECOVERED_KEY } from '../../core/db/sync.mjs';
import { gameVersionText } from '../../core/db/validate.mjs';
import { assertKnownGenVersions, checkImportOptions, importWorldFile, previewWorldFile, worldFileText } from '../../core/db/world-files.mjs';
import { createMemoryPhotoStore } from '../../core/photos/store.mjs';
import { createMemoryStore } from '../../core/real-map/store.mjs';
import { cleanDeviceName, createPhotoSync, createRealMapSync, isDeviceId } from '../../core/sync/index.mjs';
import { createPortSync } from '../../core/sync/port-sync.mjs';
import { parseWorldFile } from '../../core/worlds/atlas-file.mjs';
import { loadEngine, toSeed } from '../../engine/index.mjs';
import { MOBILE_METHODS } from './methods.mjs';
import { PHONE_FOLDER } from './sync-folder.mjs';
import { UPDATES_KEY, createPhoneUpdates } from './updates.mjs';
import { perLanguage, t } from '../../core/i18n/index.mjs';

/** Mensajes de lo que no está en el teléfono. Los ve el usuario. */
export const UNAVAILABLE = perLanguage(() => Object.freeze({
  localWorlds: t('En el teléfono no se buscan mundos de la PC. Agrega el mundo escribiendo su semilla.'),
  worldCopies: t('En el teléfono no se pueden leer copias de mundos. Lee la copia en la app de la PC: el mapa llega aquí con la sincronización.'),
  worldFiles: t('Exportar e importar archivos .atlas.json todavía no está en el teléfono. Hazlo desde la app de la PC.'),
  backups: t('Los respaldos en una carpeta solo están en la app de la PC. En el teléfono tus datos se guardan dentro de la app.'),
  dialogs: t('En el teléfono solo se elige la carpeta de sincronización (Ajustes → Sincronización).'),
  showInFolder: t('En el teléfono no hay explorador de archivos.'),
  google: t('Conectar con Google solo funciona en la app del teléfono.'),
  updates: t('La app del teléfono se actualiza instalando la versión nueva.'),
  companion: t('En el teléfono no hay ventana compañera. Ábrela en la app de la PC.'),
}));

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * @param {{
 *   db: any,
 *   now?: () => Date,
 *   appVersion?: string,
 *   platform?: 'android'|'web',
 *   dataDir?: () => string,
 *   getEngine?: () => Promise<any>,
 *   safetyCopy?: ((kind: 'pre-migration'|'pre-gen-change'|'pre-sync'|'pre-delete'|'pre-import') => Promise<void>)|null,
 *   files?: { read: (file: string) => Promise<Uint8Array>, save: (file: string, text: string) => Promise<number> }|null,
 *   migrations?: readonly import('../../core/db/migrations.mjs').Migration[],
 *   folder?: import('../../core/sync/folder-port.mjs').FolderPort|null,
 *   google?: import('../../core/sync/folder-port.mjs').FolderPort|null,
 *   device?: { id?: string, name?: string }|null,
 *   releases?: typeof globalThis.fetch|null,
 *   mapStore?: import('../../core/real-map/store.mjs').RealMapStore,
 *   photoStore?: import('../../core/photos/store.mjs').PhotoStore,
 *   syncTiming?: Partial<typeof import('../../core/sync/port-sync.mjs').PORT_SYNC_TIMING>,
 * }} options
 *   - db: conexión abierta con la forma de DatabaseSync (platform/mobile/sqlite.mjs). Los servicios la migran.
 *   - dataDir: dónde viven los datos, solo para mostrarlo.
 *   - getEngine: carga el motor (para elegir y validar generaciones); por defecto `loadEngine()`.
 *   - safetyCopy: copia interna de la base antes de migrar, de cambiar la generación de un mundo,
 *     de borrar un mundo o de aplicar el borrado de un mundo que llegó de otro dispositivo. Sin ella
 *     no se borra ningún mundo ni se cambia su generación.
 *   - files: los archivos .atlas.json (createFilePort de host.mjs). null: la plataforma no los tiene, como Android.
 *   - folder: el plugin de la carpeta de sincronización (null: sin sincronización, como en el navegador).
 *   - google: la carpeta oculta de Google Drive (null: el teléfono no tiene los servicios de Google).
 *   - device: id de este dispositivo (guardado fuera de la base) y su nombre, del plugin. Sin un
 *     id válido no se sincroniza.
 *   - releases: con qué se le pregunta a GitHub si hay una versión nueva (updates.mjs). null: no se busca.
 *   - mapStore: dónde están los mapas reales (platform/mobile/real-map-store.mjs); por defecto, en memoria.
 *   - photoStore: dónde están las fotos de los marcadores (platform/mobile/photo-store.mjs); igual.
 *   - syncTiming: tiempos de la sincronización en segundo plano (para pruebas).
 */
export async function createMobileServices({
  db,
  now = () => new Date(),
  appVersion = '0.0.0',
  platform = 'android',
  dataDir = () => t('Almacenamiento privado de la app'),
  getEngine: loadEngineFn = loadEngine,
  safetyCopy = null,
  files = null,
  migrations = MIGRATIONS,
  folder = null,
  google = null,
  device = null,
  releases = null,
  mapStore = createMemoryStore(),
  photoStore = createMemoryPhotoStore(),
  syncTiming = {},
} = /** @type {any} */ ({})) {
  if (!db) throw new Error(t('Falta la base de datos'));
  const web = platform === 'web';
  /** @param {keyof ReturnType<typeof UNAVAILABLE>} what  el mensaje se busca al fallar: el idioma puede cambiar */
  const unavailable = (what) => async () => {
    throw new Error(web ? t('Esto no está en la versión web de la app.') : UNAVAILABLE()[what]);
  };
  const latestSchema = migrations[migrations.length - 1].version;
  // Sin un id guardado fuera de la base no se sincroniza: dos dispositivos con el mismo id se pisarían.
  const deviceId = isDeviceId(device?.id) ? device.id : null;
  const settingsDefaults = { backupFolder: '', deviceName: cleanDeviceName(device?.name, t('Teléfono')) };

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
    const run = tail
      .then(() => fn())
      .catch((error) => {
        throw readableDbError(error);
      });
    tail = run.catch(() => {});
    return run;
  }

  // ---------------------------------------------------------------- abrir

  const version = getSchemaVersion(db);
  if (version > latestSchema) {
    throw new Error(t('Tus datos son de una versión más nueva de la app. Actualízala para abrirlos.'));
  }
  if (version > 0 && version < latestSchema && safetyCopy) {
    // Base con datos y esquema viejo: copia antes de migrar (como el respaldo pre-migration del escritorio).
    await safetyCopy('pre-migration');
  }
  migrate(db, migrations);

  /** @type {import('../../core/db/repositories.mjs').Repositories|null} */
  let repos = createRepositories(db, { now, settingsDefaults });
  // Una base nueva puede ser la de un teléfono que perdió la suya: el id se guarda aparte. Lo que este
  // dispositivo ya había escrito se une antes de escribir encima; en uno nuevo no hay nada que unir.
  if (version === 0) repos.meta.set(SYNC_RECOVERED_KEY, '1');
  const r = () => {
    if (!repos) throw new Error(t('La base de datos está cerrada'));
    return repos;
  };

  const sync = createPortSync({
    folder: deviceId ? folder : null,
    folderKind: PHONE_FOLDER,
    google: deviceId ? google : null,
    deviceId: deviceId ?? globalThis.crypto.randomUUID(),
    appVersion,
    now,
    exclusive,
    repos: r,
    getEngine,
    safetyCopy,
    realMaps: createRealMapSync({ store: mapStore, onArrived: (id) => maps.forget(id), now }),
    photos: createPhotoSync({ store: photoStore, now }),
    timing: syncTiming,
  });
  sync.init(repos.settings.get());

  const maps = createRealMaps({ store: mapStore, repos: r, exclusive, now });
  const photos = createPhotos({ store: photoStore, repos: r, exclusive, now });
  /** Borra los mapas y las fotos que ya no se usan, sin retrasar el arranque. Si no se puede, se intenta la próxima vez. */
  const tidying = Promise.allSettled([maps.cleanUp(), photos.cleanUp()]);

  /** Copia antes de un cambio que no se puede deshacer. Si no se puede hacer, lanza y no se sigue. */
  async function copyFirst(kind) {
    if (!safetyCopy) throw new Error(t('No se pudo hacer la copia de seguridad interna.'));
    await safetyCopy(kind);
  }

  /** Después de un cambio del usuario: el archivo de sincronización se escribe dentro de un rato. */
  const afterChange = (promise) =>
    promise.then((value) => {
      sync.afterChange();
      return value;
    });

  async function assertGenVersion(name) {
    if (typeof name !== 'string' || !name) throw new Error(t('Falta la versión de generación'));
    const engine = await getEngine();
    if (!engine.versions.some((v) => v.name === name)) {
      throw new Error(t('La generación "{name}" no existe. Elige una de la lista.', { name }));
    }
  }

  /** Lee y valida el archivo que eligió el usuario, sin cambiar nada. */
  async function readWorldFile(file) {
    if (typeof file !== 'string' || !file) throw new Error(t('Falta el archivo'));
    const parsed = parseWorldFile(await files.read(file));
    assertKnownGenVersions(parsed, new Set((await getEngine()).versions.map((v) => v.name)));
    return parsed;
  }

  const updates = createPhoneUpdates({
    fetch: releases,
    currentVersion: appVersion,
    autoCheck: () => exclusive(async () => r().settings.get().checkUpdates),
    load: () => exclusive(async () => r().meta.get(UPDATES_KEY)),
    save: (text) => exclusive(async () => r().meta.set(UPDATES_KEY, text)),
    now,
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
            dataDir: dataDir(),
            platform,
            capabilities: web ? WEB_CAPABILITIES : { ...MOBILE_CAPABILITIES, googleDrive: Boolean(deviceId && google) },
          };
        }),
      showInFolder: unavailable('showInFolder'),
    },

    updates: {
      status: updates.status,
      check: updates.check,
      install: unavailable('updates'),
    },

    worlds: {
      list: () => exclusive(async () => r().worlds.list()),
      get: (id) => exclusive(async () => r().worlds.get(id)),
      detectLocal: unavailable('localWorlds'),
      player: unavailable('localWorlds'),

      add: (input) =>
        afterChange(exclusive(async () => {
          if (!isObject(input)) throw new Error(t('Mundo: faltan los datos'));
          if (input.seed == null || String(input.seed).trim() === '') throw new Error(t('Falta la semilla'));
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
        })),

      update: (id, patch) =>
        afterChange(exclusive(async () => {
          const rep = r();
          const world = rep.worlds.get(id);
          if (!world) throw new Error(t('No existe ese mundo'));
          if (isObject(patch) && patch.genVersion !== undefined && patch.genVersion !== world.genVersion) {
            await assertGenVersion(patch.genVersion);
            await copyFirst('pre-gen-change');
          }
          return r().worlds.update(id, patch);
        })),

      remove: (id) =>
        afterChange(exclusive(async () => {
          const world = r().worlds.get(id);
          if (!world) return; // ya no está
          try {
            await copyFirst('pre-delete');
          } catch (error) {
            throw new Error(t('No se borró «{name}»: antes de borrar un mundo se guarda una copia y no se pudo. {message}', { name: world.name, message: error.message }), { cause: error });
          }
          r().worlds.remove(id);
        })),

      export: files
        ? (id, file, options) =>
            exclusive(async () => {
              if (typeof file !== 'string' || !file) throw new Error(t('Falta el archivo'));
              const { text, counts } = await worldFileText(r(), id, { appVersion, exportedAt: now().toISOString() }, options?.photos === false ? null : photos);
              return { file, sizeBytes: await files.save(file, text), counts };
            })
        : unavailable('worldFiles'),
      previewImport: files ? (file) => exclusive(async () => previewWorldFile(r(), await readWorldFile(file))) : unavailable('worldFiles'),
      import: files
        ? (file, options) =>
            afterChange(exclusive(async () => {
              checkImportOptions(options);
              return importWorldFile(r(), await readWorldFile(file), options, photos, async () => {
                await copyFirst('pre-import');
                return null;
              });
            }))
        : unavailable('worldFiles'),
    },

    realMaps: {
      read: unavailable('worldCopies'),
      progress: async () => null,
      cancel: async () => {},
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
      status: unavailable('backups'),
      list: unavailable('backups'),
      create: unavailable('backups'),
      restore: unavailable('backups'),
    },

    sync: {
      status: async () => sync.status(),
      now: () => sync.now(),
      connectGoogle: unavailable('google'),
    },

    settings: {
      get: () => exclusive(async () => r().settings.get()),
      set: async (patch) => {
        if (isObject(patch) && patch.backupFolder !== undefined) throw new Error(UNAVAILABLE().backups);
        // La carpeta de sincronización es el permiso que dio el selector de Android (content://…), o Google Drive.
        if (isObject(patch) && typeof patch.syncFolder === 'string') await sync.checkFolder(patch.syncFolder.trim());
        return exclusive(async () => {
          const settings = r().settings.set(patch);
          sync.settingsChanged(settings);
          return settings;
        });
      },
    },

    dialog: {
      pickFolder: unavailable('dialogs'),
      saveFile: unavailable('dialogs'),
      openFile: unavailable('dialogs'),
      deliverFile: unavailable('dialogs'),
    },

    companion: {
      open: unavailable('companion'),
      close: unavailable('companion'),
      state: unavailable('companion'),
      update: unavailable('companion'),
    },

    /**
     * Empieza la sincronización en segundo plano (solo la app de verdad; las pruebas usan
     * `sync.now()`). `close()` la detiene.
     */
    startBackgroundSync: () => sync.start(),

    /** La app volvió al frente o se fue al fondo (eventos de la ventana, ver host.mjs). */
    lifecycle: {
      foreground: () => sync.foreground(),
      background: () => sync.background(),
    },

    /** Detiene la sincronización y cierra la base. Después de esto cualquier llamada falla. */
    close: async () => {
      sync.stop();
      await sync.idle();
      await tidying;
      return exclusive(async () => {
        repos = null;
        db.close();
      });
    },
  };
}

/**
 * Llama al método `name` ("worlds.list") de los servicios. Es lo que hace el Worker con
 * cada mensaje, igual que el proceso principal de Electron con cada canal de IPC.
 */
export async function dispatch(services, name, args = []) {
  // Solo los métodos del contrato que tiene el teléfono: nada de llegar a close() ni a
  // propiedades heredadas.
  if (!MOBILE_METHODS.includes(name)) throw new Error(t('Esta función no está disponible ({name}).', { name }));
  const [ns, fn] = name.split('.');
  const target = Object.hasOwn(services, ns) ? services[ns] : null;
  if (!target || !Object.hasOwn(target, fn) || typeof target[fn] !== 'function') {
    throw new Error(t('Esta función no está disponible ({name}).', { name }));
  }
  return target[fn](...(Array.isArray(args) ? args : []));
}
