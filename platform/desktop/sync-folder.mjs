// La carpeta de sincronización en disco (ADR 0009): el id de este dispositivo, leer los
// archivos de los demás y escribir el propio. Qué se hace con lo leído lo decide core/sync.

import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, watch, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { SYNC_FILE_MAX_BYTES, deviceIdFromFileName, isDeviceId, parseSyncFile, syncFileName } from '../../core/sync/index.mjs';

/** Archivo con el id de este dispositivo, junto a atlas.db (fuera de la base: un respaldo no lo copia). */
export const DEVICE_FILE = 'device.json';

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

/** Carpeta que se sugiere: `OneDrive\Bedrock Atlas\Sincronización`, junto a los respaldos. Sin OneDrive, ninguna. */
export function suggestedSyncFolder(env = process.env) {
  const oneDrive = env.OneDrive || env.ONEDRIVE || env.OneDriveConsumer || env.OneDriveCommercial;
  return oneDrive ? join(oneDrive, 'Bedrock Atlas', 'Sincronización') : null;
}

/** Escribe el texto como UTF-8 en `<archivo>.tmp` y lo renombra: nunca queda un archivo a medias. */
export function writeTextAtomic(target, text) {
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

/**
 * Lee los archivos de los otros dispositivos. Nunca falla por un archivo: el que no se
 * puede usar vuelve con `problem` (en palabras simples) y se vuelve a intentar la próxima vez.
 * Solo falla si no se puede leer la carpeta.
 * @returns {Array<{ deviceId: string, file: import('../../core/sync/format.mjs').SyncFile|null, problem: string|null }>}
 */
export function readOtherDevices(folder, ownDeviceId) {
  let names;
  try {
    names = readdirSync(folder);
  } catch (error) {
    throw new Error(
      error?.code === 'ENOENT'
        ? 'No se encontró la carpeta de sincronización. Revisa que esté conectada o elige otra.'
        : `No se pudo leer la carpeta de sincronización: ${error.message}`,
    );
  }
  const out = [];
  for (const name of names.sort()) {
    const deviceId = deviceIdFromFileName(name);
    if (!deviceId || deviceId === ownDeviceId) continue;
    const path = join(folder, name);
    try {
      const st = statSync(path);
      if (!st.isFile()) continue;
      if (st.size > SYNC_FILE_MAX_BYTES) throw new Error('El archivo es demasiado grande.');
      const bytes = readFileSync(path);
      const file = parseSyncFile(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength), { expectedDeviceId: deviceId });
      out.push({ deviceId, file, problem: null });
    } catch (error) {
      const problem =
        error?.code === 'EBUSY' || error?.code === 'EPERM' || error?.code === 'EACCES'
          ? 'El archivo está ocupado (OneDrive puede estar subiéndolo). Se vuelve a intentar solo.'
          : error?.code === 'ENOENT'
            ? 'El archivo desapareció mientras se leía. Se vuelve a intentar solo.'
            : error.message;
      out.push({ deviceId, file: null, problem });
    }
  }
  return out;
}

/** Lee el archivo propio tal como está en la carpeta (o null si no está o no se puede leer). */
export function readOwnFile(folder, deviceId) {
  const path = join(folder, syncFileName(deviceId));
  if (!existsSync(path)) return null;
  try {
    return parseSyncFile(new Uint8Array(readFileSync(path)), { expectedDeviceId: deviceId });
  } catch {
    return null;
  }
}

/** Escribe el archivo de este dispositivo (y crea la carpeta si hace falta). */
export function writeOwnFile(folder, deviceId, text) {
  mkdirSync(folder, { recursive: true });
  return writeTextAtomic(join(folder, syncFileName(deviceId)), text);
}

/**
 * Avisa cuando cambia el archivo de otro dispositivo. Es solo una pista (en carpetas de red o
 * de OneDrive puede no avisar): la revisión cada pocos minutos sigue igual. Devuelve cómo dejar de mirar.
 */
export function watchOtherDevices(folder, ownDeviceId, onChange) {
  let watcher;
  try {
    watcher = watch(folder, { persistent: false }, (_event, name) => {
      const id = deviceIdFromFileName(name ? String(name) : '');
      if (id && id !== ownDeviceId) onChange();
    });
    watcher.on('error', () => watcher?.close());
  } catch {
    return () => {};
  }
  return () => watcher.close();
}
