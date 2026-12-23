// Sincronización por carpeta en el teléfono (ADR 0009, docs/android.md): la misma que en la PC
// (formato y unión de core/sync, aplicar con core/db/sync.mjs), con lo propio del teléfono:
//
// - La carpeta se lee y se escribe con el plugin FolderAccess, que corre en la ventana
//   (sync-folder.mjs, host.mjs). Esa parte va fuera de la cola de la base: si el proveedor de
//   OneDrive tarda en bajar un archivo, el mapa sigue respondiendo. Solo unir y aplicar
//   (que es rápido) toma la cola.
// - Las vueltas de sincronización y las escrituras del archivo propio van en fila (una a la
//   vez y en orden): nunca se escribe un archivo viejo después de uno nuevo.
// - Antes de aplicar el borrado de un mundo o un cambio de generación que llegó de otro
//   dispositivo se hace una copia interna de la base (`pre-sync` o `pre-gen-change`). Sin
//   copia no se aplica nada.
// - Cuándo: al abrir (2 s después), al volver al frente, cada 3 minutos mientras está al
//   frente, unos segundos después de un cambio local (solo escribe el archivo propio) y al
//   irse al fondo (escribe el archivo propio).
//
// Sin Node ni DOM: corre en el Worker de los datos y en las pruebas con Node.

import { SYNC_REVIVE_KEY } from '../../core/db/sync.mjs';
import {
  blockedMessage,
  buildSyncFile,
  collectRemotes,
  parseReviveRecord,
  planSync,
  safetyKindFor,
  serializeSyncFile,
  syncFileDataKey,
} from '../../core/sync/index.mjs';
import { NO_ACCESS_MESSAGE, folderErrorMessage, folderLabel, isTreeUri, readFolder, readOwnFile, writeOwnFile } from './sync-folder.mjs';

/** Tiempos de la sincronización en segundo plano (ms). */
export const MOBILE_SYNC_TIMING = Object.freeze({
  start: 2_000, // después de abrir la app
  resume: 1_500, // después de volver al frente
  interval: 3 * 60_000, // revisión periódica mientras está al frente
  write: 4_000, // después de un cambio local, para escribir el archivo propio
});

export const SYNC_UNAVAILABLE = 'La sincronización solo funciona en la app del teléfono (aquí no está el selector de carpetas).';

/**
 * @param {{
 *   folder: import('./sync-folder.mjs').FolderPort|null,
 *   deviceId: string,
 *   appVersion: string,
 *   now: () => Date,
 *   exclusive: <T>(fn: () => Promise<T>) => Promise<T>,
 *   repos: () => import('../../core/db/repositories.mjs').Repositories,
 *   getEngine: () => Promise<any>,
 *   safetyCopy: ((kind: string) => Promise<void>)|null,
 *   timing?: Partial<typeof MOBILE_SYNC_TIMING>,
 * }} options
 *   - folder: el plugin de la carpeta (null en el navegador: la sincronización no está).
 *   - exclusive: la cola de la base de los servicios.
 *   - safetyCopy: copia interna de la base (platform/mobile/sqlite.mjs).
 */
export function createMobileSync({ folder, deviceId, appVersion, now, exclusive, repos, getEngine, safetyCopy, timing: timingIn = {} }) {
  const timing = { ...MOBILE_SYNC_TIMING, ...timingIn };
  const sync = {
    running: false,
    lastSyncAt: /** @type {string|null} */ (null),
    lastError: /** @type {string|null} */ (null),
    revision: 0,
    lastChanges: null,
    devices: [],
    label: /** @type {string|null} */ (null),
    /** Carpeta y contenido del último archivo propio escrito (para no reescribirlo igual). */
    written: { folder: /** @type {string|null} */ (null), key: /** @type {string|null} */ (null) },
  };
  /** Copia de los ajustes de sincronización, para dar el estado sin esperar la cola. */
  let conf = { folder: /** @type {string|null} */ (null), deviceName: '' };

  let lane = Promise.resolve();
  /** Vueltas de sincronización y escrituras del archivo propio: una a la vez, en orden. */
  function inLane(fn) {
    const run = lane.then(() => fn());
    lane = run.catch(() => {});
    return run;
  }

  // ---------------------------------------------------------------- ajustes

  function resetFor(uri) {
    sync.lastSyncAt = null;
    sync.lastError = null;
    sync.lastChanges = null;
    sync.devices = [];
    sync.label = null;
    if (uri) refreshLabel(uri);
  }

  function refreshLabel(uri) {
    if (!folder) return;
    folder
      .describe(uri)
      .then((info) => {
        if (conf.folder === uri) sync.label = folderLabel(uri, info);
      })
      .catch(() => {});
  }

  /** Ajustes al abrir. */
  function init(settings) {
    conf = { folder: settings.syncFolder ?? null, deviceName: settings.deviceName };
    if (conf.folder) refreshLabel(conf.folder);
  }

  /** Después de guardar ajustes: si cambió la carpeta, empieza de cero; si cambió el nombre, reescribe el archivo. */
  function settingsChanged(settings) {
    const before = conf;
    conf = { folder: settings.syncFolder ?? null, deviceName: settings.deviceName };
    if (conf.folder !== before.folder) {
      resetFor(conf.folder);
      // El permiso de la carpeta anterior ya no hace falta (Android limita cuántos se guardan).
      if (before.folder && folder) folder.forget(before.folder).catch(() => {});
      syncSoon(timing.resume);
    } else if (conf.deviceName !== before.deviceName) {
      writeSoon();
    }
  }

  /** Revisa la carpeta antes de guardarla en los ajustes. */
  async function checkFolder(uri) {
    if (!folder) throw new Error(SYNC_UNAVAILABLE);
    if (!isTreeUri(uri)) throw new Error('Elige la carpeta con el botón «Elegir carpeta…».');
    let ok = false;
    try {
      ok = await folder.access(uri);
    } catch (error) {
      throw new Error(folderErrorMessage(error, 'No se pudo revisar la carpeta'));
    }
    if (!ok) throw new Error('Bedrock Atlas no tiene permiso para usar esa carpeta. Elígela otra vez.');
  }

  // ---------------------------------------------------------------- archivo propio

  /**
   * Escribe el archivo de este dispositivo si su contenido cambió. Va en la fila.
   * @param {{ ownPresent?: boolean }} [options] si se sabe, ¿está el archivo propio en la carpeta?
   */
  async function writeOwn({ ownPresent } = {}) {
    const uri = conf.folder;
    if (!uri || !folder) return false;
    const file = await exclusive(async () =>
      buildSyncFile({
        appVersion,
        device: { id: deviceId, name: conf.deviceName },
        writtenAt: now().toISOString(),
        state: repos().sync.exportState(),
      }),
    );
    const key = syncFileDataKey(file);
    const known = sync.written.folder === uri ? sync.written.key : null;
    if (known === key && ownPresent !== false) return false;
    if (known === null && ownPresent !== false) {
      // Recién abierta la app: si el archivo de la carpeta ya dice lo mismo, no se toca.
      const onDisk = await readOwnFile(folder, uri, deviceId);
      if (onDisk && syncFileDataKey(onDisk) === key) {
        sync.written = { folder: uri, key };
        return false;
      }
    }
    await writeOwnFile(folder, uri, deviceId, serializeSyncFile(file));
    if (conf.folder === uri) sync.written = { folder: uri, key };
    return true;
  }

  // ---------------------------------------------------------------- una vuelta

  /** Lee los archivos de los demás, une, aplica y escribe el propio. Va en la fila. Nunca lanza. */
  async function syncOnce() {
    const uri = conf.folder;
    if (!uri || !folder) return;
    sync.running = true;
    try {
      let ok;
      try {
        ok = await folder.access(uri);
      } catch (error) {
        throw new Error(folderErrorMessage(error, 'No se pudo revisar la carpeta de sincronización'));
      }
      if (!ok) throw new Error(NO_ACCESS_MESSAGE);
      const { entries, ownPresent } = await readFolder(folder, uri, deviceId);
      const engine = await getEngine();
      const knownGenVersions = new Set(engine.versions.map((v) => v.name));
      const { remotes, devices } = collectRemotes(entries, { knownGenVersions, previous: sync.devices });

      const result = await exclusive(async () => {
        if (conf.folder !== uri) return null; // cambió la carpeta mientras se leía
        const rep = repos();
        const revive = parseReviveRecord(rep.meta.get(SYNC_REVIVE_KEY));
        const plan = planSync({ local: rep.sync.exportState(), remotes, now: now().toISOString(), revive });
        let blocked = null;
        const kind = safetyKindFor(plan);
        if (kind) {
          // Nunca se borra un mundo ni se cambia una generación sin una copia de antes.
          try {
            if (!safetyCopy) throw new Error('No se pudo hacer la copia de seguridad interna.');
            await safetyCopy(kind);
          } catch (error) {
            blocked = blockedMessage(error);
          }
        }
        if (!blocked) {
          if (plan.hasWork) rep.sync.applyPlan(plan);
          rep.meta.set(SYNC_REVIVE_KEY, null);
        }
        return { plan, blocked };
      });
      if (!result) return;

      await writeOwn({ ownPresent });
      sync.devices = devices;
      sync.lastError = result.blocked;
      if (!result.blocked) {
        sync.lastSyncAt = now().toISOString();
        if (result.plan.changed) {
          sync.revision++;
          sync.lastChanges = { ...result.plan.summary };
        }
      }
    } catch (error) {
      sync.lastError = String(error?.message ?? error);
    } finally {
      sync.running = false;
    }
  }

  /** @returns {import('../../core/api/contract.mjs').SyncStatus} */
  function status() {
    const uri = conf.folder;
    return {
      state: !uri ? 'off' : sync.running ? 'syncing' : sync.lastError ? 'error' : 'idle',
      folder: uri,
      folderLabel: uri ? (sync.label ?? folderLabel(uri)) : null,
      suggestedFolder: null,
      deviceId,
      deviceName: conf.deviceName,
      lastSyncAt: uri ? sync.lastSyncAt : null,
      lastError: uri ? sync.lastError : null,
      revision: sync.revision,
      lastChanges: sync.lastChanges ? { ...sync.lastChanges } : null,
      devices: uri ? sync.devices.map((d) => ({ ...d })) : [],
    };
  }

  // ---------------------------------------------------------------- cuándo

  let background = false;
  let foreground = true;
  const timers = { soon: null, write: null, interval: null };

  function syncSoon(delay) {
    if (!background || !foreground || !conf.folder) return;
    clearTimeout(timers.soon);
    timers.soon = setTimeout(() => inLane(syncOnce), delay);
  }

  function writeSoon() {
    if (!background || !conf.folder) return;
    clearTimeout(timers.write);
    timers.write = setTimeout(() => inLane(safeWrite), timing.write);
  }

  async function safeWrite() {
    try {
      await writeOwn();
    } catch (error) {
      sync.lastError = String(error?.message ?? error);
    }
  }

  function startInterval() {
    clearInterval(timers.interval);
    timers.interval = setInterval(() => inLane(syncOnce), timing.interval);
  }

  function clearTimers() {
    clearTimeout(timers.soon);
    clearTimeout(timers.write);
    clearInterval(timers.interval);
    timers.soon = timers.write = timers.interval = null;
  }

  return {
    init,
    settingsChanged,
    checkFolder,
    status,

    /** "Sincronizar ahora". */
    now: async () => {
      if (!folder) throw new Error(SYNC_UNAVAILABLE);
      if (!conf.folder) throw new Error('La sincronización está apagada: primero elige una carpeta.');
      await inLane(syncOnce);
      return status();
    },

    /** Después de un cambio del usuario: escribir el archivo propio dentro de un rato. */
    afterChange: () => writeSoon(),

    /** Empieza la sincronización en segundo plano (la app de verdad; las pruebas usan `now()`). */
    start() {
      if (background || !folder) return;
      background = true;
      syncSoon(timing.start);
      startInterval();
    },

    /** La app volvió al frente: sincroniza pronto y sigue revisando cada pocos minutos. */
    foreground() {
      foreground = true;
      if (!background) return;
      syncSoon(timing.resume);
      startInterval();
    },

    /** La app se fue al fondo: deja de revisar y escribe el archivo propio ya. */
    background() {
      foreground = false;
      clearTimers();
      if (!background) return Promise.resolve();
      return inLane(safeWrite);
    },

    /** Detiene los temporizadores (al cerrar). */
    stop() {
      background = false;
      clearTimers();
    },

    /** Espera a que termine lo que está en la fila (para pruebas y para cerrar). */
    idle: () => inLane(async () => {}),
  };
}
