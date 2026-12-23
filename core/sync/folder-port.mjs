// Leer y escribir los archivos de sincronización en un lugar al que se llega con operaciones
// asíncronas: la carpeta que se elige en el teléfono (plugin FolderAccess) o la carpeta oculta de
// Google Drive (google-drive.mjs). El escritorio lee las carpetas del disco directamente
// (platform/desktop/sync-folder.mjs) y usa esto solo con Google.
//
// Qué se hace con lo leído lo decide el resto de core/sync. Sin Node ni DOM.

import { SYNC_FILE_MAX_BYTES, deviceIdFromFileName, parseSyncFile, syncFileName } from './format.mjs';
import { newestPerDevice } from './round.mjs';

/**
 * @typedef {object} FolderPort           Las operaciones de un lugar. `uri` es el valor de `syncFolder`.
 * @property {(uri: string) => Promise<boolean>} access
 * @property {(uri: string) => Promise<{ name?: string|null, documentId?: string|null, authority?: string|null, provider?: string|null }|null>} describe
 * @property {(uri: string) => Promise<FolderFile[]>} list
 * @property {(uri: string, name: string, id?: string|null) => Promise<string>} read
 * @property {(uri: string, name: string, text: string) => Promise<{ size: number, mode: string }>} write
 * @property {(uri: string) => Promise<void>} forget
 *
 * @typedef {{ name: string, size: number, lastModified: number, id?: string|null }} FolderFile
 *   id: el del proveedor. En Google Drive puede haber dos archivos con el mismo nombre.
 */

export const NO_ACCESS_MESSAGE = 'Bedrock Atlas ya no tiene permiso para usar la carpeta de sincronización. Elígela otra vez en Ajustes.';

/** Mensajes para los códigos de la carpeta del teléfono (FolderAccessPlugin.kt) que el usuario puede entender. */
const MESSAGES = Object.freeze({
  NO_ACCESS: NO_ACCESS_MESSAGE,
  NOT_FOUND: 'No se encuentra la carpeta de sincronización. Si la moviste o le cambiaste el nombre, elígela otra vez en Ajustes.',
  LOADING: 'La nube todavía está cargando la carpeta de sincronización. Se vuelve a intentar solo.',
  PROVIDER: 'La nube no pudo mostrar la carpeta de sincronización completa. Revisa tu conexión: se vuelve a intentar solo.',
  TIMEOUT: 'La carpeta de sincronización tardó demasiado en responder. Se vuelve a intentar solo.',
});

/** Mensaje en palabras simples para un error de la carpeta. */
export function folderErrorMessage(error, fallback = 'No se pudo usar la carpeta de sincronización') {
  if (error?.friendly) return error.message; // Google ya trae el suyo (google-drive.mjs)
  const known = MESSAGES[error?.code];
  if (known) return known;
  return error?.message ? `${fallback}: ${lowerFirst(error.message)}` : `${fallback}.`;
}

const lowerFirst = (text) => (text ? text.charAt(0).toLowerCase() + text.slice(1) : text);

/**
 * Lee la carpeta: los archivos de los otros dispositivos, uno por dispositivo, y la lista de los
 * propios (más de uno si la nube hizo copias). Nunca falla por un archivo: el que no se puede usar
 * vuelve con `problem` y se vuelve a intentar la próxima vez. Solo falla si no se puede leer la
 * carpeta completa o se perdió el permiso.
 * @param {FolderPort} folder
 * @returns {Promise<{ entries: import('./round.mjs').FolderEntry[], own: FolderFile[] }>}
 */
export async function readFolder(folder, uri, ownDeviceId) {
  let files;
  try {
    files = await folder.list(uri);
  } catch (error) {
    throw new Error(folderErrorMessage(error, 'No se pudo leer la carpeta de sincronización'));
  }
  const entries = [];
  const own = [];
  for (const f of [...(Array.isArray(files) ? files : [])].sort((a, b) => cmp(a?.name, b?.name))) {
    const deviceId = deviceIdFromFileName(f?.name);
    if (!deviceId) continue; // .tmp, copias de conflicto ("atlas-sync-…-PC.json") y archivos que no son de la app
    if (deviceId === ownDeviceId) {
      own.push(f);
      continue;
    }
    entries.push((await readEntry(folder, uri, f, deviceId)).entry);
  }
  return { entries: newestPerDevice(entries), own };
}

/**
 * Lee un archivo de la lista. `unknown`: no se sabe qué trae (no se pudo leer, o es de una versión
 * más nueva de la app); si solo está dañado es false.
 */
async function readEntry(folder, uri, f, deviceId) {
  const copy = f.name !== syncFileName(deviceId);
  try {
    if (Number(f.size) > SYNC_FILE_MAX_BYTES) throw new Error('El archivo es demasiado grande.');
    const text = await folder.read(uri, f.name, f.id);
    return { entry: { deviceId, copy, file: parseSyncFile(String(text), { expectedDeviceId: deviceId }), problem: null }, unknown: false };
  } catch (error) {
    if (error?.code === 'NO_ACCESS') throw new Error(folderErrorMessage(error));
    const problem =
      error?.code === 'NOT_FOUND'
        ? 'El archivo desapareció mientras se leía. Se vuelve a intentar solo.'
        : error?.code === 'TIMEOUT'
          ? 'El archivo tardó demasiado en abrirse (puede que la nube lo esté bajando). Se vuelve a intentar solo.'
          : error?.message || 'No se pudo leer el archivo.';
    return { entry: { deviceId, copy, file: null, problem }, unknown: error?.code != null };
  }
}

/**
 * Lo que este dispositivo había dejado (contando las copias), para unirlo después de recuperar una
 * base dañada. Null si no hay nada que sirva; falla si no se sabe qué trae: antes de reescribirlo
 * hay que poder leerlo.
 * @param {FolderFile[]} own los archivos propios que dio readFolder
 * @returns {Promise<import('./round.mjs').FolderEntry|null>}
 */
export async function readOwnDevice(folder, uri, deviceId, own) {
  const entries = [];
  for (const f of own) {
    const { entry, unknown } = await readEntry(folder, uri, f, deviceId);
    if (unknown) throw new Error(`Todavía no se pudo leer lo que este dispositivo había guardado. ${entry.problem}`);
    entries.push(entry);
  }
  const [newest] = newestPerDevice(entries);
  return newest?.file ? newest : null;
}

/** El archivo propio tal como está en la carpeta (o null si no está o no se puede leer). */
export async function readOwnFile(folder, uri, deviceId) {
  try {
    return parseSyncFile(String(await folder.read(uri, syncFileName(deviceId))), { expectedDeviceId: deviceId });
  } catch (error) {
    if (error?.code === 'NO_ACCESS') throw new Error(folderErrorMessage(error));
    return null;
  }
}

/**
 * Escribe el archivo de este dispositivo y borra las copias del propio que haya hecho la nube. En el
 * teléfono, el plugin escribe un .tmp y lo renombra si la carpeta lo permite.
 */
export async function writeOwnFile(folder, uri, deviceId, text) {
  try {
    return await folder.write(uri, syncFileName(deviceId), text);
  } catch (error) {
    throw new Error(folderErrorMessage(error, 'No se pudo guardar en la carpeta de sincronización'));
  }
}

const cmp = (a, b) => (String(a ?? '') < String(b ?? '') ? -1 : String(a ?? '') > String(b ?? '') ? 1 : 0);
