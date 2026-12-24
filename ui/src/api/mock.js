// Versión en memoria de la API de la app (`window.atlas`), con datos de ejemplo.
//
// Implementa todo el contrato de core/api/contract.mjs. Se usa:
// - en el navegador, al desarrollar la interfaz sin Electron;
// - en el proceso principal, mientras no exista platform/desktop/services.mjs;
// - en las pruebas.
// Por eso no usa nada del DOM ni de Node. Nada de esto se guarda: al cerrar, se pierde.

import { BACKUP_KINDS, DIMENSIONS, MARKER_CATEGORIES, PLATFORMS, STRUCTURE_STATUS } from '../../../core/api/contract.mjs';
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
  newestPerDevice,
  parseSyncFile,
  planSync,
  reviveRecord,
  safetyKindFor,
  serializeSyncFile,
  syncFileDataKey,
  syncFileName,
  withConflicts,
} from '../../../core/sync/index.mjs';
import { LANGUAGE_CHOICES } from '../../../core/i18n/languages.mjs';
import { normalizeGameVersion } from '../../../core/worlds/game-version.mjs';
import { genForGame, loadGenVersions } from './generations.js';
import { encodePng } from './png.js';
import { parseSeed, parseWorldName } from './validate.js';

const DEFAULT_NEWEST_GEN = '26.60';
const SETTINGS_SCHEDULES = ['daily-on-close', 'on-change', 'weekly', 'manual'];
const THEMES = ['dark', 'light', 'system'];
const MB = 1024 * 1024;
const SUGGESTED_SYNC_FOLDER = 'C:\\Users\\Usuario\\OneDrive\\Bedrock Atlas\\Sincronización';
const GB = 1024 * MB;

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
 */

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
  let state = options.empty ? emptyState() : sampleState(now());
  if (options.deviceName) state.settings.deviceName = String(options.deviceName).slice(0, DEVICE_NAME_MAX);
  const backups = options.empty ? [] : sampleBackups(now(), state);
  /** Archivos .atlas.json "en disco": ruta → texto. El último exportado es el que ofrece dialog.openFile. */
  const files = options.files ?? new Map();
  let lastFile = null;

  // Sincronización (ADR 0009): el archivo de cada dispositivo vive en `files`, en la carpeta elegida.
  const deviceId = isDeviceId(options.deviceId) ? options.deviceId : randomDeviceId();
  const sync = { lastSyncAt: null, lastError: null, revision: 0, lastChanges: null, devices: [], joined: [], written: null, revive: null };

  // ---------- utilidades internas ----------

  const clone = (v) => structuredClone(v);

  function findWorld(id) {
    const w = state.worlds.find((x) => x.id === id);
    if (!w) throw new Error('No encontramos ese mundo. Puede que se haya borrado.');
    return w;
  }

  function withStats(w) {
    const marks = Object.fromEntries(STRUCTURE_STATUS.map((s) => [s, 0]));
    for (const m of state.marks) if (m.worldId === w.id) marks[m.status]++;
    const markers = state.markers.filter((m) => m.worldId === w.id).length;
    const { platformAt, ...world } = w; // la fecha de la plataforma es solo de la sincronización
    return clone({ ...world, stats: { marks, markers } });
  }

  function publicMark(m) {
    const { worldId, ...rest } = m;
    return clone(rest);
  }

  function checkDim(dim) {
    if (!DIMENSIONS.includes(dim)) throw new Error(`Dimensión desconocida: "${dim}".`);
  }

  function checkCoord(value, label) {
    if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`La coordenada ${label} debe ser un número.`);
    return Math.round(value);
  }

  function optCoord(value, label) {
    return value === undefined || value === null ? null : checkCoord(value, label);
  }

  function optText(value) {
    if (value === undefined || value === null) return null;
    const s = String(value).trim();
    return s ? s : null;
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

  function makeBackup(kind) {
    if (!BACKUP_KINDS.includes(kind)) throw new Error(`Tipo de respaldo desconocido: "${kind}".`);
    const createdAt = nowIso();
    const backup = {
      id: backupFileName(createdAt, kind, backups),
      kind,
      createdAt,
      device: { name: state.settings.deviceName, own: true },
      sizeBytes: estimateSize(state),
      summary: summary(),
      data: clone(state),
    };
    backups.unshift(backup);
    // Rotación: solo los automáticos de este dispositivo se borran solos (ADR 0015).
    const keep = state.settings.backupKeep;
    let autos = 0;
    for (let i = 0; i < backups.length; i++) {
      if (backups[i].kind !== 'auto' || !backups[i].device?.own) continue;
      autos++;
      if (autos > keep) backups.splice(i--, 1);
    }
    state.backupStatus = { lastBackupAt: createdAt, lastResult: 'ok', lastError: null };
    return publicBackup(backup);
  }

  function publicBackup(b) {
    const { data, ...rest } = b;
    return clone(rest);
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
    return newestPerDevice(entries);
  }

  async function syncNow() {
    const folder = syncFolder();
    if (!folder) throw new Error('La sincronización está apagada: primero conecta Google o elige una carpeta.');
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
        };
      },
      async showInFolder() {
        // En el navegador no hay Explorador: no hace nada.
      },
    },

    updates: {
      async status() {
        return { state: 'unsupported', currentVersion: options.version ?? '0.1.0', version: null, progress: null, checkedAt: null, error: null };
      },
      async check() {
        return { state: 'unsupported', currentVersion: options.version ?? '0.1.0', version: null, progress: null, checkedAt: null, error: null };
      },
      async install() {
        throw new Error('Las actualizaciones solo funcionan en la app instalada');
      },
    },

    worlds: {
      async list() {
        return state.worlds
          .slice()
          .sort((a, b) => (b.lastOpenedAt ?? '').localeCompare(a.lastOpenedAt ?? '') || a.name.localeCompare(b.name))
          .map(withStats);
      },

      async get(id) {
        const w = state.worlds.find((x) => x.id === id);
        return w ? withStats(w) : null;
      },

      async detectLocal() {
        for (const d of state.detected) {
          const w = state.worlds.find((x) => x.sourceFolder === d.sourceFolder);
          if (w && d.gameVersion && normalizeGameVersion(w.gameVersion) !== d.gameVersion) Object.assign(w, { gameVersion: d.gameVersion, updatedAt: nowIso(w.updatedAt) });
        }
        return clone(
          state.detected.map((d) => ({
            ...d,
            alreadyAdded: state.worlds.some((w) => w.sourceFolder && w.sourceFolder === d.sourceFolder),
          })),
        );
      },

      async add(input = {}) {
        const name = parseWorldName(input.name);
        if (!name.ok) throw new Error(name.error);
        const seed = parseSeed(input.seed);
        if (!seed.ok) throw new Error(seed.error);
        const platform = input.platform ?? 'pc';
        if (!PLATFORMS.includes(platform)) throw new Error(`Plataforma desconocida: "${platform}".`);
        const sourceFolder = optText(input.sourceFolder);
        if (sourceFolder && state.worlds.some((w) => w.sourceFolder === sourceFolder)) {
          throw new Error('Ese mundo ya está en tu lista.');
        }
        const gameVersion = optText(input.gameVersion);
        const genVersion = optText(input.genVersion) ?? genForGame(await genVersions(), gameVersion);
        if (!genVersion) throw new Error('No pudimos elegir la generación para ese mundo.');
        const at = nowIso();
        const world = {
          id: newId('world'),
          name: name.name,
          seed: seed.seed,
          platform,
          gameVersion,
          genVersion,
          sourceFolder,
          isCustomMap: !!input.isCustomMap,
          createdAt: at,
          updatedAt: at,
          lastOpenedAt: null,
        };
        state.worlds.push(world);
        return withStats(world);
      },

      async update(id, patch = {}) {
        const w = findWorld(id);
        const allowed = ['name', 'platform', 'gameVersion', 'genVersion', 'isCustomMap', 'lastOpenedAt'];
        for (const key of Object.keys(patch)) {
          if (!allowed.includes(key)) throw new Error(`No se puede cambiar "${key}" de un mundo.`);
        }
        const next = { ...w };
        if (patch.name !== undefined) {
          const name = parseWorldName(patch.name);
          if (!name.ok) throw new Error(name.error);
          next.name = name.name;
        }
        if (patch.platform !== undefined) {
          if (!PLATFORMS.includes(patch.platform)) throw new Error(`Plataforma desconocida: "${patch.platform}".`);
          next.platform = patch.platform;
          if (next.platform !== w.platform) next.platformAt = nowIso(w.platformAt);
        }
        if (patch.gameVersion !== undefined) next.gameVersion = patch.gameVersion ?? null;
        if (patch.isCustomMap !== undefined) next.isCustomMap = !!patch.isCustomMap;
        if (patch.lastOpenedAt !== undefined) next.lastOpenedAt = patch.lastOpenedAt;
        if (patch.genVersion !== undefined && patch.genVersion !== w.genVersion) {
          const versions = await genVersions();
          if (!versions.includes(patch.genVersion)) throw new Error(`La generación "${patch.genVersion}" no existe.`);
          makeBackup('pre-gen-change'); // primero se respalda cómo estaba
          next.genVersion = patch.genVersion;
        }
        next.updatedAt = nowIso(w.updatedAt);
        Object.assign(w, next);
        return withStats(w);
      },

      async remove(id) {
        const w = findWorld(id);
        makeBackup('pre-delete');
        const ids = [id, ...(state.aliases[id] ?? [])];
        // Más nueva que todo lo que se conoce del mundo, también lo que se borró adentro.
        const inside = [...state.marks, ...state.markers, ...state.deleted.marks, ...state.deleted.markers].filter((x) => ids.includes(x.worldId));
        const deletedAt = nowIso(w.updatedAt, w.platformAt, ...inside.map((x) => x.updatedAt ?? x.deletedAt));
        for (const wid of ids) putTomb(state.deleted.worlds, (t) => t.id === wid, { id: wid, deletedAt });
        delete state.aliases[id];
        state.worlds = state.worlds.filter((w) => w.id !== id);
        state.marks = state.marks.filter((m) => m.worldId !== id);
        state.markers = state.markers.filter((m) => m.worldId !== id);
        state.snapshots = state.snapshots.filter((s) => s.worldId !== id);
      },

      // Exportar e importar (.atlas.json). Sin disco: los archivos viven en `files`, por ruta.
      async export(id, filePath) {
        const w = findWorld(id);
        if (typeof filePath !== 'string' || !filePath.trim()) throw new Error('Falta dónde guardar el archivo.');
        const path = withWorldFileExtension(filePath.trim());
        const file = buildWorldFile({
          appVersion: options.version ?? '0.1.0',
          exportedAt: nowIso(),
          world: w,
          marks: state.marks.filter((m) => m.worldId === id).map(publicMark),
          markers: state.markers.filter((m) => m.worldId === id),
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
        // De aquí al final no hay await: nadie ve el estado a medias.
        const next = { ...state, worlds: [...state.worlds], marks: [...state.marks], markers: [...state.markers], snapshots: [...state.snapshots] };
        if (!target) {
          const at = nowIso();
          target = {
            id: newId('world'),
            name: importedWorldName(file.world.name, state.worlds.map((w) => w.name), 80),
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
        for (const m of plan.markers.insert) next.markers.push({ ...comeBack(next.deleted.markers, (t) => t.id === m.id, m), worldId });
        for (const m of plan.markers.update) {
          const i = next.markers.findIndex((x) => x.id === m.id);
          next.markers[i] = { ...m, worldId, createdAt: next.markers[i].createdAt };
        }
        for (const s of plan.snapshots.insert) next.snapshots.push({ ...s, id: newId('snapshot'), worldId, png: new Uint8Array(s.png) });
        state = next;
        return {
          world: withStats(target),
          mode,
          added: { marks: plan.marks.insert.filter(isAnnotatedMark).length, markers: plan.markers.insert.length, snapshots: plan.snapshots.insert.length },
          updated: { marks: plan.marks.update.length, markers: plan.markers.update.length },
          safetyBackupId: safety.id,
        };
      },
    },

    marks: {
      async list(worldId, dim) {
        findWorld(worldId);
        checkDim(dim);
        return state.marks.filter((m) => m.worldId === worldId && m.dim === dim).map(publicMark);
      },

      async set(worldId, input = {}) {
        const w = findWorld(worldId);
        checkDim(input.dim);
        if (!input.type) throw new Error('Falta el tipo de estructura.');
        if (!STRUCTURE_STATUS.includes(input.status)) throw new Error(`Estado desconocido: "${input.status}".`);
        const predX = checkCoord(input.predX, 'X predicha');
        const predZ = checkCoord(input.predZ, 'Z predicha');
        const key = { dim: input.dim, type: String(input.type), predX, predZ };
        const before = [...state.marks, ...state.deleted.marks].filter((x) => sameMark(x, worldId, key));
        const mark = {
          worldId,
          dim: input.dim,
          type: String(input.type),
          predX,
          predZ,
          status: input.status,
          realX: optCoord(input.realX, 'X'),
          realY: optCoord(input.realY, 'Y'),
          realZ: optCoord(input.realZ, 'Z'),
          note: optText(input.note),
          genVersion: input.genVersion ?? w.genVersion,
          updatedAt: nowIso(...before.map((x) => x.updatedAt ?? x.deletedAt)),
        };
        const i = state.marks.findIndex((m) => sameMark(m, worldId, mark));
        if (i >= 0) state.marks[i] = mark;
        else state.marks.push(mark);
        state.deleted.marks = state.deleted.marks.filter((t) => !sameMark(t, worldId, mark));
        return publicMark(mark);
      },

      async clear(worldId, key = {}) {
        findWorld(worldId);
        const current = state.marks.find((m) => sameMark(m, worldId, key));
        if (!current) return;
        const { dim, type, predX, predZ } = key;
        putTomb(state.deleted.marks, (t) => sameMark(t, worldId, key), { worldId, dim, type, predX, predZ, deletedAt: nowIso(current.updatedAt) });
        state.marks = state.marks.filter((m) => !sameMark(m, worldId, key));
      },
    },

    markers: {
      async list(worldId, dim) {
        findWorld(worldId);
        if (dim !== undefined && dim !== null) checkDim(dim);
        return clone(state.markers.filter((m) => m.worldId === worldId && (dim == null || m.dim === dim)));
      },

      async create(worldId, input = {}) {
        findWorld(worldId);
        const ts = nowIso();
        const marker = buildMarker({ id: newId('marker'), worldId, createdAt: ts }, input, ts);
        state.markers.push(marker);
        return clone(marker);
      },

      async update(id, patch = {}) {
        const i = state.markers.findIndex((m) => m.id === id);
        if (i < 0) throw new Error('No encontramos ese marcador.');
        const current = state.markers[i];
        const marker = buildMarker(current, { ...current, ...patch }, nowIso(current.updatedAt));
        state.markers[i] = marker;
        return clone(marker);
      },

      async remove(id) {
        const current = state.markers.find((m) => m.id === id);
        if (!current) throw new Error('No encontramos ese marcador.');
        state.markers = state.markers.filter((m) => m !== current);
        putTomb(state.deleted.markers, (t) => t.id === id, { id, worldId: current.worldId, deletedAt: nowIso(current.updatedAt) });
      },
    },

    search: {
      async query(worldId, text) {
        findWorld(worldId);
        const q = fold(text);
        if (!q) return [];
        const results = [];
        for (const m of state.markers) {
          if (m.worldId !== worldId) continue;
          const field = [m.name, m.note, m.contents].find((f) => f && fold(f).includes(q));
          if (field !== undefined) {
            results.push({ kind: 'marker', dim: m.dim, x: m.x, z: m.z, title: m.name, snippet: field === m.name ? m.note ?? m.contents ?? null : field, markerId: m.id, category: m.category, color: m.color, icon: m.icon });
          }
        }
        for (const m of state.marks) {
          if (m.worldId !== worldId || !m.note || !fold(m.note).includes(q)) continue;
          const x = m.status === 'moved' && m.realX != null ? m.realX : m.predX;
          const z = m.status === 'moved' && m.realZ != null ? m.realZ : m.predZ;
          results.push({ kind: 'mark', dim: m.dim, x, z, title: m.type, snippet: m.note, type: m.type });
        }
        return clone(results);
      },
    },

    snapshots: {
      async list(worldId) {
        findWorld(worldId);
        return state.snapshots
          .filter((s) => s.worldId === worldId)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .map(({ png, ...rest }) => clone(rest));
      },

      async save(worldId, input = {}) {
        findWorld(worldId);
        checkDim(input.dim);
        if (!(input.png instanceof Uint8Array) || input.png.length < 8) throw new Error('La foto del mapa llegó vacía.');
        const snap = {
          id: newId('snapshot'),
          worldId,
          dim: input.dim,
          genVersion: String(input.genVersion),
          x0: checkCoord(input.x0, 'x0'),
          z0: checkCoord(input.z0, 'z0'),
          x1: checkCoord(input.x1, 'x1'),
          z1: checkCoord(input.z1, 'z1'),
          scale: checkCoord(input.scale, 'de escala'),
          createdAt: nowIso(),
          png: new Uint8Array(input.png),
        };
        state.snapshots.push(snap);
        const { png, ...rest } = snap;
        return clone(rest);
      },

      async read(id) {
        const s = state.snapshots.find((x) => x.id === id);
        if (!s) throw new Error('No encontramos esa foto del mapa.');
        return new Uint8Array(s.png);
      },
    },

    backups: {
      async status() {
        return { ...clone(state.backupStatus), folder: state.settings.backupFolder };
      },

      async list() {
        return backups.map(publicBackup);
      },

      async create(kind = 'manual') {
        return makeBackup(kind);
      },

      async restore(id) {
        const target = backups.find((b) => b.id === id);
        if (!target) throw new Error('No encontramos ese respaldo.');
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

      async set(patch = {}) {
        const next = { ...state.settings };
        for (let [key, value] of Object.entries(patch)) {
          switch (key) {
            case 'theme':
              if (!THEMES.includes(value)) throw new Error(`Tema desconocido: "${value}".`);
              break;
            case 'language':
              if (!LANGUAGE_CHOICES.includes(value)) throw new Error(`Idioma desconocido: "${value}".`);
              break;
            case 'backupSchedule':
              if (!SETTINGS_SCHEDULES.includes(value)) throw new Error(`Frecuencia desconocida: "${value}".`);
              break;
            case 'backupKeep':
              if (!Number.isInteger(value) || value < 1 || value > 999) throw new Error('Las copias que se guardan deben ser un número entre 1 y 999.');
              break;
            case 'backupFolder':
              if (typeof value !== 'string' || !value.trim()) throw new Error('Elige una carpeta para los respaldos.');
              break;
            case 'showUnreliable':
            case 'showChunkGrid':
            case 'showSlimeChunks':
            case 'showTerrain':
            case 'checkUpdates':
              if (typeof value !== 'boolean') throw new Error(`El ajuste "${key}" debe ser sí o no.`);
              break;
            case 'syncFolder':
              if (value === null || isGooglePlace(value)) break;
              if (typeof value !== 'string' || !/^([a-z]:[\\/]|\\\\|\/)/i.test(value.trim())) throw new Error('Elige una carpeta completa para sincronizar');
              value = value.trim();
              break;
            case 'deviceName':
              value = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
              if (!value) throw new Error('Escribe un nombre para este dispositivo');
              if (value.length > DEVICE_NAME_MAX) throw new Error(`El nombre del dispositivo es demasiado largo (máximo ${DEVICE_NAME_MAX} letras)`);
              break;
            default:
              throw new Error(`Ajuste desconocido: "${key}".`);
          }
          next[key] = value;
        }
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
        return 'D:\\Respaldos\\Bedrock Atlas';
      },
      async saveFile({ defaultName } = {}) {
        return `D:\\Exportados\\${defaultName ?? 'mundo.atlas.json'}`;
      },
      async openFile() {
        // En el navegador no hay selector de archivos: se ofrece el último que se exportó.
        return lastFile;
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

function buildMarker(base, input, timestamp) {
  if (!DIMENSIONS.includes(input.dim)) throw new Error(`Dimensión desconocida: "${input.dim}".`);
  if (!MARKER_CATEGORIES.includes(input.category)) throw new Error(`Categoría desconocida: "${input.category}".`);
  const name = String(input.name ?? '').trim();
  if (!name) throw new Error('Escribe un nombre para el marcador.');
  for (const [label, v] of [['X', input.x], ['Z', input.z]]) {
    if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`La coordenada ${label} debe ser un número.`);
  }
  if (input.y != null && (typeof input.y !== 'number' || !Number.isFinite(input.y))) throw new Error('La coordenada Y debe ser un número.');
  const text = (v) => (v == null || String(v).trim() === '' ? null : String(v).trim());
  return {
    id: base.id,
    worldId: base.worldId,
    dim: input.dim,
    category: input.category,
    name,
    x: Math.round(input.x),
    y: input.y == null ? null : Math.round(input.y),
    z: Math.round(input.z),
    color: text(input.color),
    icon: text(input.icon),
    note: text(input.note),
    contents: text(input.contents),
    createdAt: base.createdAt,
    updatedAt: timestamp,
  };
}

function backupFileName(iso, kind, existing) {
  const stamp = iso.slice(0, 19).replace(/[-:]/g, '').replace('T', '-');
  let name = `bedrock-atlas-${stamp}-${kind}.db`;
  for (let n = 2; existing.some((b) => b.id === name); n++) name = `bedrock-atlas-${stamp}-${kind}-${n}.db`;
  return name;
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
  return {
    theme: 'dark',
    language: 'system',
    backupFolder: 'C:\\Users\\Usuario\\OneDrive\\Bedrock Atlas\\Respaldos',
    backupSchedule: 'daily-on-close',
    backupKeep: 30,
    showUnreliable: false,
    showChunkGrid: true,
    showSlimeChunks: false,
    showTerrain: false,
    checkUpdates: true,
    syncFolder: null,
    deviceName: 'Este dispositivo',
  };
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
    mark(P, '1.21.60', 'shipwreck', -1112, -344, 'moved', { realX: -1098, realY: 62, realZ: -351, note: 'Está unos bloques más al este.' }),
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
  const markers = [
    marker('marker-base', P, 'overworld', 'base', 'Base principal', 120, 64, -120, { note: 'Casa grande junto al río.', contents: 'Camas, mesa de encantamientos y yunque' }),
    marker('marker-almacen', P, 'overworld', 'storage', 'Almacén', 140, 63, -96, { contents: 'Hierro, redstone, comida y madera', color: 'blue' }),
    marker('marker-portal', P, 'overworld', 'portal', 'Portal al Nether', 96, 65, -150, { color: 'purple' }),
    marker('marker-granja', P, 'overworld', 'farm', 'Granja de hierro', -240, 72, 410, { note: 'Funciona con tres aldeanos.', color: 'green', icon: 'pickaxe' }),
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
    backupStatus: { lastBackupAt: at(base, { hours: 2 }), lastResult: 'ok', lastError: null },
  };
}

function sampleBackups(base, state) {
  // Cada respaldo viejo tiene un poco menos que el anterior.
  const worlds = state.worlds.length;
  const markers = state.markers.length;
  const marks = state.marks.length;
  const own = { name: state.settings.deviceName, own: true };
  const laptop = { name: 'Laptop', own: false };
  const rows = [
    ['auto', at(base, { hours: 2 }), 2.1, { worlds, markers, marks, snapshots: 0 }],
    ['manual', at(base, { days: 1, clock: [22, 40] }), 2.0, { worlds, markers: markers - 2, marks: marks - 2, snapshots: 0 }],
    ['auto', at(base, { days: 2, clock: [21, 14] }), 2.0, { worlds, markers: markers - 3, marks: marks - 6, snapshots: 0 }, laptop],
    ['pre-gen-change', at(base, { days: 4, clock: [19, 2] }), 3.4, { worlds: worlds - 1, markers: markers - 8, marks: marks - 15, snapshots: 1 }],
    ['auto', at(base, { days: 7, clock: [20, 30] }), 1.8, { worlds: worlds - 1, markers: markers - 10, marks: marks - 18, snapshots: 0 }, null], // de una versión vieja: no dice de qué PC
  ];
  const out = [];
  for (const [kind, createdAt, mb, sum, device = own] of rows) {
    out.push({
      id: backupFileName(createdAt, kind, out),
      kind,
      createdAt,
      device,
      sizeBytes: Math.round(mb * MB),
      summary: sum,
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
