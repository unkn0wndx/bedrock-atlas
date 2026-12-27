// Pasar los datos de los mapas reales entre dispositivos (ADR 0031). Qué mapa usa cada mundo viaja en el
// archivo de cada dispositivo; aquí van los archivos: `atlas-map-<id>-<n>.json`, el 0 es el índice y de 1 en
// adelante, los datos. Nunca cambian: se mandan una vez y se bajan una vez.
//
// - De a un archivo, aparte de la sincronización normal: ella no espera a los mapas, y un error de un lado
//   no cuenta en el otro. Entre un archivo y otro se pregunta otra vez qué hace falta (`wanted`), y ahí se le
//   cede el paso a lo que esté esperando.
// - El índice va al final, allá y aquí: si está, lo demás también. Si algo se corta, se sigue con lo que falta.
// - Lo que ya no usa nadie se borra de allá después de unos días, y solo si se sabe con seguridad.
//
// Sin Node ni DOM: corre en el Worker del teléfono y en el proceso principal de la PC.

import { INDEX_MAX_BYTES, PART_MAX_BYTES, partsOf } from '../real-map/format.mjs';
import { decodeIndex } from '../real-map/store.mjs';
import { fileErrorMessage, folderErrorMessage } from './folder-port.mjs';
import { deviceIdFromFileName } from './format.mjs';
import { t } from '../i18n/index.mjs';

const MAP_FILE_KIND = 'bedrock-atlas-map';
const MAP_FILE_FORMAT = 1;

/** Cuánto se espera cada archivo (ms): son casi 3 MB de texto y el internet puede ser lento. */
export const MAP_FILE_TIMEOUT_MS = 5 * 60_000;
/** Lo que no usa nadie se queda allá este tiempo, por si un dispositivo todavía no dijo que lo usa. */
export const KEEP_UNUSED_MS = 7 * 24 * 60 * 60_000;
/** Si falla una y otra vez se espera cada vez más, hasta esto: cada intento puede gastar 3 MB de datos. */
const MAX_WAIT_MS = 30 * 60_000;

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
/** También cuentan las copias "… (1).json" que hace la nube cuando hay dos con el mismo nombre. */
const MAP_FILE_RE = new RegExp(`^atlas-map-(${UUID})-(\\d{1,3})(?: \\(\\d{1,4}\\))?\\.json$`);
/** Cualquier archivo de un mapa, también uno a medio escribir o una copia con otro nombre. */
const MAP_ANY_RE = new RegExp(`^atlas-map-(${UUID})-`);
const DEVICE_ANY_RE = new RegExp(`^atlas-sync-(${UUID})`);

/**
 * @typedef {import('./folder-port.mjs').FolderFile} FolderFile
 *
 * @typedef {object} MapPlace             Dónde se dejan los archivos: una carpeta o Google Drive.
 * @property {() => Promise<FolderFile[]>} list   Todo lo que hay, también los archivos de los dispositivos.
 * @property {(name: string, id: string|null) => Promise<string>} read
 * @property {(name: string, text: string, options?: { isNew?: boolean }) => Promise<unknown>} write
 *   Reemplaza el que haya con ese nombre. isNew: ya se sabe que no hay ninguno.
 * @property {((file: FolderFile) => Promise<unknown>)|null} [remove]   Null donde no se puede borrar: ahí no se limpia.
 * @property {boolean} [mayLag]           La nube puede no haber traído todavía todos los archivos, sin decirlo.
 *
 * @typedef {object} MapRound
 * @property {() => Promise<Iterable<string>>} wanted   Los mapas que usa algún mundo de aquí, en este momento.
 * @property {string} deviceId
 * @property {(id: string) => void} [onArrived]         Terminó de llegar un mapa: ya se puede dibujar.
 * @property {Array<{ deviceId: string, state: import('./format.mjs').SyncState }>|null} [remotes]
 *   Lo que se leyó de los demás en esta vuelta (collectRemotes). Sin esto no se limpia.
 * @property {FolderFile[]|null} [files]                La lista del lugar, si se acaba de pedir.
 * @property {boolean} [force]                          Lo pidió el usuario: no se espera aunque haya fallado hace poco.
 *
 * @typedef {{ name: string, run: () => Promise<void>, sends?: boolean }} Step   Lo que sigue: pasar un archivo.
 */

// ---------------------------------------------------------------- cada archivo

const CRC_TABLE = new Uint32Array(256).map((_, i) => {
  let c = i;
  for (let bit = 0; bit < 8; bit++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  return c;
});

/** @param {Uint8Array} bytes */
function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return ((c ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0');
}

const BASE64_STEP = 3 * 8192; // múltiplo de 3: los pedazos se pueden pegar

/** @param {Uint8Array} bytes */
export function toBase64(bytes) {
  let text = '';
  // Con apply y no con «...»: es seis veces más rápido, y en la PC esto corre en el proceso principal.
  for (let at = 0; at < bytes.length; at += BASE64_STEP) text += btoa(String.fromCharCode.apply(null, /** @type {any} */ (bytes.subarray(at, at + BASE64_STEP))));
  return text;
}

export function fromBase64(text) {
  const raw = atob(text);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

export const base64Length = (size) => 4 * Math.ceil(size / 3);
/** Lo más que puede pesar allá un archivo: más grande que esto no es de la app. */
const maxTextLength = (n) => base64Length(n === 0 ? INDEX_MAX_BYTES : PART_MAX_BYTES) + 1024;

export const mapFileName = (id, n) => `atlas-map-${id}-${n}.json`;
/** ¿Es el índice de un mapa? Va al final: cuando aparece, ya se puede bajar. */
export const isMapIndexName = (name) => MAP_FILE_RE.exec(name)?.[2] === '0';

/** Un error que ya trae su mensaje. `oneFile`: es de ese archivo, los demás se pueden seguir pasando. */
export const mapError = (message, { oneFile = false, cause = undefined } = {}) =>
  Object.assign(new Error(message, cause === undefined ? undefined : { cause }), { friendly: true, oneFile });

const damaged = () => mapError(t('Un archivo del mapa real llegó incompleto o dañado. Se vuelve a pedir solo.'), { oneFile: true });

/** El texto de un archivo: los bytes en base64 y con qué comprobar que llegó completo. */
export function encodeMapFile(id, n, bytes) {
  return JSON.stringify({ kind: MAP_FILE_KIND, format: MAP_FILE_FORMAT, id, n, size: bytes.length, crc32: crc32(bytes), data: toBase64(bytes) });
}

/** Los bytes de un archivo. Falla si está cortado, cambiado o no es el que se pidió. @returns {Uint8Array} */
export function decodeMapFile(text, id, n) {
  let bytes;
  let file;
  try {
    file = JSON.parse(text);
    if (file.kind === MAP_FILE_KIND && file.format === MAP_FILE_FORMAT) bytes = fromBase64(file.data);
  } catch {
    throw damaged();
  }
  if (file?.kind === MAP_FILE_KIND && Number.isInteger(file.format) && file.format > MAP_FILE_FORMAT) {
    throw mapError(t('Este mapa real se guardó con una versión más nueva de la app. Actualízala para verlo.'), { oneFile: true });
  }
  if (!bytes || file.id !== id || file.n !== n || file.size !== bytes.length || file.crc32 !== crc32(bytes)) throw damaged();
  return bytes;
}

/** Los archivos de cada mapa, por número. Puede haber más de uno con el mismo. @returns {Map<string, Map<number, FolderFile[]>>} */
function mapFilesIn(files) {
  const maps = new Map();
  for (const f of files) {
    const m = MAP_FILE_RE.exec(f?.name);
    if (!m) continue;
    const parts = maps.get(m[1]) ?? new Map();
    maps.set(m[1], parts);
    parts.set(Number(m[2]), [...(parts.get(Number(m[2])) ?? []), f]);
  }
  return maps;
}

// ---------------------------------------------------------------- limpieza

/**
 * ¿Se sabe qué usa cada dispositivo de la lista? Si de uno solo se ve un archivo a medio escribir (.tmp), o trae
 * algo que esta versión no entiende (`unread`), no.
 * @param {(state: import('./format.mjs').SyncState) => boolean} unread
 */
export function everyoneRead(files, remotes, deviceId, mayLag, unread) {
  const others = remotes.filter((r) => r.deviceId !== deviceId);
  if (!others.length && mayLag) return false; // recién elegida la carpeta, los demás pueden venir en camino
  if (others.some((r) => unread(r.state))) return false;
  const listed = files.filter((f) => ![null, deviceId].includes(deviceIdFromFileName(f?.name)));
  if (listed.length !== others.length) return false;
  const known = new Set([deviceId, ...others.map((r) => r.deviceId)]);
  return files.every((f) => {
    const id = DEVICE_ANY_RE.exec(f?.name)?.[1];
    return !id || known.has(id);
  });
}

/** Los archivos que se pueden borrar de allá: de mapas que no usa nadie y que llevan días sin cambiar. */
function unusedFiles(files, remotes, wanted, before) {
  const used = new Set([...wanted, ...remotes.flatMap((r) => r.state.worlds.map((w) => w.realMap?.id))]);
  /** @type {Map<string, FolderFile[]>} */
  const unused = new Map();
  for (const f of files) {
    const id = MAP_ANY_RE.exec(f?.name)?.[1];
    if (id && !used.has(id)) unused.set(id, [...(unused.get(id) ?? []), f]);
  }
  // Sin fecha (algunas nubes no la dicen) no se sabe si es de hace poco. El índice (el 0) va primero:
  // si se corta, nadie empieza a bajar un mapa al que le faltan archivos.
  return [...unused.values()]
    .filter((list) => list.every((f) => f.lastModified > 0 && f.lastModified < before))
    .flatMap((list) => list.sort((a, b) => (a.name < b.name ? -1 : 1)));
}

// ---------------------------------------------------------------- pasar los archivos

/**
 * Uno por dispositivo, aunque se cambie de lugar. Quien sincroniza llama a `run` al terminar cada vuelta.
 * @param {{ store: import('../real-map/store.mjs').RealMapStore, onArrived?: (id: string) => void, now?: () => Date }} options
 *   - onArrived: terminó de llegar un mapa; lo que se recordaba de él ya no vale. Va antes que el de la vuelta.
 */
export function createRealMapSync({ store, onArrived: arrived = () => {}, now = () => new Date() }) {
  /** Lo que pidió la última vuelta; null: detenido. @type {(MapRound & { place: MapPlace })|null} */
  let job = null;
  /** @type {Promise<void>|null} */
  let running = null;
  /** Cambia al detenerse: lo que estaba en curso ya no toca el estado. */
  let turn = 0;
  let status = { realMaps: /** @type {import('../api/contract.mjs').SyncStatus['realMaps']} */ (null), realMapsError: /** @type {string|null} */ (null) };
  let failures = 0;
  let waitUntil = 0;
  /** Los mapas que se usaban la última vez que se revisó, y si no quedó nada pendiente. */
  let checked = { wanted: '', done: false };
  /**
   * El índice de cada mapa que se usa, ya revisado, y lo que mide cada archivo según él. Aquí espera también el
   * que se bajó, hasta que lleguen los datos.
   * @type {Map<string, { bytes: Uint8Array, sizes: number[] }>}
   */
  const indexes = new Map();

  /** Revisa un índice y lo recuerda. Falla si no sirve o es de otro mapa. */
  function keepIndex(id, bytes) {
    let index;
    try {
      index = decodeIndex(bytes);
    } catch (cause) {
      throw mapError(cause.message, { oneFile: true, cause }); // dañado, o de una versión más nueva
    }
    if (index.id !== id) throw damaged();
    const sizes = new Array(partsOf(index) + 1).fill(0);
    sizes[0] = bytes.length;
    for (const dim of Object.values(index.dims)) for (const [, , part, offset, length] of [...dim.near, ...dim.far]) sizes[part] = Math.max(sizes[part], offset + length);
    indexes.set(id, { bytes, sizes });
  }

  async function save(id, n, bytes) {
    try {
      await store.write(id, n, bytes);
    } catch (cause) {
      const full = [cause, cause?.cause].some((e) => e?.name === 'QuotaExceededError' || e?.code === 'ENOSPC');
      throw mapError(full ? t('No queda espacio en este dispositivo para guardar el mapa real.') : t('No se pudo guardar el mapa real en este dispositivo.'), { cause });
    }
  }

  /** Baja un archivo. Si hay copias sirve la primera que esté bien. */
  async function download(place, id, n, files) {
    let problem = damaged();
    for (const f of [...files].sort((a, b) => b.lastModified - a.lastModified)) {
      if (Number(f.size) > maxTextLength(n)) continue;
      try {
        const bytes = decodeMapFile(String(await place.read(f.name, f.id ?? null)), id, n);
        if (n > 0 && bytes.length < (indexes.get(id)?.sizes[n] ?? 0)) throw damaged();
        return bytes;
      } catch (error) {
        if (['NOT_FOUND', 'TOO_LARGE', 'NOT_TEXT', 'LOCKED'].includes(error?.code)) problem = mapError(fileErrorMessage(error), { oneFile: true, cause: error });
        else if (error?.oneFile) problem = error;
        else throw error;
      }
    }
    throw problem;
  }

  async function upload(place, id, n, size) {
    const bytes = await store.read(id, n);
    if (!bytes || bytes.length < size) throw mapError(t('El mapa real está dañado.'), { oneFile: true });
    try {
      await place.write(mapFileName(id, n), encodeMapFile(id, n, bytes));
    } catch (error) {
      throw error?.code === 'LOCKED' ? mapError(fileErrorMessage(error), { oneFile: true, cause: error }) : error;
    }
  }

  /** Si ya están todos los datos, guarda el índice: el mapa está completo. */
  async function finish(id, onArrived) {
    const index = indexes.get(id);
    const here = new Set(await store.files(id));
    if (!index || index.sizes.some((_, n) => n > 0 && !here.has(n))) return;
    await save(id, 0, index.bytes);
    arrived(id);
    onArrived?.(id);
  }

  /** El índice que ya hay aquí, si sirve. Si está dañado se baja otra vez. */
  async function recallIndex(id, here) {
    if (indexes.has(id) || !here.has(0)) return;
    const bytes = await store.read(id, 0);
    try {
      if (bytes) keepIndex(id, bytes);
    } catch {
      // como si no estuviera
    }
  }

  /**
   * Qué archivo sigue y cuánto falta. Primero lo que falta aquí: es lo que alguien está esperando para ver.
   * @param {MapRound & { place: MapPlace }} current
   * @param {string[]} wanted
   * @param {FolderFile[]} files
   * @param {Set<string>} tried   los que ya se intentaron en esta pasada
   * @param {Set<string>} sent    los que ya se mandaron: la lista de la nube puede tardar en mostrarlos
   */
  async function nextFile({ place, onArrived }, wanted, files, tried, sent) {
    const there = mapFilesIn(files);
    const down = { done: 0, total: 0, step: /** @type {Step|null} */ (null), missing: false };
    const up = { done: 0, total: 0, step: /** @type {Step|null} */ (null) };

    for (const id of wanted) {
      const remote = there.get(id) ?? new Map();
      const here = new Set(await store.files(id));
      await recallIndex(id, here);
      const sizes = indexes.get(id)?.sizes ?? null;
      const name = (n) => mapFileName(id, n);
      /** Los que sirven allá: uno que pesa menos de lo que debe está a medias. */
      const good = (n) => (remote.get(n) ?? []).filter((f) => !(f.size > 0) || f.size >= base64Length(sizes?.[n] ?? 0));

      if (sizes?.every((_, n) => here.has(n))) {
        // Está completo aquí: se manda lo que falte allá, y el índice cuando ya esté todo lo demás.
        const absent = [...sizes.keys()].filter((n) => !good(n).length && !sent.has(name(n)));
        if (!absent.length) continue;
        up.total += sizes.length;
        up.done += sizes.length - absent.length;
        const parts = absent.filter((n) => n > 0);
        const n = (parts.length ? parts : [0]).find((x) => !tried.has(name(x)));
        if (n !== undefined) up.step ??= { name: name(n), run: () => upload(place, id, n, sizes[n]), sends: true };
        continue;
      }

      if (!sizes) {
        if (!remote.has(0)) continue; // allá todavía no está completo
        down.total += remote.size;
        down.done += [...remote.keys()].filter((n) => here.has(n)).length;
        if (tried.has(name(0))) continue;
        down.step ??= {
          name: name(0),
          run: async () => {
            keepIndex(id, await download(place, id, 0, remote.get(0)));
            await finish(id, onArrived);
          },
        };
        continue;
      }

      const absent = [...sizes.keys()].filter((n) => n > 0 && !here.has(n));
      down.total += sizes.length;
      down.done += sizes.length - 1 - absent.length;
      down.missing ||= absent.some((n) => !good(n).length);
      const n = absent.find((x) => good(x).length && !tried.has(name(x)));
      if (n !== undefined) {
        down.step ??= {
          name: name(n),
          run: async () => {
            await save(id, n, await download(place, id, n, good(n)));
            await finish(id, onArrived);
          },
        };
      } else if (!absent.length && !tried.has(name(0))) {
        down.step ??= { name: name(0), run: () => finish(id, onArrived) }; // la vez pasada se cortó justo antes
      }
    }

    const direction = down.step || (down.total && !up.step) ? 'down' : 'up';
    const { done, total } = direction === 'down' ? down : up;
    return { step: down.step ?? up.step, progress: total ? { direction, done, total } : null, missing: down.missing };
  }

  /**
   * Una pasada: archivo por archivo hasta que no falte nada o algo falle.
   * @param {MapRound & { place: MapPlace }} current
   * @param {boolean} fresh   la vuelta acaba de terminar: lo que leyó todavía vale
   */
  async function pass(current, fresh) {
    const mine = turn;
    const { place, force = false } = current;
    const remotes = (fresh && current.remotes) || null;
    let files = (fresh && current.files) || null;
    const tried = new Set();
    const sent = new Set();
    let problem = /** @type {string|null} */ (null);
    let missing = false;
    let moved = false;
    for (let first = true; ; first = false) {
      let step = /** @type {Step|null} */ (null);
      try {
        const wanted = [...(await current.wanted())].sort();
        if (turn !== mine) return;
        if (first) {
          const same = checked.wanted === wanted.join();
          // Después de un cambio que no es de mapas no hay nada que pedirle a la nube.
          if (same && checked.done && !remotes && !force) return;
          for (const id of indexes.keys()) if (!wanted.includes(id)) indexes.delete(id);
          if (wanted.length || remotes) files ??= await place.list();
          if (remotes) await clean(current, remotes, wanted, files ?? [], () => turn === mine);
          if (turn !== mine || (same && !force && now().getTime() < waitUntil)) return;
          checked = { wanted: wanted.join(), done: false };
        }
        const next = await nextFile(current, wanted, files ?? (wanted.length ? await place.list() : []), tried, sent);
        files = null;
        if (turn !== mine) return;
        status = { realMaps: next.progress, realMapsError: problem };
        missing = next.missing;
        step = next.step;
        if (!step) break;
        tried.add(step.name);
        await step.run();
        if (turn !== mine) return;
        if (step.sends) sent.add(step.name);
        moved = true;
      } catch (error) {
        if (turn !== mine) return;
        problem = messageFor(error);
        if (!error?.oneFile) break; // con los demás archivos pasaría lo mismo
      }
    }
    failures = !problem ? 0 : moved ? 1 : failures + 1;
    waitUntil = problem ? now().getTime() + Math.min(MAX_WAIT_MS, 60_000 * 2 ** failures) : 0;
    checked.done = !problem && !status.realMaps;
    status = { ...status, realMapsError: problem ?? (missing ? t('Al mapa real todavía le faltan archivos por llegar. Se vuelve a intentar solo.') : null) };
  }

  /** Borra de allá lo que ya no usa nadie. Si no se puede, se intenta en otra vuelta: al usuario no le estorba. */
  async function clean({ place, deviceId }, remotes, wanted, files, going) {
    if (!place.remove || !everyoneRead(files, remotes, deviceId, place.mayLag, (state) => state.worlds.some((w) => w.realMapUnread))) return;
    try {
      for (const f of unusedFiles(files, remotes, wanted, now().getTime() - KEEP_UNUSED_MS)) {
        if (!going()) return;
        await place.remove(f);
      }
    } catch {
      // en otra vuelta
    }
  }

  async function passes() {
    try {
      let last = null;
      for (let fresh = true; job && job !== last; fresh = false) {
        last = job;
        await pass(job, fresh);
      }
    } finally {
      running = null;
    }
  }

  function pause() {
    turn++;
    job = null;
  }

  return {
    /**
     * Pasa lo que falte, en segundo plano. No hay que esperarla: nunca falla, y si ya hay una en curso, esa
     * sigue y revisa otra vez al terminar. Se llama después de escribir el archivo propio: la referencia va
     * antes que los datos.
     * @param {MapPlace} place
     * @param {MapRound} round
     */
    run(place, round) {
      job = { ...round, place };
      running ??= passes();
      return running;
    },

    /** Se detiene después del archivo en curso (la app se fue al fondo o se cierra). Sigue con el próximo `run`. */
    pause,

    /** Se detiene y olvida cómo iba: se desconectó o se cambió de lugar. */
    reset() {
      pause();
      status = { realMaps: null, realMapsError: null };
      failures = waitUntil = 0;
      checked = { wanted: '', done: false };
    },

    /** Para `sync.status()`. @returns {Pick<import('../api/contract.mjs').SyncStatus, 'realMaps'|'realMapsError'>} */
    status: () => ({ realMaps: status.realMaps && { ...status.realMaps }, realMapsError: status.realMapsError }),

    /** Espera a que termine lo que está en curso (para pruebas). */
    idle: () => running ?? Promise.resolve(),
  };
}

function messageFor(error) {
  if (error?.code === 'FULL') return t('No hay espacio en tu Google Drive para el mapa real. Libera espacio y se manda solo.');
  return folderErrorMessage(error, t('No se pudo pasar el mapa real.'));
}
