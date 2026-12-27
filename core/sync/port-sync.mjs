// Cuándo y cómo se sincroniza con un lugar al que se llega con operaciones asíncronas (`FolderPort`,
// folder-port.mjs): la carpeta del teléfono, con el plugin FolderAccess, y Google Drive en el
// teléfono y en la PC. Las carpetas de la PC van aparte, en platform/desktop/services.mjs: ahí el
// disco se lee directamente y se mira si algo cambia.
//
// - Leer y escribir va fuera de la cola de la base: si la nube tarda en bajar un archivo, el mapa
//   sigue respondiendo. Solo unir y aplicar (que es rápido) toma la cola.
// - Las vueltas de sincronización y las escrituras del archivo propio van en fila (una a la
//   vez y en orden): nunca se escribe un archivo viejo después de uno nuevo.
// - Antes de aplicar el borrado de un mundo o un cambio de generación que llegó de otro
//   dispositivo se hace una copia de la base (`pre-sync` o `pre-gen-change`): en el teléfono una
//   interna, en la PC un respaldo. Sin copia no se aplica nada.
// - Cuándo: al abrir (2 s después), cada 3 minutos y unos segundos después de un cambio local
//   (solo escribe el archivo propio). En el teléfono, además, al volver al frente y al irse al
//   fondo (escribe el archivo propio y deja de revisar). En la PC, al cerrar (escribe el propio).
// - Los datos de los mapas reales (real-map-sync.mjs) y las fotos de los marcadores (photo-sync.mjs) pasan fuera
//   de la fila, después de cada vuelta: ninguna los espera, y ellos sí esperan a la fila entre un archivo y otro.
//
// Sin Node ni DOM: corre en el Worker de los datos del teléfono y en el proceso principal de la PC.

import { SYNC_INSTALLS_KEY, SYNC_RECOVERED_KEY, SYNC_REVIVE_KEY } from '../db/sync.mjs';
import { NO_ACCESS_MESSAGE, folderErrorMessage, readFolder, readOwnDevice, readOwnFile, writeOwnFile } from './folder-port.mjs';
import { buildSyncFile, deviceIdFromFileName, serializeSyncFile, syncFileDataKey, syncFileName } from './format.mjs';
import { GOOGLE_LABEL, googleError, isGooglePlace } from './google-drive.mjs';
import { parseReviveRecord, planSync } from './merge.mjs';
import { MAP_FILE_TIMEOUT_MS } from './real-map-sync.mjs';
import { blockedMessage, collectRemotes, oldInstalls, parseInstallRecord, safetyKindFor, withConflicts } from './round.mjs';
import { t } from '../i18n/index.mjs';

/** Tiempos de la sincronización en segundo plano (ms). */
export const PORT_SYNC_TIMING = Object.freeze({
  start: 2_000, // después de abrir la app
  resume: 1_500, // después de volver al frente
  interval: 3 * 60_000, // revisión periódica mientras está al frente
  write: 4_000, // después de un cambio local, para escribir el archivo propio
  retry: 30_000, // si algo falló (la nube seguía cargando la carpeta, por ejemplo)
});

const NO_FOLDER = Object.freeze({
  accepts: () => false,
  label: () => '',
  get unavailable() {
    return t('Aquí solo se puede sincronizar con Google.');
  },
});

/**
 * El lugar elegido, como lo usan los mapas reales y las fotos.
 * @param {import('./folder-port.mjs').FolderPort} port
 * @returns {import('./real-map-sync.mjs').MapPlace}
 */
function mapPlace(port, uri) {
  const options = { timeoutMs: MAP_FILE_TIMEOUT_MS };
  const { remove } = port;
  return {
    list: () => port.list(uri),
    read: (name, id) => port.read(uri, name, id, options),
    write: (name, text, { isNew = false } = {}) => port.write(uri, name, text, { ...options, isNew }),
    remove: remove ? (file) => remove(uri, file) : null,
  };
}

/** El error de cuando se perdió el permiso para el lugar elegido. */
const noAccess = (uri, message = NO_ACCESS_MESSAGE()) => (isGooglePlace(uri) ? googleError('NO_ACCESS') : new Error(message));

/**
 * @param {{
 *   folder?: import('./folder-port.mjs').FolderPort|null,
 *   folderKind?: { accepts: (uri: string) => boolean, label: (uri: string, info?: any) => string, unavailable: string },
 *   google?: import('./folder-port.mjs').FolderPort|null,
 *   deviceId: string,
 *   appVersion: string,
 *   now: () => Date,
 *   exclusive: <T>(fn: () => Promise<T>) => Promise<T>,
 *   repos: () => import('../db/repositories.mjs').Repositories,
 *   getEngine: () => Promise<any>,
 *   safetyCopy: ((kind: string) => Promise<void>)|null,
 *   realMaps?: ReturnType<typeof import('./real-map-sync.mjs').createRealMapSync>|null,
 *   photos?: ReturnType<typeof import('./photo-sync.mjs').createPhotoSync>|null,
 *   timing?: Partial<typeof PORT_SYNC_TIMING>,
 * }} options
 *   - folder: la carpeta que se elige en el teléfono (null en la PC y en el navegador).
 *   - folderKind: qué valores de `syncFolder` son de esa carpeta, cómo se muestra, y qué decir si no hay.
 *   - google: la carpeta oculta de Google Drive (ADR 0019), con las mismas operaciones; null si no hay.
 *   - exclusive: la cola de la base de los servicios.
 *   - safetyCopy: copia de la base antes de un cambio grande. Se llama con la cola tomada.
 *   - realMaps, photos: quienes pasan los datos de los mapas reales y las fotos; null: no se pasan.
 */
export function createPortSync({
  folder: shared = null,
  folderKind = NO_FOLDER,
  google = null,
  deviceId,
  appVersion,
  now,
  exclusive,
  repos,
  getEngine,
  safetyCopy,
  realMaps = null,
  photos = null,
  timing: timingIn = {},
}) {
  const timing = { ...PORT_SYNC_TIMING, ...timingIn };
  const sync = {
    running: false,
    lastSyncAt: /** @type {string|null} */ (null),
    lastError: /** @type {string|null} */ (null),
    revision: 0,
    lastChanges: null,
    devices: [],
    /** Lo que se sabe de la carpeta, para mostrarla (el nombre se arma al pedirlo, en el idioma de ese momento). */
    info: /** @type {any} */ (null),
    /** Mundos que se juntaron en otro desde que se abrió la app (ADR 0014). */
    joined: /** @type {Array<{ name: string, into: string }>} */ ([]),
    /**
     * El último archivo propio escrito: carpeta, contenido y tamaño (para no reescribirlo igual).
     * `files`: cuántos archivos propios había; si al escribir no se pudieron borrar las copias, no se insiste.
     */
    written: { folder: /** @type {string|null} */ (null), key: /** @type {string|null} */ (null), size: /** @type {number|null} */ (null), files: 1 },
  };
  /** Copia de los ajustes de sincronización, para dar el estado sin esperar la cola. */
  let conf = { folder: /** @type {string|null} */ (null), deviceName: '' };

  /** Lo que pasa archivos aparte. */
  const movers = [realMaps, photos].filter((m) => m !== null);

  /** Con qué se lee y se escribe el lugar elegido: la carpeta o Google. */
  const portFor = (uri) => (isGooglePlace(uri) ? google : shared);

  /** No hay con qué usar ese lugar: el teléfono no tiene los servicios de Google, por ejemplo. */
  const missing = (uri) => (isGooglePlace(uri) ? googleError('OFF') : new Error(folderKind.unavailable));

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
    sync.info = null;
    for (const m of movers) m.reset();
    if (uri) refreshInfo(uri);
  }

  function refreshInfo(uri) {
    const folder = portFor(uri);
    if (!folder || isGooglePlace(uri)) return;
    folder
      .describe(uri)
      .then((info) => {
        if (conf.folder === uri) sync.info = info;
      })
      .catch(() => {});
  }

  /** Ajustes al abrir. */
  function init(settings) {
    conf = { folder: settings.syncFolder ?? null, deviceName: settings.deviceName };
    if (conf.folder) refreshInfo(conf.folder);
  }

  /** Después de guardar ajustes: si cambió la carpeta, empieza de cero; si cambió el nombre, reescribe el archivo. */
  function settingsChanged(settings) {
    const before = conf;
    conf = { folder: settings.syncFolder ?? null, deviceName: settings.deviceName };
    if (conf.folder !== before.folder) {
      resetFor(conf.folder);
      // El permiso de la carpeta anterior ya no hace falta (Android limita cuántos se guardan).
      if (before.folder) portFor(before.folder)?.forget(before.folder).catch(() => {});
      syncSoon(timing.resume);
    } else if (conf.deviceName !== before.deviceName) {
      writeSoon();
    }
  }

  /** Revisa la carpeta antes de guardarla en los ajustes. */
  async function checkFolder(uri) {
    const folder = portFor(uri);
    if (!folder) throw missing(uri);
    if (!isGooglePlace(uri) && !folderKind.accepts(uri)) throw new Error(t('Elige la carpeta con el botón «Elegir carpeta…».'));
    let ok = false;
    try {
      ok = await folder.access(uri);
    } catch (error) {
      throw new Error(folderErrorMessage(error, t('No se pudo revisar la carpeta.')));
    }
    if (!ok) throw noAccess(uri, t('Bedrock Atlas no tiene permiso para usar esa carpeta. Elígela otra vez.'));
  }

  // ---------------------------------------------------------------- archivo propio

  /**
   * Escribe el archivo de este dispositivo si no dice lo mismo que la base: porque algo cambió
   * aquí o porque alguien lo borró, lo cambió o lo duplicó en la carpeta. Va en la fila.
   * @param {{ own?: import('./folder-port.mjs').FolderFile[] }} [options] los archivos propios que hay, si se acaba de leer la carpeta
   */
  async function writeOwn({ own } = {}) {
    const uri = conf.folder;
    const folder = portFor(uri);
    if (!uri || !folder) return false;
    const file = await exclusive(async () => {
      if (repos().meta.get(SYNC_RECOVERED_KEY)) return null; // primero hay que unir lo que tiene (syncOnce)
      return buildSyncFile({
        appVersion,
        device: { id: deviceId, name: conf.deviceName },
        writtenAt: now().toISOString(),
        state: repos().sync.exportState(),
      });
    });
    if (!file) return false;
    const key = syncFileDataKey(file);
    const written = sync.written.folder === uri ? sync.written : { folder: uri, key: null, size: null, files: 1 };
    const main = own?.find((f) => f.name === syncFileName(deviceId));
    const gone = own !== undefined && !main;
    const copies = (own?.length ?? 0) > written.files;
    // Sin tamaño (algunas nubes no lo dicen) cuenta como igual.
    const touched = main !== undefined && written.size !== null && Number(main.size) > 0 && Number(main.size) !== written.size;
    const emptied = main !== undefined && written.size !== null && Number(main.size) === 0;
    if (!gone && !copies) {
      if (written.key === key && !touched && !emptied) return false;
      if (written.key === null || touched || emptied) {
        // Recién abierta la app, o el archivo cambió en la carpeta: si dice lo mismo, no se toca.
        const onDisk = await readOwnFile(folder, uri, deviceId);
        if (onDisk && syncFileDataKey(onDisk) === key) {
          if (conf.folder === uri) sync.written = { ...written, key, size: main ? Number(main.size) : written.size };
          return false;
        }
      }
    }
    const result = await writeOwnFile(folder, uri, deviceId, serializeSyncFile(file));
    if (conf.folder === uri) sync.written = { folder: uri, key, size: Number(result?.size) || null, files: Math.max(1, own?.length ?? written.files) };
    return true;
  }

  // ---------------------------------------------------------------- una vuelta

  /**
   * Lee los archivos de los demás, une, aplica y escribe el propio. Va en la fila. Nunca lanza.
   * @param {{ force?: boolean }} [options] force: lo pidió el usuario
   */
  async function syncOnce({ force = false } = {}) {
    const uri = conf.folder;
    const folder = portFor(uri);
    if (!uri) return;
    sync.running = true;
    try {
      if (!folder) throw missing(uri);
      let ok;
      try {
        ok = await folder.access(uri);
      } catch (error) {
        throw new Error(folderErrorMessage(error, t('No se pudo revisar la carpeta de sincronización.')));
      }
      if (!ok) throw noAccess(uri);
      const { entries, own, files } = await readFolder(folder, uri, deviceId);
      const engine = await getEngine();
      const knownGenVersions = new Set(engine.versions.map((v) => v.name));
      const { remotes, devices } = collectRemotes(entries, { knownGenVersions, previous: sync.devices });
      if (own.length && (await exclusive(async () => Boolean(repos().meta.get(SYNC_RECOVERED_KEY))))) {
        // La base se dañó y se recuperó: lo que este dispositivo había escrito es una fuente más.
        const before = await readOwnDevice(folder, uri, deviceId, own);
        const mine = collectRemotes(before ? [before] : [], { knownGenVersions });
        // Lo que no se entiende tampoco se pisa.
        if (before && mine.remotes.length < before.files.length) throw new Error(mine.devices[0].problem);
        remotes.push(...mine.remotes);
      }

      const result = await exclusive(async () => {
        if (conf.folder !== uri) return null; // cambió la carpeta mientras se leía
        const rep = repos();
        const revive = parseReviveRecord(rep.meta.get(SYNC_REVIVE_KEY));
        const plan = planSync({ local: rep.sync.exportState(), remotes, now: now().toISOString(), revive, removed: rep.sync.removedState() });
        let blocked = null;
        const kind = safetyKindFor(plan);
        if (kind) {
          // Nunca se borra un mundo ni se cambia una generación sin una copia de antes.
          try {
            if (!safetyCopy) throw new Error(t('No se pudo hacer la copia de seguridad interna.'));
            await safetyCopy(kind);
          } catch (error) {
            blocked = blockedMessage(error);
          }
        }
        if (!blocked && plan.hasWork) rep.sync.applyPlan(plan);
        if (!blocked) rep.meta.set(SYNC_RECOVERED_KEY, null);
        return { plan, blocked };
      });
      if (!result) return;

      const { plan, blocked } = result;
      // Antes de escribir: si eso falla, la interfaz igual tiene que mostrar lo que ya llegó.
      if (!blocked && plan.changed) {
        sync.revision++;
        sync.lastChanges = { ...plan.summary };
        sync.joined.push(...plan.worlds.join.map((j) => ({ name: j.name, into: j.intoName })));
      }
      sync.devices = withConflicts(devices, plan.conflicts);
      await writeOwn({ own });
      if (!blocked) await dropOldInstalls(uri, folder, { entries, files });

      sync.lastError = blocked;
      if (!blocked) sync.lastSyncAt = now().toISOString();
      passFiles({ files, remotes: blocked ? null : remotes, force });
    } catch (error) {
      failed(error);
    } finally {
      sync.running = false;
    }
  }

  /**
   * Quita de la nube las instalaciones anteriores de este dispositivo (oldInstalls, ADR 0034). Va después de
   * unir lo suyo y de escribir el archivo propio: lo que tenían ya está en este. Si no se puede, se intenta en
   * otra vuelta: al usuario no le estorba.
   * @param {{ entries: import('./round.mjs').FolderEntry[], files: import('./folder-port.mjs').FolderFile[] }} read lo que se leyó en esta vuelta
   */
  async function dropOldInstalls(uri, folder, { entries, files }) {
    if (!folder.remove) return; // en la carpeta del teléfono no se puede borrar
    const record = await exclusive(async () => {
      const { meta } = repos();
      const known = parseInstallRecord(meta.get(SYNC_INSTALLS_KEY));
      if (known) return known;
      const first = { since: now().toISOString(), gone: [] };
      meta.set(SYNC_INSTALLS_KEY, JSON.stringify(first));
      return first;
    });
    for (const { deviceId: id, files: read } of oldInstalls(entries, sync.devices, { deviceName: conf.deviceName, now: now(), record })) {
      const theirs = files.filter((f) => deviceIdFromFileName(f.name) === id);
      if (theirs.length !== read?.length) continue; // hay una copia que no se pudo leer
      try {
        for (const file of theirs) {
          if (conf.folder !== uri) return;
          await folder.remove(uri, file);
        }
      } catch {
        return;
      }
      record.gone.push(id);
      await exclusive(async () => repos().meta.set(SYNC_INSTALLS_KEY, JSON.stringify(record)));
      sync.devices = sync.devices.filter((d) => d.deviceId !== id);
    }
  }

  /**
   * Pasa los datos de los mapas reales y las fotos que falten, sin esperarlos. Siempre después de escribir el archivo
   * propio: así los demás ya saben que se usan.
   * @param {Partial<import('./real-map-sync.mjs').MapRound>} [round] lo que se leyó en esta vuelta
   */
  function passFiles(round = {}) {
    const uri = conf.folder;
    const folder = portFor(uri);
    if (!foreground || stopped || !uri || !folder) return;
    const place = mapPlace(folder, uri);
    const about = { ...round, deviceId, onArrived: () => sync.revision++ };
    const inTurn = async (fn) => {
      await lane; // la sincronización normal va primero
      return exclusive(async () => fn());
    };
    realMaps?.run(place, { ...about, wanted: () => inTurn(() => repos().worlds.realMapIds()) });
    photos?.run(place, { ...about, wanted: () => inTurn(() => repos().markers.usedPhotos()) });
  }

  /** Anota el error y vuelve a intentar pronto, si la app sigue al frente. */
  function failed(error) {
    sync.lastError = String(error?.message ?? error);
    syncSoon(timing.retry);
  }

  /** @returns {import('../../core/api/contract.mjs').SyncStatus} */
  function status() {
    const uri = conf.folder;
    // Si no hay con qué usar el lugar elegido, se dice sin esperar a intentarlo.
    const lastError = uri && !portFor(uri) ? missing(uri).message : sync.lastError;
    return {
      state: !uri ? 'off' : sync.running ? 'syncing' : lastError ? 'error' : 'idle',
      folder: uri,
      folderLabel: uri ? (isGooglePlace(uri) ? GOOGLE_LABEL : folderKind.label(uri, sync.info)) : null,
      suggestedFolder: null,
      deviceId,
      deviceName: conf.deviceName,
      lastSyncAt: uri ? sync.lastSyncAt : null,
      lastError: uri ? lastError : null,
      revision: sync.revision,
      lastChanges: sync.lastChanges ? { ...sync.lastChanges } : null,
      devices: uri ? sync.devices.map((d) => ({ ...d })) : [],
      joined: sync.joined.map((j) => ({ ...j })),
      ...((uri && realMaps?.status()) || { realMaps: null, realMapsError: null }),
      ...((uri && photos?.status()) || { photos: null, photosError: null }),
    };
  }

  // ---------------------------------------------------------------- cuándo

  let background = false;
  let foreground = true;
  let stopped = false;
  const timers = { soon: null, write: null, interval: null };

  function syncSoon(delay) {
    if (!background || !foreground || !conf.folder) return;
    clearTimeout(timers.soon);
    timers.soon = setTimeout(() => inLane(syncOnce), delay);
    timers.soon.unref?.();
  }

  function writeSoon() {
    if (!background || !conf.folder) return;
    clearTimeout(timers.write);
    timers.write = setTimeout(async () => {
      if (await inLane(safeWrite)) passFiles(); // si se ligó un mapa real o se puso una foto, salen ya
    }, timing.write);
    timers.write.unref?.();
  }

  /** @returns {Promise<boolean>} si el archivo propio quedó al día */
  async function safeWrite() {
    try {
      await writeOwn();
      return true;
    } catch (error) {
      failed(error);
      return false;
    }
  }

  function startInterval() {
    clearInterval(timers.interval);
    timers.interval = setInterval(() => inLane(syncOnce), timing.interval);
    timers.interval.unref?.();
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
      if (!conf.folder && !shared && !google) throw missing(null);
      if (!conf.folder) throw new Error(t('La sincronización está apagada: primero conecta Google o elige una carpeta.'));
      await inLane(() => syncOnce({ force: true }));
      return status();
    },

    /** Sincroniza en un momento (después de restaurar un respaldo). */
    soon: () => syncSoon(timing.resume),

    /** Después de un cambio del usuario: escribir el archivo propio dentro de un rato. */
    afterChange: () => writeSoon(),

    /** Escribe ya el archivo propio, si hace falta (al cerrar la app). Nunca falla. */
    flush: () => {
      for (const m of movers) m.pause(); // que no compitan por la conexión
      clearTimeout(timers.write);
      return conf.folder ? inLane(safeWrite) : Promise.resolve();
    },

    /** Empieza la sincronización en segundo plano (la app de verdad; las pruebas usan `now()`). */
    start() {
      if (background || (!shared && !google)) return;
      background = true;
      stopped = false;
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
      for (const m of movers) m.pause();
      clearTimers();
      if (!background) return Promise.resolve();
      return inLane(safeWrite);
    },

    /** Detiene los temporizadores (al cerrar). */
    stop() {
      background = false;
      stopped = true;
      for (const m of movers) m.pause();
      clearTimers();
    },

    /** Espera a que termine lo que está en la fila (para pruebas y para cerrar). */
    idle: () => inLane(async () => {}),
  };
}
