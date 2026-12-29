// Pasar las fotos de los marcadores (ADR 0036) y de las estructuras (ADR 0042) entre dispositivos. Qué fotos tiene cada
// uno viaja en el archivo de cada dispositivo; aquí van las imágenes: `atlas-photo-<id>.json`, una por archivo. Nunca cambian: se
// mandan una vez y se bajan una vez. Lo mismo que los mapas reales (real-map-sync.mjs), pero cada foto es un solo
// archivo y su id dice si llegó bien.
//
// - De a una, aparte de la sincronización normal: ella no espera a las fotos, y un error de un lado no cuenta en
//   el otro. Primero las que faltan aquí: son las que alguien quiere ver.
// - Lo que ya no usa nadie se borra de allá, si lleva más de una semana y se sabe con seguridad.
//
// Sin Node ni DOM: corre en el Worker del teléfono y en el proceso principal de la PC.

import { PHOTO_MAX_BYTES, isPhotoId, photoBytes, photoId } from '../photos/format.mjs';
import { fileErrorMessage, folderErrorMessage } from './folder-port.mjs';
import { KEEP_UNUSED_MS, base64Length, everyoneRead, fromBase64, mapError, toBase64 } from './real-map-sync.mjs';
import { t } from '../i18n/index.mjs';

const PHOTO_FILE_KIND = 'bedrock-atlas-photo';
const PHOTO_FILE_FORMAT = 1;
/** Si falla una y otra vez se espera cada vez más, hasta esto. */
const MAX_WAIT_MS = 30 * 60_000;

/** También cuentan las copias "… (1).json" que hace la nube cuando hay dos con el mismo nombre. */
const PHOTO_FILE_RE = /^atlas-photo-([0-9a-f]{32})(?: \(\d{1,4}\))?\.json$/;
/** Cualquier archivo de una foto, también uno a medio escribir o una copia con otro nombre. */
const PHOTO_ANY_RE = /^atlas-photo-([0-9a-f]{32})\b/;

/**
 * @typedef {import('./folder-port.mjs').FolderFile} FolderFile
 * @typedef {import('./real-map-sync.mjs').MapPlace} FilePlace
 *
 * @typedef {object} PhotoRound
 * @property {() => Promise<Map<string, number>>} wanted   Las fotos que usa algo de aquí, en este momento: id → lo que pesa.
 * @property {string} deviceId
 * @property {() => void} [onArrived]                      Llegó una foto: ya se puede ver.
 * @property {Array<{ deviceId: string, state: import('./format.mjs').SyncState }>|null} [remotes]
 *   Lo que se leyó de los demás en esta vuelta (collectRemotes). Sin esto no se limpia.
 * @property {FolderFile[]|null} [files]                   La lista del lugar, si se acaba de pedir.
 * @property {boolean} [force]                             Lo pidió el usuario: no se espera aunque haya fallado hace poco.
 */

export const photoFileName = (id) => `atlas-photo-${id}.json`;
export const isPhotoFileName = (name) => PHOTO_FILE_RE.test(name);

const damaged = () => mapError(t('Una foto llegó incompleta o dañada. Se vuelve a pedir sola.'), { oneFile: true });

/** El texto de un archivo: la imagen en base64. Con qué comprobarla es su id. */
export const encodePhotoFile = (id, bytes) => JSON.stringify({ kind: PHOTO_FILE_KIND, format: PHOTO_FILE_FORMAT, id, data: toBase64(bytes) });

/** Los bytes de una foto. Falla si está cortada, cambiada o no es la que se pidió. @returns {Promise<Uint8Array>} */
export async function decodePhotoFile(text, id) {
  let file;
  try {
    file = JSON.parse(text);
  } catch {
    throw damaged();
  }
  if (file?.kind === PHOTO_FILE_KIND && Number.isInteger(file.format) && file.format > PHOTO_FILE_FORMAT) {
    throw mapError(t('Una foto se guardó con una versión más nueva de la app. Actualízala para verla.'), { oneFile: true });
  }
  try {
    const bytes = photoBytes(fromBase64(file.data));
    if (file.kind === PHOTO_FILE_KIND && (await photoId(bytes)) === id) return bytes;
  } catch {
    // no es una imagen, o no es base64
  }
  throw damaged();
}

/** @returns {Map<string, FolderFile[]>} los archivos de cada foto */
function photoFilesIn(files) {
  const photos = new Map();
  for (const f of files) {
    const id = PHOTO_FILE_RE.exec(f?.name)?.[1];
    if (id) photos.set(id, [...(photos.get(id) ?? []), f]);
  }
  return photos;
}

/**
 * Uno por dispositivo, aunque se cambie de lugar. Quien sincroniza llama a `run` al terminar cada vuelta.
 * @param {{ store: import('../photos/store.mjs').PhotoStore, now?: () => Date }} options
 */
export function createPhotoSync({ store, now = () => new Date() }) {
  /** Lo que pidió la última vuelta; null: detenido. @type {(PhotoRound & { place: FilePlace })|null} */
  let job = null;
  /** @type {Promise<void>|null} */
  let running = null;
  /** Cambia al detenerse: lo que estaba en curso ya no toca el estado. */
  let turn = 0;
  let status = { photos: /** @type {import('../api/contract.mjs').SyncStatus['photos']} */ (null), photosError: /** @type {string|null} */ (null) };
  let failures = 0;
  let waitUntil = 0;
  /** Las fotos que se usaban la última vez que se revisó, y si no quedó nada pendiente. */
  let checked = { wanted: '', done: false };

  /** Baja una foto. Si hay copias sirve la primera que esté bien. */
  async function download(place, id, files) {
    let problem = damaged();
    for (const f of [...files].sort((a, b) => b.lastModified - a.lastModified)) {
      if (Number(f.size) > base64Length(PHOTO_MAX_BYTES) + 1024) continue; // no es de la app
      try {
        return await save(id, await decodePhotoFile(String(await place.read(f.name, f.id ?? null)), id));
      } catch (error) {
        if (['NOT_FOUND', 'TOO_LARGE', 'NOT_TEXT', 'LOCKED'].includes(error?.code)) problem = mapError(fileErrorMessage(error), { oneFile: true, cause: error });
        else if (error?.oneFile) problem = error;
        else throw error;
      }
    }
    throw problem;
  }

  async function save(id, bytes) {
    try {
      await store.write(id, bytes);
    } catch (cause) {
      const full = [cause, cause?.cause].some((e) => e?.name === 'QuotaExceededError' || e?.code === 'ENOSPC');
      throw mapError(full ? t('No queda espacio en este dispositivo para guardar las fotos.') : t('No se pudo guardar una foto en este dispositivo.'), { cause });
    }
  }

  /** @param {boolean} isNew  no hay ninguno allá con ese nombre */
  async function upload(place, id, isNew) {
    const bytes = await store.read(id);
    if (!bytes || (await photoId(bytes)) !== id) throw mapError(t('Una foto de este dispositivo está dañada y no se puede mandar.'), { oneFile: true });
    try {
      await place.write(photoFileName(id), encodePhotoFile(id, bytes), { isNew });
    } catch (error) {
      throw error?.code === 'LOCKED' ? mapError(fileErrorMessage(error), { oneFile: true, cause: error }) : error;
    }
  }

  /**
   * Una pasada: foto por foto hasta que no falte ninguna o algo falle.
   * @param {PhotoRound & { place: FilePlace }} current
   * @param {boolean} fresh   la vuelta acaba de terminar: lo que leyó todavía vale
   */
  async function pass(current, fresh) {
    const mine = turn;
    const { place, force = false, onArrived } = current;
    const remotes = (fresh && current.remotes) || null;
    /** Se pide una vez por pasada: lo que cambie allá mientras tanto se ve en la próxima vuelta. */
    let there = /** @type {Map<string, FolderFile[]>|null} */ (null);
    const tried = new Set();
    const moved = { down: 0, up: 0 };
    let problem = /** @type {string|null} */ (null);
    for (;;) {
      try {
        const wanted = await current.wanted();
        if (turn !== mine) return;
        const key = [...wanted.keys()].sort().join();
        if (!there) {
          const same = checked.wanted === key;
          // Después de un cambio que no es de fotos no hay nada que pedirle a la nube.
          if (same && checked.done && !remotes && !force) return;
          const files = (fresh && current.files) || (wanted.size || remotes ? await place.list() : []);
          if (remotes) await clean(current, remotes, wanted, files, () => turn === mine);
          if (turn !== mine || (same && !force && now().getTime() < waitUntil)) return;
          there = photoFilesIn(files);
        }
        checked = { wanted: key, done: false };

        const here = new Set(await store.list());
        /** Las que sirven allá: una que pesa menos de lo que debe está a medias. */
        const good = (id) => (there.get(id) ?? []).filter((f) => !(f.size > 0) || f.size >= base64Length(wanted.get(id) ?? 0));
        const down = [...wanted.keys()].filter((id) => !here.has(id) && good(id).length);
        const up = [...wanted.keys()].filter((id) => here.has(id) && !good(id).length);
        const next = (list) => list.find((id) => !tried.has(id));
        const direction = next(down) || (down.length && !next(up)) ? 'down' : 'up';
        const left = direction === 'down' ? down : up;
        if (turn !== mine) return;
        status = { photos: left.length ? { direction, done: moved[direction], total: moved[direction] + left.length } : null, photosError: problem };
        const id = next(left);
        if (!id) break;
        tried.add(id);
        if (direction === 'down') await download(place, id, good(id));
        else {
          await upload(place, id, !there.has(id));
          there.set(id, [{ name: photoFileName(id), size: 0, lastModified: 0 }]);
        }
        if (turn !== mine) return;
        moved[direction]++;
        if (direction === 'down') onArrived?.();
      } catch (error) {
        if (turn !== mine) return;
        problem = messageFor(error);
        if (!error?.oneFile) break; // con las demás pasaría lo mismo
      }
    }
    failures = !problem ? 0 : moved.down + moved.up ? 1 : failures + 1;
    waitUntil = problem ? now().getTime() + Math.min(MAX_WAIT_MS, 60_000 * 2 ** failures) : 0;
    checked.done = !problem && !status.photos;
    status = { ...status, photosError: problem };
  }

  /** Borra de allá las que ya no usa nadie. Si no se puede, se intenta en otra vuelta: al usuario no le estorba. */
  async function clean({ place, deviceId }, remotes, wanted, files, going) {
    const owners = (state) => [...state.markers, ...state.marks];
    if (!place.remove || !everyoneRead(files, remotes, deviceId, place.mayLag, (state) => owners(state).some((m) => m.photosUnread))) return;
    const used = new Set([...wanted.keys(), ...remotes.flatMap((r) => owners(r.state).flatMap((m) => (m.photos ?? []).map((p) => p.id)))]);
    const before = now().getTime() - KEEP_UNUSED_MS;
    try {
      for (const f of files) {
        const id = PHOTO_ANY_RE.exec(f?.name)?.[1];
        // Sin fecha (algunas nubes no la dicen) no se sabe si es de hace poco.
        if (!isPhotoId(id) || used.has(id) || !(f.lastModified > 0 && f.lastModified < before)) continue;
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
     * Pasa lo que falte, en segundo plano. No hay que esperarla: nunca falla, y si ya hay una en curso, esa sigue y
     * revisa otra vez al terminar. Se llama después de escribir el archivo propio: así los demás ya saben que se usan.
     * @param {FilePlace} place
     * @param {PhotoRound} round
     */
    run(place, round) {
      job = { ...round, place };
      running ??= passes();
      return running;
    },

    /** Se detiene después de la foto en curso (la app se fue al fondo o se cierra). Sigue con el próximo `run`. */
    pause,

    /** Se detiene y olvida cómo iba: se desconectó o se cambió de lugar. */
    reset() {
      pause();
      status = { photos: null, photosError: null };
      failures = waitUntil = 0;
      checked = { wanted: '', done: false };
    },

    /** Para `sync.status()`. @returns {Pick<import('../api/contract.mjs').SyncStatus, 'photos'|'photosError'>} */
    status: () => ({ photos: status.photos && { ...status.photos }, photosError: status.photosError }),

    /** Espera a que termine lo que está en curso (para pruebas). */
    idle: () => running ?? Promise.resolve(),
  };
}

function messageFor(error) {
  if (error?.code === 'FULL') return t('No hay espacio en tu Google Drive para las fotos. Libera espacio y se mandan solas.');
  return folderErrorMessage(error, t('No se pudieron pasar tus fotos.'));
}
