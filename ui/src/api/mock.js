// Versión en memoria de la API de la app (`window.atlas`), con datos de ejemplo.
//
// Implementa todo el contrato de core/api/contract.mjs. Se usa:
// - en el navegador, al desarrollar la interfaz sin Electron;
// - en el proceso principal, mientras no exista platform/desktop/services.mjs;
// - en las pruebas.
// Por eso no usa nada del DOM ni de Node. Nada de esto se guarda: al cerrar, se pierde.
//
// Se porta como la de verdad: valida con las mismas funciones (core/db) y platform/contract.test.mjs
// corre las mismas pruebas contra las dos y la del teléfono.

import { MOBILE_CAPABILITIES, WEB_CAPABILITIES } from '../../../core/api/capabilities.mjs';
import { STRUCTURE_STATUS } from '../../../core/api/contract.mjs';
import { backupDeviceTag, backupsToRotate, compareNewestFirst, formatBackupName, isOwnBackup, parseBackupName } from '../../../core/backup/index.mjs';
import { parseMarker, parseMarkerIds, parseMarkerPatch, parseMarkers } from '../../../core/db/markers.mjs';
import { markKey, mergeMark, parseMarkBatch, photosChangedAt } from '../../../core/db/marks.mjs';
import { createPhotos } from '../../../core/db/photos.mjs';
import { searchTerms, shorten } from '../../../core/db/search.mjs';
import { DEFAULT_SETTINGS, parseSettings } from '../../../core/db/settings.mjs';
import { parseSnapshot } from '../../../core/db/snapshots.mjs';
import { DIMENSIONS, WORLD_NAME_MAX, gameVersionText, oneOf, requireObject } from '../../../core/db/validate.mjs';
import { isSameLocalWorld, parseWorld, parseWorldPatch } from '../../../core/db/worlds.mjs';
import {
  buildWorldFile,
  importedWorldName,
  isAnnotatedMark,
  isNewer,
  parseWorldFile,
  planImport,
  serializeWorldFile,
  withWorldFileExtension,
  worldFileCounts,
} from '../../../core/worlds/atlas-file.mjs';
import {
  DEVICE_NAME_MAX,
  GOOGLE_LABEL,
  GOOGLE_PLACE,
  applySyncPlan,
  buildSyncFile,
  collectRemotes,
  deviceIdFromFileName,
  isDeviceId,
  isGooglePlace,
  onePerDevice,
  parseSyncFile,
  planSync,
  reviveRecord,
  safetyKindFor,
  serializeSyncFile,
  syncFileDataKey,
  syncFileName,
  withConflicts,
} from '../../../core/sync/index.mjs';
import { infoOf, referenceOf } from '../../../core/real-map/index.mjs';
import { photosText } from '../../../core/photos/format.mjs';
import { createMemoryPhotoStore } from '../../../core/photos/store.mjs';
import { sameArea } from '../../../core/zones/area.mjs';
import { t } from '../../../core/i18n/index.mjs';
import { normalizeGameVersion } from '../../../core/worlds/game-version.mjs';
import { toSeed } from '../../../engine/index.mjs';
import { compareVersions, genForGame, loadGenVersions } from './generations.js';
import { sampleRealMap } from './mock-real-map.mjs';
import { encodePng } from './png.js';

const DEFAULT_NEWEST_GEN = '26.60';
const MB = 1024 * 1024;
const SUGGESTED_SYNC_FOLDER = 'C:\\Users\\Usuario\\OneDrive\\Bedrock Atlas\\Sincronización';
const GB = 1024 * MB;
const SAMPLE_FOLDER = 'D:\\Respaldos\\Bedrock Atlas';
const FULL_PATH = /^([a-z]:[\\/]|\\\\|\/)/i;

/**
 * @typedef {object} MockOptions
 * @property {() => Date} [now]               Reloj (para pruebas).
 * @property {boolean} [empty]                Empieza sin datos de ejemplo.
 * @property {string} [version]               Versión de la app que informa `app.info()`.
 * @property {string} [dataDir]               Carpeta de datos que informa `app.info()`.
 * @property {() => Promise<string[]>} [genVersions]  Generaciones conocidas (por defecto, las del motor).
 * @property {Map<string, string>} [files]    "Disco" de archivos exportados y de la carpeta de sincronización
 *                                             (ruta → texto); si dos API comparten el mismo, se pueden sincronizar.
 * @property {string} [deviceId]              Id de este "dispositivo" para la sincronización (UUID).
 * @property {string} [deviceName]            Nombre del dispositivo por defecto.
 * @property {boolean} [missingBackupFolder]  La carpeta de respaldos que ya se usaba no está.
 * @property {number} [realMapDelay]           Cuánto tarda cada paso al «leer» una copia del mundo, en ms (20 pasos).
 * @property {boolean} [phone]                Se presenta como el teléfono: sin respaldos ni archivos, y sin
 *                                             la promesa del sistema de cuidar los datos.
 * @property {string} [newVersion]            La versión nueva que ya se puede descargar (Android).
 * @property {boolean} [playing]              El jugador del mundo de la PC camina hacia su base y el juego guarda cada tanto.
 */

/** Casos para ver en el navegador, además del normal: `http://localhost:5173/?ejemplo=sin-carpeta`. */
export const SAMPLE_CASES = Object.freeze({
  'sin-carpeta': { missingBackupFolder: true },
  telefono: { phone: true },
  'version-nueva': { phone: true, newVersion: '9.9.0' }, // el aviso de Android
  jugando: { playing: true }, // para la ventana compañera: ?ventana=companera&ejemplo=jugando
  web: { web: true }, // también lee un enlace compartido: ?ejemplo=web#seed=…
});

/**
 * Crea una API en memoria con la misma forma que `window.atlas`.
 * @param {MockOptions} [options]
 */
export function createMockAtlas(options = {}) {
  const now = options.now ?? (() => new Date());
  /** Ahora, o un milisegundo después de lo que se reemplaza si eso trae una fecha más nueva (ADR 0014). */
  const nowIso = (...seen) => {
    const after = seen.map((s) => (s == null ? NaN : Date.parse(s) + 1)).filter(Number.isFinite);
    return new Date(Math.max(now().getTime(), ...after)).toISOString();
  };
  const genVersions = options.genVersions ?? defaultGenVersions;
  let counter = 0;
  const newId = (prefix) => `${prefix}-${(++counter).toString(36)}-${now().getTime().toString(36)}`;

  /** Todo el estado. Se clona completo para los respaldos. */
  const start = now();
  let state = options.empty ? emptyState() : sampleState(start);
  if (options.deviceName) state.settings.deviceName = String(options.deviceName).slice(0, DEVICE_NAME_MAX);
  const deviceId = isDeviceId(options.deviceId) ? options.deviceId : randomDeviceId();
  /** Los respaldos "en disco", cada uno con su carpeta. Los que tienen `problem` no se pueden leer. */
  let backups = options.empty ? [] : sampleBackups(start, state, deviceId);
  if (backups.length) state.backupStatus = { lastBackupAt: backups[0].createdAt, lastResult: 'ok', lastError: null };
  const missingFolder = options.missingBackupFolder ? state.settings.backupFolder : null;
  /** Archivos .atlas.json "en disco": ruta → texto. El último exportado es el que ofrece dialog.openFile. */
  const files = options.files ?? new Map();
  let lastFile = null;

  // Sincronización (ADR 0009): el archivo de cada dispositivo vive en `files`, en la carpeta elegida.
  const sync = { lastSyncAt: null, lastError: null, revision: 0, lastChanges: null, devices: [], joined: [], written: null, revive: null };

  /** Los mapas reales que hay «en este dispositivo»: id → índice. */
  const realMaps = new Map();
  /** Las fotos de los marcadores (ADR 0036) y de las estructuras (ADR 0042), con lo mismo que las demás. Entre dos API en memoria no viajan. */
  const meta = new Map();
  const photos = createPhotos({
    store: createMemoryPhotoStore(),
    repos: () => /** @type {any} */ ({
      meta: { get: (key) => meta.get(key) ?? null, set: (key, value) => void meta.set(key, value) },
      usedPhotos: () => new Map([...state.markers, ...state.marks].flatMap((m) => (m.photos ?? []).map((p) => [p.id, p.sizeBytes]))),
    }),
    exclusive: (fn) => fn(),
    now,
  });

  /** La lectura en curso. @type {{ canceled: boolean, step: 'reading'|'saving', done: number }|null} */
  let reading = null;

  /** Cómo está la ventana compañera. */
  let companion = { opacity: 1, mini: false };

  // ---------- utilidades internas ----------

  const clone = (v) => structuredClone(v);

  function findWorld(id) {
    const w = state.worlds.find((x) => x.id === id);
    if (!w) throw new Error(t('No existe ese mundo'));
    return w;
  }

  async function assertGenVersion(name) {
    if (typeof name !== 'string' || !name) throw new Error(t('Falta la versión de generación'));
    if (!(await genVersions()).includes(name)) throw new Error(t('La generación "{name}" no existe. Elige una de la lista.', { name }));
  }

  function withStats(w) {
    const marks = Object.fromEntries(STRUCTURE_STATUS.map((s) => [s, 0]));
    for (const m of state.marks) if (m.worldId === w.id) marks[m.status]++;
    const markers = state.markers.filter((m) => m.worldId === w.id).length;
    const { platformAt, realMapAt, ...world } = w; // esas dos fechas son solo de la sincronización
    return clone({ ...world, realMap: world.realMap ?? null, gameVersion: normalizeGameVersion(world.gameVersion), stats: { marks, markers } });
  }

  function publicMark(m) {
    const { worldId, photosAt, ...rest } = m; // esa fecha es solo de la sincronización
    return clone({ ...rest, added: Boolean(m.added), photos: m.photos ?? [] });
  }

  function publicMarker({ photosAt, ...m }) {
    return clone({ ...m, hidden: Boolean(m.hidden), photos: m.photos ?? [], area: m.area ?? null }); // esa fecha es solo de la sincronización
  }

  /** Guarda una marca. Sin await: marks.setMany puede dejar todo como estaba si una falla. */
  function putMark(worldId, input) {
    const key = markKey(input);
    const i = state.marks.findIndex((m) => sameMark(m, worldId, key));
    const previous = state.marks[i] ?? null;
    const tomb = state.deleted.marks.find((m) => sameMark(m, worldId, key));
    const merged = mergeMark(input, previous);
    const photosAt = photosChangedAt(merged, previous, tomb?.deletedAt, nowIso) ?? previous?.photosAt ?? null;
    const mark = { worldId, ...merged, photosAt, updatedAt: nowIso(previous?.updatedAt, tomb?.deletedAt) };
    if (previous) state.marks[i] = mark;
    else state.marks.push(mark);
    state.deleted.marks = state.deleted.marks.filter((m) => m !== tomb);
    return publicMark(mark);
  }

  /** Un marcador nuevo. */
  function newMarker(worldId, parsed, at) {
    return { id: newId('marker'), worldId, ...parsed, photosAt: parsed.photos.length ? at : null, createdAt: at, updatedAt: at };
  }

  function summary(s = state) {
    return {
      worlds: s.worlds.length,
      markers: s.markers.length,
      marks: s.marks.length,
      snapshots: s.snapshots.length,
    };
  }

  function estimateSize(s) {
    // Aproximado: los datos en texto más las fotos.
    const photos = s.snapshots.reduce((n, x) => n + x.png.length, 0);
    return JSON.stringify({ ...s, snapshots: s.snapshots.map(({ png, ...rest }) => rest) }).length + photos;
  }

  const folderMissing = () => state.settings.backupFolder === missingFolder;
  const missingMessage = () =>
    t('No se encuentra la carpeta de respaldos. Si la moviste o le cambiaste el nombre, elígela otra vez. Si está en la nube o en otro disco, revisa que esté conectada.');
  const inBackupFolder = () => (folderMissing() ? [] : backups.filter((b) => b.folder === state.settings.backupFolder).sort(compareNewestFirst));

  function makeBackup(kind) {
    const { backupFolder: folder, deviceName, backupKeep } = state.settings;
    if (folderMissing()) {
      const why = missingMessage();
      state.backupStatus = { ...state.backupStatus, lastResult: 'error', lastError: why };
      throw new Error(t('No se pudo hacer el respaldo en {target}: {why}', { target: folder, why }));
    }
    const backup = {
      ...backupFile(now(), kind, { id: deviceId, name: deviceName }, backups),
      folder,
      sizeBytes: estimateSize(state),
      summary: summary(),
      problem: null,
      data: clone(state),
    };
    backups.push(backup);
    if (kind === 'auto') {
      const old = new Set(backupsToRotate(inBackupFolder(), backupKeep, deviceId, backup.id));
      backups = backups.filter((b) => b.folder !== folder || !old.has(b.id));
    }
    state.backupStatus = { lastBackupAt: backup.createdAt, lastResult: 'ok', lastError: null };
    return publicBackup(backup);
  }

  function publicBackup(b) {
    const { id, kind, createdAt, sizeBytes, problem } = b;
    return clone({ id, kind, createdAt, device: b.device && { name: b.device.name, own: isOwnBackup(b, deviceId) }, sizeBytes, summary: b.summary, problem });
  }

  // ---------- sincronización ----------

  /** Guarda una lápida (si ya hay una más nueva, se queda esa). */
  function putTomb(list, same, tomb) {
    const i = list.findIndex(same);
    if (i < 0) list.push(tomb);
    else if (tomb.deletedAt > list[i].deletedAt) list[i] = tomb;
  }

  /** Lo que se sincroniza, con la forma de core/sync. */
  function syncState() {
    return {
      worlds: state.worlds.map((w) => ({ ...w, aliases: state.aliases[w.id] ?? [] })),
      marks: state.marks,
      markers: state.markers,
      deleted: state.deleted,
      snapshots: state.snapshots, // no viajan, pero si dos mundos se juntan se van con el que queda
    };
  }

  function setSyncState(next) {
    const aliases = {};
    const worlds = next.worlds.map(({ aliases: list, ...w }) => {
      if (list?.length) aliases[w.id] = [...list];
      return w;
    });
    const ids = new Set(worlds.map((w) => w.id));
    state = { ...state, worlds, marks: next.marks, markers: next.markers, deleted: next.deleted, aliases, snapshots: next.snapshots.filter((x) => ids.has(x.worldId)) };
  }

  const syncFolder = () => state.settings.syncFolder;
  const inFolder = (folder, name) => `${folder.replace(/[\\/]+$/, '')}\\${name}`;

  function writeOwnSyncFile() {
    const folder = syncFolder();
    const file = buildSyncFile({
      appVersion: options.version ?? '0.1.0',
      device: { id: deviceId, name: state.settings.deviceName },
      writtenAt: nowIso(),
      state: syncState(),
    });
    const key = syncFileDataKey(file);
    const path = inFolder(folder, syncFileName(deviceId));
    // Si alguien lo borró o lo cambió en la carpeta, se vuelve a escribir.
    if (sync.written?.path === path && sync.written.key === key && files.get(path) === sync.written.text) return;
    const text = serializeSyncFile(file);
    files.set(path, text);
    sync.written = { path, key, text };
  }

  /** Los archivos de los otros dispositivos que hay en la carpeta, uno por dispositivo. */
  function readOtherDevices(folder) {
    const prefix = inFolder(folder, '');
    const entries = [];
    for (const [path, text] of [...files].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
      if (!path.startsWith(prefix)) continue;
      const name = path.slice(prefix.length);
      const id = deviceIdFromFileName(name);
      if (!id || id === deviceId) continue;
      const entry = { deviceId: id, copy: name !== syncFileName(id), file: null, problem: null };
      try {
        entry.file = parseSyncFile(text, { expectedDeviceId: id });
      } catch (error) {
        entry.problem = error.message;
      }
      entries.push(entry);
    }
    return onePerDevice(entries);
  }

  async function syncNow() {
    const folder = syncFolder();
    if (!folder) throw new Error(t('La sincronización está apagada: primero conecta Google o elige una carpeta.'));
    try {
      await syncWith(folder);
    } catch (error) {
      sync.lastError = error.message; // como la de verdad: el error queda en el estado
    }
  }

  async function syncWith(folder) {
    const known = await genVersions().catch(() => null);
    const knownGenVersions = known ? new Set(known) : { has: () => true };
    const { remotes, devices } = collectRemotes(readOtherDevices(folder), { knownGenVersions, previous: sync.devices });
    const plan = planSync({ local: syncState(), remotes, now: nowIso(), revive: sync.revive });
    if (plan.hasWork) {
      const kind = safetyKindFor(plan);
      if (kind) makeBackup(kind);
      setSyncState(applySyncPlan(syncState(), plan));
    }
    if (plan.changed) {
      sync.revision++;
      sync.lastChanges = { ...plan.summary };
      sync.joined.push(...plan.worlds.join.map((j) => ({ name: j.name, into: j.intoName })));
    }
    sync.devices = withConflicts(devices, plan.conflicts);
    writeOwnSyncFile();
    sync.lastError = null;
    sync.lastSyncAt = nowIso();
  }

  function syncStatus() {
    const folder = syncFolder();
    return clone({
      state: folder ? (sync.lastError ? 'error' : 'idle') : 'off',
      folder,
      folderLabel: isGooglePlace(folder) ? GOOGLE_LABEL : null,
      suggestedFolder: SUGGESTED_SYNC_FOLDER,
      deviceId,
      deviceName: state.settings.deviceName,
      lastSyncAt: folder ? sync.lastSyncAt : null,
      lastError: folder ? sync.lastError : null,
      revision: sync.revision,
      lastChanges: sync.lastChanges,
      devices: folder ? sync.devices : [],
      realMaps: null,
      realMapsError: null,
      photos: null,
      photosError: null,
      joined: sync.joined,
    });
  }

  /** Lee y valida un archivo exportado en esta sesión, como haría la app con uno del disco. */
  async function readWorldFile(filePath) {
    const text = typeof filePath === 'string' ? files.get(filePath.trim()) : undefined;
    if (text === undefined) throw new Error('No se encontró el archivo. En el navegador solo se pueden importar los que exportaste en esta sesión.');
    const file = parseWorldFile(text);
    const known = await genVersions().catch(() => null);
    if (known) {
      const used = [file.world.genVersion, ...file.marks.map((m) => m.genVersion), ...file.snapshots.map((x) => x.genVersion)];
      const unknown = used.find((v) => !known.includes(v));
      if (unknown) {
        throw new Error(`Lo hizo una versión más nueva de la app: usa la generación ${unknown}, que esta versión todavía no conoce. Actualiza Bedrock Atlas para importarlo.`);
      }
    }
    return file;
  }

  // ---------- la API ----------

  return {
    app: {
      async info() {
        const versions = await genVersions().catch(() => [DEFAULT_NEWEST_GEN]);
        return {
          version: options.version ?? '0.1.0',
          newestGenVersion: versions[versions.length - 1] ?? DEFAULT_NEWEST_GEN,
          dataDir: options.dataDir ?? '(en memoria: datos de ejemplo)',
          ...(options.phone && { platform: 'android', capabilities: { ...MOBILE_CAPABILITIES, googleDrive: true }, dataProtected: false }),
          ...(options.web && { platform: 'web', capabilities: WEB_CAPABILITIES }),
        };
      },
      async showInFolder() {
        // En el navegador no hay Explorador: no hace nada.
      },
    },

    // La ventana la abre Electron. Lo demás sirve para dibujarla en el navegador (?ventana=companera).
    companion: {
      async open() {
        throw new Error(t('La ventana compañera solo se abre en la app de la PC.'));
      },
      async close() {
        throw new Error(t('La ventana compañera solo se abre en la app de la PC.'));
      },
      async state() {
        return clone(companion);
      },
      async update({ opacity = companion.opacity, mini = companion.mini } = {}) {
        companion = { opacity, mini };
        return clone(companion);
      },
    },

    updates: {
      async status() {
        const version = options.newVersion ?? null;
        return { state: version ? 'published' : 'unsupported', currentVersion: options.version ?? '0.1.0', version, progress: null, checkedAt: version && nowIso(), error: null };
      },
      async check() {
        return this.status();
      },
      async install() {
        throw new Error('Las actualizaciones solo funcionan en la app instalada');
      },
    },

    worlds: {
      async list() {
        return state.worlds
          .slice()
          .sort((a, b) => byText(b.lastOpenedAt ?? b.createdAt, a.lastOpenedAt ?? a.createdAt) || byText(a.name, b.name))
          .map(withStats);
      },

      async get(id) {
        const w = state.worlds.find((x) => x.id === id);
        return w ? withStats(w) : null;
      },

      async detectLocal({ sizes = true } = {}) {
        const mine = (d) => state.worlds.find((w) => sameFolder(w.sourceFolder, d.sourceFolder));
        for (const d of state.detected) {
          const w = mine(d);
          const read = normalizeGameVersion(d.gameVersion);
          // No es una edición: conserva updatedAt.
          if (w && read && (!w.gameVersion || compareVersions(read, w.gameVersion) > 0)) w.gameVersion = read;
        }
        return clone(state.detected.map((d) => ({ ...d, sizeBytes: sizes ? d.sizeBytes : 0, alreadyAdded: Boolean(mine(d)) })));
      },

      async player(id) {
        const w = state.worlds.find((x) => x.id === id);
        if (!w?.sourceFolder) return null;
        return options.playing ? samplePlay(start, now()) : { ...clone(SAMPLE_PLAYER), savedAt: w.lastOpenedAt ?? w.createdAt };
      },

      async add(input) {
        requireObject(input, t('Mundo'));
        if (input.seed == null || String(input.seed).trim() === '') throw new Error(t('Falta la semilla'));
        const seed = toSeed(input.seed).toString();
        let { genVersion } = input;
        if (genVersion == null) genVersion = genForGame(await genVersions(), gameVersionText(input.gameVersion));
        else await assertGenVersion(genVersion);
        const parsed = parseWorld({ ...input, seed, genVersion });
        if (parsed.sourceFolder) {
          if (state.worlds.some((w) => sameFolder(w.sourceFolder, parsed.sourceFolder))) throw new Error(t('Ese mundo de la PC ya está en tus mundos'));
          const twin = state.worlds.find((w) => isSameLocalWorld(w, parsed, () => false));
          if (twin) {
            twin.sourceFolder = parsed.sourceFolder;
            return withStats(twin);
          }
        }
        const at = nowIso();
        const world = { id: newId('world'), ...parsed, createdAt: at, updatedAt: at, lastOpenedAt: null };
        state.worlds.push(world);
        return withStats(world);
      },

      async update(id, patch) {
        const w = findWorld(id);
        if (patch?.genVersion !== undefined && patch.genVersion !== w.genVersion) {
          await assertGenVersion(patch.genVersion);
          makeBackup('pre-gen-change'); // primero se respalda cómo estaba
        }
        const { changes, edited } = parseWorldPatch(patch);
        if (changes.platform && changes.platform !== w.platform) w.platformAt = nowIso(w.platformAt);
        Object.assign(w, changes, edited && { updatedAt: nowIso(w.updatedAt) });
        return withStats(w);
      },

      async remove(id) {
        const w = state.worlds.find((x) => x.id === id);
        if (!w) return; // ya no está
        try {
          makeBackup('pre-delete');
        } catch (error) {
          throw new Error(t('No se borró «{name}»: antes de borrar un mundo se guarda un respaldo y no se pudo. {message}', { name: w.name, message: error.message }));
        }
        const ids = [id, ...(state.aliases[id] ?? [])];
        // Más nueva que todo lo que se conoce del mundo, también lo que se borró adentro.
        const inside = [...state.marks, ...state.markers, ...state.deleted.marks, ...state.deleted.markers].filter((x) => ids.includes(x.worldId));
        const deletedAt = nowIso(w.updatedAt, w.platformAt, w.realMapAt, ...inside.map((x) => x.updatedAt ?? x.deletedAt));
        for (const wid of ids) putTomb(state.deleted.worlds, (t) => t.id === wid, { id: wid, deletedAt });
        delete state.aliases[id];
        state.worlds = state.worlds.filter((w) => w.id !== id);
        state.marks = state.marks.filter((m) => m.worldId !== id);
        state.markers = state.markers.filter((m) => m.worldId !== id);
        state.snapshots = state.snapshots.filter((s) => s.worldId !== id);
      },

      // Exportar e importar (.atlas.json). Sin disco: los archivos viven en `files`, por ruta.
      async export(id, filePath, { photos: withPhotos = true } = {}) {
        const w = findWorld(id);
        if (typeof filePath !== 'string' || !filePath.trim()) throw new Error('Falta dónde guardar el archivo.');
        const path = withWorldFileExtension(filePath.trim());
        const markers = state.markers.filter((m) => m.worldId === id);
        const marks = state.marks.filter((m) => m.worldId === id);
        const file = buildWorldFile({
          appVersion: options.version ?? '0.1.0',
          exportedAt: nowIso(),
          world: w,
          marks,
          markers,
          photos: withPhotos ? await photos.collect([...markers, ...marks]) : null,
          snapshots: state.snapshots.filter((s) => s.worldId === id),
        });
        const text = serializeWorldFile(file);
        files.set(path, text);
        lastFile = path;
        return { file: path, sizeBytes: new TextEncoder().encode(text).length, counts: worldFileCounts(file) };
      },

      async previewImport(filePath) {
        const file = await readWorldFile(filePath);
        const { name, seed, platform, gameVersion, genVersion } = file.world;
        return clone({
          format: file.format,
          exportedAt: file.exportedAt,
          world: { name, seed, platform, gameVersion, genVersion },
          counts: worldFileCounts(file),
          sameSeed: state.worlds.filter((w) => w.seed === seed).map((w) => ({ id: w.id, name: w.name })),
        });
      },

      async import(filePath, opts) {
        const mode = opts?.mode;
        if (mode !== 'new' && mode !== 'merge') throw new Error('Elige si el archivo se agrega como mundo nuevo o se une con uno tuyo');
        const file = await readWorldFile(filePath);
        let target = null;
        if (mode === 'merge') {
          target = state.worlds.find((w) => w.id === opts.targetWorldId);
          if (!target) throw new Error('No existe el mundo con el que quieres unir el archivo');
          if (target.seed !== file.world.seed) {
            throw new Error(`No se puede unir con «${target.name}»: tiene otra semilla. Solo se unen mundos con la misma semilla.`);
          }
        }
        const safety = makeBackup('pre-import');
        await photos.receive(file.photos);
        // De aquí al final no hay await: nadie ve el estado a medias.
        const next = { ...state, worlds: [...state.worlds], marks: [...state.marks], markers: [...state.markers], snapshots: [...state.snapshots] };
        if (!target) {
          const at = nowIso();
          target = {
            id: newId('world'),
            name: importedWorldName(file.world.name, state.worlds.map((w) => w.name), WORLD_NAME_MAX),
            seed: file.world.seed,
            platform: file.world.platform,
            gameVersion: file.world.gameVersion,
            genVersion: file.world.genVersion,
            sourceFolder: null,
            isCustomMap: file.world.isCustomMap,
            createdAt: at,
            updatedAt: at,
            lastOpenedAt: null,
          };
          next.worlds.push(target);
        }
        const worldId = target.id;
        const plan = planImport(file, {
          worldId,
          marks: next.marks.filter((m) => m.worldId === worldId),
          markers: next.markers.filter((m) => m.worldId === worldId),
          snapshots: next.snapshots.filter((s) => s.worldId === worldId),
          markerOwner: (markerId) => (next.markers.find((m) => m.id === markerId) ?? state.deleted.markers.find((t) => t.id === markerId))?.worldId ?? null,
          aliases: state.aliases[worldId] ?? [],
          newId: () => newId('marker'),
        });
        const sameMarkOf = (m) => (x) => sameMark(x, worldId, m);
        // Lo que se había borrado y vuelve con el archivo queda con la fecha de ahora: con la vieja, la
        // próxima sincronización lo volvería a borrar (ADR 0014).
        next.deleted = { ...state.deleted, marks: [...state.deleted.marks], markers: [...state.deleted.markers] };
        const comeBack = (list, isIt, item) => {
          const i = list.findIndex(isIt);
          if (i < 0) return item;
          const [{ deletedAt }] = list.splice(i, 1);
          return isNewer(item.updatedAt, deletedAt) ? item : { ...item, updatedAt: nowIso(deletedAt) };
        };
        for (const m of plan.marks.insert) next.marks.push({ worldId, ...comeBack(next.deleted.marks, sameMarkOf(m), m) });
        for (const m of plan.marks.update) next.marks[next.marks.findIndex(sameMarkOf(m))] = { worldId, ...m };
        for (const m of plan.marks.photos) next.marks = next.marks.map((x) => (sameMarkOf(m)(x) ? { ...x, photos: m.photos, photosAt: m.photosAt } : x));
        for (const m of plan.markers.insert) next.markers.push({ ...comeBack(next.deleted.markers, (t) => t.id === m.id, m), worldId });
        for (const m of plan.markers.update) {
          const i = next.markers.findIndex((x) => x.id === m.id);
          next.markers[i] = { ...m, worldId, createdAt: next.markers[i].createdAt };
        }
        for (const { id, ...changed } of [...plan.markers.photos, ...plan.markers.areas]) next.markers = next.markers.map((m) => (m.id === id ? { ...m, ...changed } : m));
        for (const s of plan.snapshots.insert) next.snapshots.push({ ...s, id: newId('snapshot'), worldId, png: new Uint8Array(s.png) });
        state = next;
        return {
          world: withStats(target),
          mode,
          added: { marks: plan.marks.insert.filter(isAnnotatedMark).length, markers: plan.markers.insert.length, snapshots: plan.snapshots.insert.length },
          updated: { marks: plan.marks.update.length + plan.marks.photos.length, markers: plan.markers.update.length + new Set([...plan.markers.photos, ...plan.markers.areas].map((m) => m.id)).size },
          safetyBackupId: safety.id,
        };
      },
    },

    // Mapa real: siempre se «lee» la isla de mock-real-map.mjs, con su espera y su avance.
    realMaps: {
      async read(path) {
        if (typeof path !== 'string' || !path.trim()) throw new Error(t('Falta la carpeta o el archivo del mundo'));
        if (reading) throw new Error(t('Ya se está leyendo otra copia. Espera a que termine.'));
        const mine = (reading = { canceled: false, step: /** @type {'reading'|'saving'} */ ('reading'), done: 0 });
        try {
          const { index } = await sampleRealMap();
          for (let i = 0; i < 20; i++) {
            if (options.realMapDelay !== 0) await new Promise((resolve) => setTimeout(resolve, options.realMapDelay ?? 100));
            if (mine.canceled) throw new Error(t('Se canceló la lectura de la copia.'));
            Object.assign(mine, { step: i < 17 ? 'reading' : 'saving', done: i < 17 ? i / 17 : (i - 17) / 3 });
          }
          const own = { ...index, id: globalThis.crypto.randomUUID(), readAt: nowIso() };
          realMaps.set(own.id, own);
          return infoOf(own, 900_000);
        } finally {
          reading = null;
        }
      },
      async progress() {
        return reading && { step: reading.step, done: reading.done };
      },
      async cancel() {
        if (reading) reading.canceled = true;
      },
      async discard(mapId) {
        if (!state.worlds.some((w) => w.realMap?.id === mapId)) realMaps.delete(mapId);
      },
      async link(worldId, mapId) {
        const w = findWorld(worldId);
        const index = mapId === null ? null : realMaps.get(mapId);
        if (index === undefined) throw new Error(t('Ese mapa real ya no está en este dispositivo. Vuelve a leer la copia.'));
        const custom = index?.custom ?? null;
        Object.assign(w, { realMap: index && referenceOf(index, 900_000), realMapAt: nowIso(w.realMapAt) }, custom !== null && custom !== w.isCustomMap && { isCustomMap: custom, updatedAt: nowIso(w.updatedAt) });
        return withStats(w);
      },
      async index(mapId) {
        return clone(realMaps.get(mapId) ?? null);
      },
      async tile(mapId, { dim, level, tx, tz }) {
        if (!realMaps.has(mapId)) return null;
        return (await sampleRealMap()).tiles.get(`${dim}|${level}|${tx}|${tz}`)?.slice() ?? null;
      },
    },

    marks: {
      async list(worldId, dim) {
        if (dim != null) oneOf(dim, DIMENSIONS, t('Dimensión'));
        return state.marks
          .filter((m) => m.worldId === worldId && (dim == null || m.dim === dim))
          .sort((a, b) => byText(a.dim, b.dim) || byText(a.type, b.type) || a.predX - b.predX || a.predZ - b.predZ)
          .map(publicMark);
      },

      async set(worldId, input) {
        if (typeof input?.genVersion === 'string') await assertGenVersion(input.genVersion);
        findWorld(worldId);
        return putMark(worldId, input);
      },

      async setMany(worldId, inputs) {
        const list = parseMarkBatch(inputs);
        for (const version of new Set(list.map((input) => input?.genVersion))) if (typeof version === 'string') await assertGenVersion(version);
        findWorld(worldId);
        const before = { marks: [...state.marks], deleted: { ...state.deleted } };
        try {
          return list.map((input) => putMark(worldId, input));
        } catch (error) {
          Object.assign(state, before);
          throw error;
        }
      },

      async clear(worldId, input) {
        const key = markKey(input);
        const current = state.marks.find((m) => sameMark(m, worldId, key));
        if (!current) return;
        putTomb(state.deleted.marks, (m) => sameMark(m, worldId, key), { worldId, ...key, deletedAt: nowIso(current.updatedAt) });
        state.marks = state.marks.filter((m) => m !== current);
      },

      async clearMany(worldId, keys) {
        for (const key of parseMarkBatch(keys).map(markKey)) await this.clear(worldId, key);
      },
    },

    markers: {
      async list(worldId, dim) {
        if (dim != null) oneOf(dim, DIMENSIONS, t('Dimensión'));
        return state.markers
          .filter((m) => m.worldId === worldId && (dim == null || m.dim === dim))
          .sort((a, b) => byText(a.createdAt, b.createdAt))
          .map(publicMarker);
      },

      async create(worldId, input) {
        findWorld(worldId);
        const parsed = parseMarker(input);
        const marker = newMarker(worldId, parsed, nowIso());
        state.markers.push(marker);
        return publicMarker(marker);
      },

      async createMany(worldId, inputs) {
        const parsed = parseMarkers(inputs);
        findWorld(worldId);
        const at = nowIso();
        const added = parsed.map((m) => newMarker(worldId, m, at));
        state.markers.push(...added);
        return added.map(publicMarker);
      },

      async update(id, patch) {
        const i = state.markers.findIndex((m) => m.id === id);
        if (i < 0) throw new Error(t('No existe ese marcador'));
        const { area, ...changes } = parseMarkerPatch(patch);
        const current = state.markers[i];
        if (area !== undefined && !sameArea(area, current.area)) Object.assign(changes, { area }); // la misma no es un cambio
        const otherPhotos = changes.photos && photosText(changes.photos) !== photosText(current.photos);
        if (Object.keys(changes).length) state.markers[i] = { ...current, ...changes, updatedAt: nowIso(current.updatedAt), ...(otherPhotos && { photosAt: nowIso(current.photosAt) }) };
        return publicMarker(state.markers[i]);
      },

      async updateMany(ids, patch) {
        const list = parseMarkerIds(ids).filter((id) => state.markers.some((m) => m.id === id));
        const changes = parseMarkerPatch(patch);
        const done = [];
        for (const id of list) done.push(await this.update(id, changes));
        return done;
      },

      async remove(id) {
        const current = state.markers.find((m) => m.id === id);
        if (!current) return; // ya no está
        state.markers = state.markers.filter((m) => m !== current);
        putTomb(state.deleted.markers, (m) => m.id === id, { id, worldId: current.worldId, deletedAt: nowIso(current.updatedAt) });
      },

      async removeMany(ids) {
        for (const id of parseMarkerIds(ids)) await this.remove(id);
      },
    },

    photos: {
      save: (input) => photos.save(input),
      read: (id) => photos.read(id),
    },

    search: {
      async query(worldId, text) {
        const terms = searchTerms(text).map(fold);
        if (!terms.length) return [];
        const found = [];
        for (const m of state.markers) {
          const hit = m.worldId === worldId && matchFields(terms, [[m.name, 10], [m.note, 2], [m.contents, 4]]);
          if (!hit) continue;
          found.push({
            score: hit.score,
            result: {
              kind: 'marker',
              dim: m.dim,
              x: m.x,
              z: m.z,
              title: m.name,
              // Si solo coincidió el nombre, se muestra lo que guarda o su nota.
              snippet: hit.text === m.name ? shorten(m.contents ?? m.note) : excerpt(hit.text, terms),
              markerId: m.id,
              category: m.category,
              color: m.color,
              icon: m.icon,
              area: clone(m.area ?? null),
            },
          });
        }
        for (const m of state.marks) {
          const hit = m.worldId === worldId && matchFields(terms, [[m.note, 1]]);
          if (!hit) continue;
          // Donde está de verdad: la posición real si se anotó, con cualquier estado.
          const known = m.realX != null && m.realZ != null;
          const [x, z] = known ? [m.realX, m.realZ] : [m.predX, m.predZ];
          found.push({
            score: hit.score,
            result: { kind: 'mark', dim: m.dim, x, z, title: m.type, snippet: excerpt(m.note, terms), type: m.type, predX: m.predX, predZ: m.predZ },
          });
        }
        return clone(
          found
            .sort((a, b) => b.score - a.score)
            .slice(0, 50)
            .map((f) => f.result),
        );
      },
    },

    snapshots: {
      async list(worldId) {
        return state.snapshots
          .filter((s) => s.worldId === worldId)
          .reverse()
          .sort((a, b) => byText(b.createdAt, a.createdAt))
          .map(({ png, ...rest }) => clone(rest));
      },

      async save(worldId, input) {
        if (typeof input?.genVersion === 'string') await assertGenVersion(input.genVersion);
        findWorld(worldId);
        const { png, ...fields } = parseSnapshot(input);
        const rest = { id: newId('snapshot'), worldId, ...fields, createdAt: nowIso() };
        state.snapshots.push({ ...rest, png: new Uint8Array(png) });
        return clone(rest);
      },

      async read(id) {
        const s = state.snapshots.find((x) => x.id === id);
        if (!s) throw new Error(t('No existe esa foto del mapa'));
        return new Uint8Array(s.png);
      },
    },

    backups: {
      async status() {
        const missing = folderMissing();
        return {
          ...clone(state.backupStatus),
          ...(missing && { lastResult: 'error', lastError: missingMessage() }),
          folder: state.settings.backupFolder,
          ...(missing && { folderMissing: true }),
        };
      },

      async list() {
        return inBackupFolder().map(publicBackup);
      },

      async create(kind = 'manual') {
        return makeBackup(kind);
      },

      async restore(id) {
        if (!parseBackupName(id)) throw new Error(t('Ese respaldo no es válido'));
        const target = inBackupFolder().find((b) => b.id === id);
        if (!target) throw new Error(t('Ese respaldo ya no está en la carpeta'));
        if (target.problem) throw new Error(target.problem);
        const safety = makeBackup('pre-restore');
        const { backupFolder, syncFolder, deviceName } = state.settings; // lo de esta PC no cambia al restaurar
        // Lo que ya estaba borrado no vuelve a borrar lo que trae el respaldo (ADR 0009).
        const revive = reviveRecord(state.deleted, sync.revive);
        state = { aliases: {}, ...clone(target.data) };
        state.deleted ??= emptyDeleted();
        state.settings = { ...state.settings, backupFolder, syncFolder, deviceName };
        state.backupStatus = { lastBackupAt: safety.createdAt, lastResult: 'ok', lastError: null };
        sync.revive = revive;
        return { safetyBackupId: safety.id };
      },
    },

    sync: {
      async status() {
        return syncStatus();
      },
      async now() {
        await syncNow();
        return syncStatus();
      },
      async connectGoogle() {
        // En el navegador no se conecta de verdad: se simula una carpeta vacía de Google Drive.
        return GOOGLE_PLACE;
      },
    },

    settings: {
      async get() {
        return clone(state.settings);
      },

      async set(patch) {
        const changes = parseSettings(patch);
        if (changes.backupFolder !== undefined && !FULL_PATH.test(changes.backupFolder)) throw new Error(t('Elige una carpeta completa para los respaldos'));
        const { syncFolder: place } = changes;
        if (place && !isGooglePlace(place) && !options.phone && !FULL_PATH.test(place)) throw new Error(t('Elige una carpeta completa para sincronizar'));
        const next = { ...state.settings, ...changes };
        if (next.syncFolder !== state.settings.syncFolder) {
          Object.assign(sync, { lastSyncAt: null, lastError: null, lastChanges: null, devices: [], written: null });
        }
        state.settings = next;
        return clone(next);
      },
    },

    dialog: {
      async pickFolder() {
        // En el navegador no hay selector de carpetas: se simula uno.
        return SAMPLE_FOLDER;
      },
      async saveFile({ defaultName } = {}) {
        return `D:\\Exportados\\${defaultName ?? 'mundo.atlas.json'}`;
      },
      async openFile() {
        // En el navegador no hay selector de archivos: se ofrece el último que se exportó.
        return lastFile;
      },
      async deliverFile() {
        return 'downloaded'; // solo la web lo usa
      },
    },
  };
}

// ---------- ayudas sin estado ----------

function defaultGenVersions() {
  return loadGenVersions();
}

function sameMark(m, worldId, key) {
  return m.worldId === worldId && m.dim === key.dim && m.type === key.type && m.predX === key.predX && m.predZ === key.predZ;
}

/** Texto sin mayúsculas ni acentos, para buscar. */
function fold(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/** Como ordena SQLite: por el código de cada letra, sin reglas de ningún idioma. */
const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

const sameFolder = (a, b) => Boolean(a && b) && a.toLowerCase() === b.toLowerCase();

const wordsOf = (text) => fold(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/**
 * Busca como FTS5 (core/db/search.mjs): todas las palabras, cada una en cualquier campo y desde su
 * principio. Da el campo donde coinciden más y un puntaje según el peso de cada campo, o null.
 * @param {string[]} terms
 * @param {Array<[string|null, number]>} fields  texto y peso
 */
function matchFields(terms, fields) {
  const hits = fields.map(([text, weight]) => {
    const words = wordsOf(text);
    return { text, weight, found: new Set(terms.filter((term) => words.some((w) => w.startsWith(term)))) };
  });
  if (!terms.every((term) => hits.some((h) => h.found.has(term)))) return null;
  const best = hits.reduce((a, b) => (b.found.size > a.found.size ? b : a));
  return { text: best.text, score: hits.reduce((sum, h) => sum + h.weight * h.found.size, 0) };
}

/** Un pedazo de 12 palabras donde está lo que se busca, como snippet() de FTS5. */
function excerpt(text, terms) {
  const parts = text.split(/\s+/);
  if (parts.length <= 12) return text;
  const first = parts.findIndex((part) => wordsOf(part).some((w) => terms.some((term) => w.startsWith(term))));
  const from = Math.min(Math.max(first, 0), parts.length - 12);
  return `${from > 0 ? '…' : ''}${parts.slice(from, from + 12).join(' ')}${from + 12 < parts.length ? '…' : ''}`;
}

/** El archivo de un respaldo: su nombre y lo que se lee de él, con la hora hasta los segundos. */
function backupFile(date, kind, device, existing) {
  let seq = 1;
  let id = formatBackupName(date, kind, seq, device);
  while (existing.some((b) => b.id === id)) id = formatBackupName(date, kind, ++seq, device);
  return { id, kind, seq, createdAt: parseBackupName(id).createdAt.toISOString(), device: device && { name: device.name, tag: backupDeviceTag(device.id) } };
}

/** Id de dispositivo al azar (UUID v4), sin depender de Node ni del navegador. */
function randomDeviceId() {
  if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID();
  const hex = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16));
  hex[12] = '4';
  hex[16] = '89ab'[Math.floor(Math.random() * 4)];
  const h = hex.join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function emptyDeleted() {
  return { worlds: [], markers: [], marks: [] };
}

function emptyState() {
  return {
    worlds: [],
    marks: [],
    markers: [],
    snapshots: [],
    deleted: emptyDeleted(),
    aliases: {},
    detected: [],
    settings: defaultSettings(),
    backupStatus: { lastBackupAt: null, lastResult: null, lastError: null },
  };
}

function defaultSettings() {
  return { ...DEFAULT_SETTINGS, backupFolder: 'C:\\Users\\Usuario\\OneDrive\\Bedrock Atlas\\Respaldos' };
}

// ---------- datos de ejemplo ----------

const GAME_FOLDER = 'C:\\Users\\Usuario\\AppData\\Roaming\\Minecraft Bedrock\\Users\\Shared\\games\\com.mojang\\minecraftWorlds';

/** Fecha relativa a `base`: días hacia atrás y, si se da, una hora fija de ese día. */
function at(base, { days = 0, hours = 0, minutes = 0, clock } = {}) {
  const d = new Date(base.getTime());
  if (clock) {
    d.setDate(d.getDate() - days);
    d.setHours(clock[0], clock[1], 0, 0);
  } else {
    d.setTime(d.getTime() - ((days * 24 + hours) * 60 + minutes) * 60_000);
  }
  return d.toISOString();
}

/** Dónde se quedó el jugador en los mundos de ejemplo que están en la PC. */
const SAMPLE_PLAYER = { dim: 'overworld', x: 214, y: 71, z: -138, bed: { dim: 'overworld', x: 96, y: 66, z: -52 } };

/** Un viaje de ejemplo hasta la base: el juego guarda cada 8 segundos y llega en unos 3 minutos. */
function samplePlay(start, now) {
  const [from, to, every, saves] = [{ x: 868, z: 474 }, { x: 122, z: -117 }, 8_000, 24];
  const n = Math.floor((now.getTime() - start.getTime()) / every);
  const done = Math.min(1, n / saves);
  const along = (axis) => Math.round(from[axis] + (to[axis] - from[axis]) * done);
  return { ...structuredClone(SAMPLE_PLAYER), x: along('x'), y: 64 + ((n * 5) % 11), z: along('z'), savedAt: new Date(start.getTime() + n * every).toISOString() };
}

function sampleState(base) {
  const worlds = [
    {
      id: 'world-principal',
      name: 'Mundo principal',
      seed: '4242',
      platform: 'pc',
      gameVersion: '1.21.132',
      genVersion: '1.21.60',
      sourceFolder: `${GAME_FOLDER}\\mundo-principal`,
      isCustomMap: false,
      createdAt: at(base, { days: 40 }),
      updatedAt: at(base, { hours: 1 }),
      lastOpenedAt: at(base, { minutes: 30 }),
    },
    {
      id: 'world-isla',
      name: 'Isla del norte',
      seed: '-1835621934',
      platform: 'xbox',
      gameVersion: '26.60',
      genVersion: '26.60',
      sourceFolder: null,
      isCustomMap: false,
      createdAt: at(base, { days: 20 }),
      updatedAt: at(base, { days: 4 }),
      lastOpenedAt: at(base, { days: 4 }),
    },
    {
      id: 'world-creativo',
      name: 'Mundo creativo',
      seed: '777',
      platform: 'pc',
      gameVersion: '26.60',
      genVersion: '1.21.60',
      sourceFolder: `${GAME_FOLDER}\\mundo-creativo`,
      isCustomMap: false,
      createdAt: at(base, { days: 60 }),
      updatedAt: at(base, { days: 14 }),
      lastOpenedAt: at(base, { days: 14 }),
    },
  ];

  const mark = (worldId, genVersion, type, predX, predZ, status = 'unchecked', extra = {}) => ({
    worldId,
    dim: 'overworld',
    type,
    predX,
    predZ,
    status,
    realX: null,
    realY: null,
    realZ: null,
    note: null,
    genVersion,
    updatedAt: at(base, { days: 2 }),
    ...extra,
  });

  // Posiciones reales del motor para cada seed, para que se vean en su lugar en el mapa.
  const P = 'world-principal';
  const marks = [
    mark(P, '1.21.60', 'village', 136, -264, 'completed', { note: 'Aldea con herrero. Ya tiene muralla.' }),
    mark(P, '1.21.60', 'village', -200, -856, 'found'),
    mark(P, '1.21.60', 'igloo', -168, 264, 'completed', { realY: 68, note: 'Tenía sótano con aldeano zombi.' }),
    mark(P, '1.21.60', 'igloo', -296, -280, 'missing'),
    mark(P, '1.21.60', 'ruined_portal', -888, 168, 'completed'),
    mark(P, '1.21.60', 'trial_chambers', -1048, -744, 'found', { realY: -20 }),
    mark(P, '1.21.60', 'shipwreck', -1112, -344, 'found', { realX: -1098, realY: 62, realZ: -351, note: 'Está unos bloques más al este.' }),
    mark(P, '1.21.60', 'village', 232, -1016),
    mark(P, '1.21.60', 'village', -1464, 760),
    mark(P, '1.21.60', 'igloo', -280, -776),
    mark(P, '1.21.60', 'igloo', -952, -920),
    mark(P, '1.21.60', 'ruined_portal', -1192, -488),
    mark(P, '1.21.60', 'ruined_portal', -1208, -1176),
    mark(P, '1.21.60', 'ruined_portal', -1240, 680),
    mark(P, '1.21.60', 'trial_chambers', -968, -1304),
  ];
  const I = 'world-isla';
  const islaPositions = [
    ['ruined_portal', -888, -1144], ['ruined_portal', -1144, -536], ['ruined_portal', -920, 136], ['ruined_portal', -1272, 888],
    ['ruined_portal', -584, -888], ['ruined_portal', -424, -616], ['trial_chambers', -1288, -1448], ['trial_chambers', -1352, -504],
    ['trial_chambers', -1480, 328], ['trial_chambers', -1480, 1112], ['trial_chambers', -792, -1432], ['trial_chambers', -1064, -1032],
    ['shipwreck', -1352, -1352], ['shipwreck', -1480, -1080], ['shipwreck', -1496, -632], ['shipwreck', -1272, -120],
    ['shipwreck', -1240, 40], ['shipwreck', -1096, -1416], ['shipwreck', -1000, -760], ['shipwreck', -984, -184],
    ['monument', -1256, -664], ['monument', -1224, -408], ['monument', -840, -1176], ['monument', -840, -840],
    ['pillager_outpost', 384, 544], ['ocean_ruin', -1416, -1496], ['ocean_ruin', -1448, -1128], ['ocean_ruin', -1448, -952],
    ['ocean_ruin', -1432, -200], ['ocean_ruin', -1480, 344], ['ocean_ruin', -1112, -1240],
  ];
  islaPositions.forEach(([type, x, z], i) => {
    const status = i === 24 ? 'completed' : i === 2 ? 'found' : 'unchecked';
    marks.push(mark(I, '26.60', type, x, z, status, i === 24 ? { note: 'Puesto saqueado. Cuidado con las patrullas.' } : {}));
  });

  const marker = (id, worldId, dim, category, name, x, y, z, extra = {}) => ({
    id,
    worldId,
    dim,
    category,
    name,
    x,
    y,
    z,
    color: null,
    icon: null,
    note: null,
    contents: null,
    createdAt: at(base, { days: 10 }),
    updatedAt: at(base, { days: 3 }),
    ...extra,
  });
  // Dos son zonas: el terreno de la base, que abarca el almacén y el portal, y el alcance de la granja.
  const land = { shape: 'polygon', points: [[-56, -56], [56, -56], [56, 40], [8, 64], [-56, 40]] };
  const markers = [
    marker('marker-base', P, 'overworld', 'base', 'Base principal', 120, 64, -120, { note: 'Casa grande junto al río.', contents: 'Camas, mesa de encantamientos y yunque', area: land }),
    marker('marker-almacen', P, 'overworld', 'storage', 'Almacén', 140, 63, -96, { contents: 'Hierro, redstone, comida y madera', color: 'blue' }),
    marker('marker-portal', P, 'overworld', 'portal', 'Portal al Nether', 96, 65, -150, { color: 'purple' }),
    marker('marker-granja', P, 'overworld', 'farm', 'Granja de hierro', -240, 72, 410, { note: 'Funciona con tres aldeanos.', color: 'green', icon: 'pickaxe', area: { shape: 'circle', r: 64 } }),
  ];
  const islaMarkers = [
    ['base', 'Casa en la playa', 12, 63, 40, { contents: 'Cofres de bloques y herramientas' }],
    ['other', 'Faro', 60, 80, -20],
    ['other', 'Muelle', 30, 62, 88],
    ['storage', 'Cofre de tesoro', -310, 58, 245, { contents: 'Corazón del mar y esmeraldas' }],
    ['farm', 'Granja de algas', 18, 62, 70],
    ['farm', 'Granja de caña', -8, 63, 52],
    ['portal', 'Portal al Nether', 40, 64, 10],
    ['storage', 'Almacén', 16, 63, 30, { contents: 'Arena, vidrio y prismarina' }],
    ['other', 'Torre de vigilancia', 120, 90, 160],
    ['other', 'Mina', -60, 20, -40, { note: 'Bajar por la escalera de caracol.' }],
    ['farm', 'Huerto', 4, 63, 22],
    ['farm', 'Corral', -20, 64, 18],
  ];
  islaMarkers.forEach(([category, name, x, y, z, extra], i) => {
    markers.push(marker(`marker-isla-${i + 1}`, I, 'overworld', category, name, x, y, z, extra));
  });
  markers.push(marker('marker-isla-nether', I, 'nether', 'portal', 'Portal de vuelta', 5, 70, 1));

  const snapshots = [
    sampleSnapshot('snapshot-principal', P, '1.21.60', at(base, { hours: 3 }), 1),
    sampleSnapshot('snapshot-creativo', 'world-creativo', '1.21.60', at(base, { days: 4, clock: [19, 0] }), 2),
    sampleSnapshot('snapshot-isla', I, '26.60', at(base, { days: 10 }), 3),
  ];

  const detected = [
    {
      sourceFolder: `${GAME_FOLDER}\\supervivencia-amigos`,
      name: 'Supervivencia con amigos',
      seed: '1234567890123',
      gameVersion: '1.21.132',
      sizeBytes: Math.round(1.4 * GB),
      lastPlayedAt: at(base, { days: 3 }),
      alreadyAdded: false,
      isCustomMap: false,
      error: null,
    },
    {
      sourceFolder: `${GAME_FOLDER}\\mundo-pruebas`,
      name: 'Mundo de pruebas',
      seed: '-42',
      gameVersion: '1.21.120',
      sizeBytes: 120 * MB,
      lastPlayedAt: at(base, { days: 60 }),
      alreadyAdded: false,
      isCustomMap: false,
      error: null,
    },
    {
      sourceFolder: `${GAME_FOLDER}\\mapa-aventura`,
      name: 'Mapa de aventura',
      seed: '98765',
      gameVersion: '1.21.120',
      sizeBytes: 860 * MB,
      lastPlayedAt: at(base, { days: 7 }),
      alreadyAdded: false,
      isCustomMap: true,
      error: null,
    },
  ];

  return {
    worlds,
    marks,
    markers,
    snapshots,
    deleted: emptyDeleted(),
    aliases: {},
    detected,
    settings: defaultSettings(),
    backupStatus: { lastBackupAt: null, lastResult: null, lastError: null },
  };
}

function sampleBackups(base, state, deviceId) {
  // Cada respaldo viejo tiene un poco menos que el anterior.
  const worlds = state.worlds.length;
  const markers = state.markers.length;
  const marks = state.marks.length;
  const own = { id: deviceId, name: state.settings.deviceName };
  const laptop = { id: '1a97064e-0000-4000-8000-000000000000', name: 'Laptop' };
  const damaged = t('El archivo está dañado y no se puede restaurar.');
  const unavailable = t('Ahora no se puede leer: otro programa lo tiene abierto o la nube todavía no lo baja.');
  /** @type {Array<[string, string, number, object|string, object|null]>}  tipo, fecha, MB, resumen (o por qué no se lee) y de quién es */
  const rows = [
    ['auto', at(base, { hours: 2 }), 2.1, { worlds, markers, marks, snapshots: 0 }, own],
    // Antes de las 22:00: pasada la medianoche, el de hace 2 horas también es de ayer y debe seguir siendo el último.
    ['manual', at(base, { days: 1, clock: [20, 40] }), 2.0, { worlds, markers: markers - 2, marks: marks - 2, snapshots: 0 }, own],
    ['auto', at(base, { days: 2, clock: [21, 14] }), 2.0, { worlds, markers: markers - 3, marks: marks - 6, snapshots: 0 }, laptop],
    ['auto', at(base, { days: 3, clock: [21, 30] }), 2.0, unavailable, laptop],
    ['pre-gen-change', at(base, { days: 4, clock: [19, 2] }), 3.4, { worlds: worlds - 1, markers: markers - 8, marks: marks - 15, snapshots: 1 }, own],
    ['auto', at(base, { days: 5, clock: [20, 5] }), 0.3, damaged, own],
    ['auto', at(base, { days: 7, clock: [20, 30] }), 1.8, { worlds: worlds - 1, markers: markers - 10, marks: marks - 18, snapshots: 0 }, null], // de una versión vieja: no dice de qué PC
  ];
  const out = [];
  for (const [kind, createdAt, mb, content, device] of rows) {
    const problem = typeof content === 'string' ? content : null;
    out.push({
      ...backupFile(new Date(createdAt), kind, device, out),
      folder: state.settings.backupFolder,
      sizeBytes: Math.round(mb * MB),
      summary: problem ? null : content,
      problem,
      data: structuredClone(state), // al restaurar en memoria vuelve a los datos de ejemplo
    });
  }
  return out;
}

/** Foto de ejemplo: un dibujo chico con colores de bioma, sin el motor. */
function sampleSnapshot(id, worldId, genVersion, createdAt, variant) {
  const width = 96;
  const height = 54;
  const scale = 32;
  const palette = [
    [31, 79, 138], // océano
    [46, 110, 170], // costa
    [214, 199, 130], // playa
    [92, 158, 63], // llanura
    [47, 107, 42], // bosque
    [128, 134, 128], // montaña
  ];
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const v =
        Math.sin(x * 0.11 + variant * 1.7) +
        Math.cos(y * 0.16 + variant * 0.9) +
        0.6 * Math.sin((x + y) * 0.07 + variant) +
        0.3 * Math.cos(x * 0.31 - y * 0.23);
      const k = v < -0.6 ? 0 : v < -0.2 ? 1 : v < 0 ? 2 : v < 0.8 ? 3 : v < 1.5 ? 4 : 5;
      const o = (y * width + x) * 4;
      rgba.set(palette[k], o);
      rgba[o + 3] = 255;
    }
  }
  return {
    id,
    worldId,
    dim: 'overworld',
    genVersion,
    x0: (-width / 2) * scale,
    z0: (-height / 2) * scale,
    x1: (width / 2) * scale,
    z1: (height / 2) * scale,
    scale,
    createdAt,
    png: encodePng(width, height, rgba),
  };
}
