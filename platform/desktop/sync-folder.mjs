// La carpeta de sincronización en disco (ADR 0009): el id de este dispositivo, leer los
// archivos de los demás y escribir el propio. Qué se hace con lo leído lo decide core/sync.
//
// Nada de aquí crea la carpeta: eso solo pasa al elegirla. Si falta después es porque se movió
// o no está conectada, y crear una vacía en su lugar haría parecer que todo está bien (ADR 0014).

import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync, renameSync, statSync, unlinkSync, watch, writeFileSync } from 'node:fs';
import { open, readFile, readdir, rename, stat, unlink } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import {
  MAP_FILE_TIMEOUT_MS,
  NEWER_FORMAT,
  SYNC_FILE_MAX_BYTES,
  deviceIdFromFileName,
  isDeviceId,
  isMapIndexName,
  isPhotoFileName,
  onePerDevice,
  parseSyncFile,
  syncFileName,
} from '../../core/sync/index.mjs';
import { perLanguage, t } from '../../core/i18n/index.mjs';
import { flushToDisk } from './flush.mjs';

/** Archivo con el id de este dispositivo, junto a atlas.db (fuera de la base: un respaldo no lo copia). */
export const DEVICE_FILE = 'device.json';

const MISSING =
  perLanguage(() => t('No se encuentra la carpeta de sincronización. Si la moviste o le cambiaste el nombre, elígela otra vez. Si está en la nube o en otro disco, revisa que esté conectada.'));
const BUSY = perLanguage(() => t('El archivo está ocupado: puede que la nube lo esté subiendo o bajando. Se vuelve a intentar solo.'));

/** Esperas entre intentos de escribir el archivo propio cuando otro programa lo tiene abierto (ms). */
export const WRITE_RETRIES = Object.freeze({ normal: [100, 250, 500], quit: [100, 250, 500, 1000, 1000] });

// EISDIR: hay una carpeta donde va el archivo (en Windows ese caso da EPERM).
const isLocked = (error) => ['EPERM', 'EBUSY', 'EACCES', 'EISDIR'].includes(error?.code);
const isGone = (error) => ['ENOENT', 'ENOTDIR'].includes(error?.code);

/**
 * El error al leer o escribir en la carpeta, en palabras simples: sin códigos ni rutas de
 * archivos temporales. El original queda en `cause`.
 * @param {any} error
 * @param {'read'|'write'} action
 */
function folderError(error, action) {
  let message =
    action === 'read'
      ? t('No se pudo leer la carpeta de sincronización. Se vuelve a intentar solo.')
      : t('No se pudo guardar en la carpeta de sincronización. Se vuelve a intentar solo.');
  if (isGone(error)) message = MISSING();
  else if (error?.code === 'ENOSPC') message = t('No queda espacio para guardar en la carpeta de sincronización.');
  else if (error?.code === 'EROFS') message = t('En la carpeta de sincronización no se puede guardar: es de solo lectura.');
  else if (isLocked(error)) {
    message =
      action === 'read'
        ? t('Windows no deja abrir la carpeta de sincronización. Revisa que tengas permiso o elige otra.')
        : t('No se pudo guardar en la carpeta de sincronización: otro programa tiene ocupado el archivo (casi siempre es la nube mientras lo sube). Se vuelve a intentar solo.');
  }
  return new Error(message, { cause: error });
}

/**
 * Id de este dispositivo. Se crea la primera vez y no cambia; no está en la base, así que
 * restaurar un respaldo (aunque venga de otro dispositivo) no lo cambia ni lo copia.
 * Si el archivo se dañó se crea uno nuevo: el dispositivo cuenta como otro y no se pierde nada.
 */
export function loadDeviceId(dataDir) {
  const path = join(dataDir, DEVICE_FILE);
  try {
    const raw = JSON.parse(readFileSync(path, 'utf8'));
    if (isDeviceId(raw?.deviceId)) return raw.deviceId;
  } catch {
    // no existe o está dañado
  }
  const deviceId = randomUUID();
  writeTextAtomic(path, `${JSON.stringify({ deviceId }, null, 2)}\n`);
  return deviceId;
}

/**
 * Carpeta que se sugiere: `OneDrive\Bedrock Atlas\Sincronización`, junto a los respaldos. Sin OneDrive,
 * ninguna. Se llama igual en todos los idiomas: dos PC tienen que coincidir en la misma.
 */
export function suggestedSyncFolder(env = process.env) {
  const oneDrive = env.OneDrive || env.ONEDRIVE || env.OneDriveConsumer || env.OneDriveCommercial;
  return oneDrive ? join(oneDrive, 'Bedrock Atlas', 'Sincronización') : null; // i18n: no se ve
}

/** Escribe `<archivo>.tmp` y lo renombra: nunca queda un archivo a medias. */
function replaceFile(target, text) {
  const tmp = `${target}.tmp`;
  try {
    writeFileSync(tmp, text, 'utf8');
    flushToDisk(tmp);
    renameSync(tmp, target);
  } catch (error) {
    try {
      unlinkSync(tmp);
    } catch {
      // no se alcanzó a crear, o se borra al escribir la próxima vez
    }
    throw error;
  }
}

/** Escribe el texto como UTF-8 sin dejar nunca un archivo a medias. */
export function writeTextAtomic(target, text) {
  try {
    replaceFile(target, text);
  } catch (error) {
    throw new Error(t('No se pudo guardar {target}: {message}', { target: basename(target), message: error.message }));
  }
  return statSync(target).size;
}

function namesIn(folder) {
  try {
    return readdirSync(folder).sort();
  } catch (error) {
    throw folderError(error, 'read');
  }
}

/**
 * Lee un archivo de sincronización; null si no es un archivo. `unknown`: no se sabe qué trae (no se
 * pudo leer, o es de una versión más nueva); si solo está dañado es false.
 */
function readEntry(folder, name, deviceId) {
  const copy = name !== syncFileName(deviceId);
  try {
    const path = join(folder, name);
    const st = statSync(path);
    if (!st.isFile()) return null;
    if (st.size > SYNC_FILE_MAX_BYTES) throw new Error(t('El archivo es demasiado grande.'));
    const bytes = readFileSync(path);
    const file = parseSyncFile(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength), { expectedDeviceId: deviceId });
    return { deviceId, copy, file, problem: null, unknown: false };
  } catch (error) {
    let problem = error.message;
    if (isLocked(error)) problem = BUSY();
    else if (isGone(error)) problem = t('El archivo desapareció mientras se leía. Se vuelve a intentar solo.');
    else if (error?.code && error.code !== NEWER_FORMAT) problem = t('No se pudo leer el archivo. Se vuelve a intentar solo.');
    return { deviceId, copy, file: null, problem, unknown: error?.code != null };
  }
}

/**
 * Lee los archivos de los otros dispositivos, juntos los de cada uno. Nunca falla por un archivo:
 * el que no se puede usar vuelve con `problem` (en palabras simples) y se vuelve a intentar la
 * próxima vez. Solo falla si no se puede leer la carpeta.
 * @returns {import('../../core/sync/round.mjs').FolderEntry[]}
 */
export function readOtherDevices(folder, ownDeviceId) {
  const entries = [];
  for (const name of namesIn(folder)) {
    const deviceId = deviceIdFromFileName(name);
    if (!deviceId || deviceId === ownDeviceId) continue;
    const entry = readEntry(folder, name, deviceId);
    if (entry) entries.push(entry);
  }
  return onePerDevice(entries);
}

/**
 * Lo que este dispositivo había dejado en la carpeta (contando las copias), para unirlo después
 * de recuperar una base dañada. Null si no hay nada que sirva; falla si no se sabe qué trae: antes
 * de reescribirlo hay que poder leerlo.
 * @returns {import('../../core/sync/round.mjs').FolderEntry|null}
 */
export function readOwnDevice(folder, deviceId) {
  const entries = namesIn(folder)
    .filter((name) => deviceIdFromFileName(name) === deviceId)
    .map((name) => readEntry(folder, name, deviceId))
    .filter(Boolean);
  const unread = entries.find((e) => e.unknown);
  if (unread) throw new Error(t('Todavía no se pudo leer lo que este dispositivo había guardado en la carpeta. {problem}', { problem: unread.problem }));
  const [own] = onePerDevice(entries);
  return own?.file ? own : null;
}

/** Lee el archivo propio tal como está en la carpeta (o null si no está o no se puede leer). */
export function readOwnFile(folder, deviceId) {
  return readEntry(folder, syncFileName(deviceId), deviceId)?.file ?? null;
}

/** Huella del archivo propio en el disco, para saber sin leerlo si alguien lo cambió; null si no está. */
export function ownFileStamp(folder, deviceId) {
  try {
    const st = statSync(join(folder, syncFileName(deviceId)));
    return `${st.size}|${st.mtimeMs}`;
  } catch {
    return null;
  }
}

/**
 * Escribe el archivo de este dispositivo. Si otro programa lo tiene abierto (la nube mientras lo
 * sube), vuelve a intentar unas pocas veces antes de fallar.
 * @param {string} folder
 * @param {string} deviceId
 * @param {string} text
 * @param {{ retries?: readonly number[] }} [options] esperas entre intentos (ms)
 */
export async function writeOwnFile(folder, deviceId, text, { retries = WRITE_RETRIES.normal } = {}) {
  const target = join(folder, syncFileName(deviceId));
  for (let attempt = 0; ; attempt++) {
    try {
      replaceFile(target, text);
      return;
    } catch (error) {
      if (!isLocked(error) || attempt >= retries.length) throw folderError(error, 'write');
      await sleep(retries[attempt]);
    }
  }
}

// ---------------------------------------------------------------- mapas reales y fotos

const mapFolderError = (message, code, cause) => Object.assign(new Error(message, { cause }), { friendly: true, code });

/** El error de un archivo de un mapa real o una foto, con los códigos que entienden real-map-sync.mjs y photo-sync.mjs. */
function mapFileError(error, action) {
  if (isLocked(error)) return mapFolderError(BUSY(), 'LOCKED', error);
  if (action === 'write') return mapFolderError(folderError(error, 'write').message, null, error);
  return mapFolderError(t('No se pudo leer el archivo. Se vuelve a intentar solo.'), isGone(error) ? 'NOT_FOUND' : null, error);
}

/** Una carpeta de red o de la nube puede no contestar nunca: se deja de esperar, para intentar otra vez después. */
async function inTime(promise, limitMs) {
  let timer;
  const late = new Promise((_, reject) => {
    timer = setTimeout(() => reject(mapFolderError(t('La carpeta de sincronización tardó demasiado en responder. Se vuelve a intentar solo.'), 'TIMEOUT')), limitMs);
    timer.unref();
  });
  try {
    return await Promise.race([promise, late]);
  } finally {
    clearTimeout(timer);
  }
}

/** Como replaceFile, sin detener la app mientras el disco trabaja: estos archivos pesan casi 3 MB. */
async function replaceLargeFile(target, text) {
  const tmp = `${target}.tmp`;
  try {
    const file = await open(tmp, 'w');
    try {
      await file.writeFile(text, 'utf8');
      await file.sync().catch((error) => {
        if (['EIO', 'ENOSPC'].includes(error?.code)) throw error; // en algunas carpetas de red no se puede (flush.mjs)
      });
    } finally {
      await file.close();
    }
    await rename(tmp, target);
  } catch (error) {
    await unlink(tmp).catch(() => {});
    throw error;
  }
}

/**
 * La carpeta, para pasar los datos de los mapas reales y las fotos de los marcadores (core/sync/). Con lecturas y escrituras
 * que no detienen la app. No crea la carpeta: si falta, es un error.
 * @param {string} folder
 * @param {{ retries?: readonly number[], limitMs?: number }} [options] esperas entre intentos de escribir, y cuánto esperar cada archivo (ms)
 * @returns {import('../../core/sync/real-map-sync.mjs').MapPlace}
 */
export function createMapFolder(folder, { retries = WRITE_RETRIES.normal, limitMs = MAP_FILE_TIMEOUT_MS } = {}) {
  /** Uno vacío es como si no estuviera: así se manda otra vez. */
  async function describe(name) {
    try {
      const st = await stat(join(folder, name));
      return st.isFile() && st.size > 0 ? { name, size: st.size, lastModified: st.mtimeMs } : null;
    } catch (error) {
      return isGone(error) ? null : { name, size: 0, lastModified: 0 }; // está, pero no se sabe más
    }
  }

  async function write(target, text) {
    for (let attempt = 0; ; attempt++) {
      try {
        return await replaceLargeFile(target, text);
      } catch (error) {
        if (!isLocked(error) || attempt >= retries.length) throw mapFileError(error, 'write');
        await sleep(retries[attempt]);
      }
    }
  }

  return {
    mayLag: true,
    list: async () => {
      const names = await inTime(readdir(folder), limitMs).catch((error) => {
        throw error.friendly ? error : mapFolderError(folderError(error, 'read').message, null, error);
      });
      // De los archivos de los dispositivos basta con el nombre: es para saber de quién hay.
      const devices = names.filter((name) => name.startsWith('atlas-sync-')).map((name) => ({ name, size: 0, lastModified: 0 }));
      const data = await Promise.all(names.filter((name) => /^atlas-(map|photo)-/.test(name)).map(describe));
      return [...devices, ...data.filter((f) => f !== null)];
    },
    read: (name) =>
      inTime(readFile(join(folder, name), 'utf8'), limitMs).catch((error) => {
        throw error.friendly ? error : mapFileError(error, 'read');
      }),
    write: (name, text) => inTime(write(join(folder, name), text), limitMs),
    remove: async ({ name }) => {
      await unlink(join(folder, name)).catch((error) => {
        if (!isGone(error)) throw mapFileError(error, 'write');
      });
    },
  };
}

// ---------------------------------------------------------------- mirar la carpeta

/**
 * Avisa cuando cambia el archivo de otro dispositivo o termina de llegar un mapa real o una foto. Es solo una pista (en
 * carpetas de red o de la nube puede no avisar): la revisión cada pocos minutos sigue igual.
 * @returns {{ stop: () => void }|null} null si no se pudo mirar (la carpeta no está)
 */
export function watchOtherDevices(folder, ownDeviceId, onChange, onLost = () => {}) {
  let watcher;
  try {
    watcher = watch(folder, { persistent: false }, (_event, name) => {
      const file = name ? String(name) : '';
      const id = deviceIdFromFileName(file);
      if (id ? id !== ownDeviceId : isMapIndexName(file) || isPhotoFileName(file)) onChange();
    });
  } catch {
    return null;
  }
  watcher.on('error', () => {
    watcher.close();
    onLost();
  });
  return { stop: () => watcher.close() };
}
