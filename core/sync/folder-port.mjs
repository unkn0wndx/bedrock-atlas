// Leer y escribir los archivos de sincronización en un lugar al que se llega con operaciones
// asíncronas: la carpeta que se elige en el teléfono (plugin FolderAccess) o la carpeta oculta de
// Google Drive (google-drive.mjs). El escritorio lee las carpetas del disco directamente
// (platform/desktop/sync-folder.mjs) y usa esto solo con Google.
//
// Qué se hace con lo leído lo decide el resto de core/sync. Sin Node ni DOM.

import { SYNC_FILE_MAX_BYTES, deviceIdFromFileName, parseSyncFile, syncFileName } from './format.mjs';
import { onePerDevice } from './round.mjs';
import { perLanguage, t } from '../i18n/index.mjs';

/**
 * @typedef {object} FolderPort           Las operaciones de un lugar. `uri` es el valor de `syncFolder`.
 * @property {(uri: string) => Promise<boolean>} access
 * @property {(uri: string) => Promise<{ name?: string|null, documentId?: string|null, authority?: string|null, provider?: string|null }|null>} describe
 * @property {(uri: string) => Promise<FolderFile[]>} list
 * @property {(uri: string, name: string, id?: string|null, options?: { timeoutMs?: number }) => Promise<string>} read
 * @property {(uri: string, name: string, text: string, options?: { timeoutMs?: number, isNew?: boolean }) => Promise<{ size: number, mode: string }>} write
 *   timeoutMs: cuánto esperar ese archivo, si es más de lo normal (los de los mapas reales y las fotos).
 *   isNew: ya se sabe que no hay otro con ese nombre.
 * @property {(uri: string, file: FolderFile) => Promise<void>} [remove]   No está donde no se puede borrar (la carpeta del teléfono).
 * @property {(uri: string) => Promise<void>} forget
 *
 * @typedef {{ name: string, size: number, lastModified: number, id?: string|null }} FolderFile
 *   id: el del proveedor. En Google Drive puede haber dos archivos con el mismo nombre.
 */

export const NO_ACCESS_MESSAGE = perLanguage(() => t('Bedrock Atlas ya no tiene permiso para usar la carpeta de sincronización. Elígela otra vez en Ajustes.'));

/** Mensajes para los códigos de la carpeta del teléfono (FolderAccessPlugin.kt): su texto no se traduce, este sí. */
const MESSAGES = perLanguage(() => Object.freeze({
  NO_ACCESS: NO_ACCESS_MESSAGE(),
  NOT_FOUND: t('No se encuentra la carpeta de sincronización. Si la moviste o le cambiaste el nombre, elígela otra vez en Ajustes.'),
  LOADING: t('La nube todavía está cargando la carpeta de sincronización. Se vuelve a intentar solo.'),
  PROVIDER: t('La nube no pudo mostrar la carpeta de sincronización completa. Revisa tu conexión: se vuelve a intentar solo.'),
  TIMEOUT: t('La carpeta de sincronización tardó demasiado en responder. Se vuelve a intentar solo.'),
}));

/** Los que dicen por qué falló algo, y van después de qué se estaba haciendo. */
const REASONS = perLanguage(() => Object.freeze({
  WRITE: t('La carpeta no dejó guardar el archivo. Elige otra.'),
  IO: t('La app donde está la carpeta no respondió bien. Se vuelve a intentar solo.'),
}));

/**
 * Mensaje en palabras simples para un error de la carpeta.
 * @param {any} error
 * @param {string} [failed]  qué no se pudo hacer, como frase completa
 */
export function folderErrorMessage(error, failed = t('No se pudo usar la carpeta de sincronización.')) {
  if (error?.friendly) return error.message; // Google ya trae el suyo (google-drive.mjs)
  const known = MESSAGES()[error?.code];
  if (known) return known;
  const reason = REASONS()[error?.code] ?? error?.message;
  return reason ? `${failed} ${reason}` : failed;
}

/** Por qué no se pudo leer el archivo de otro dispositivo, según el código. */
const FILE_MESSAGES = perLanguage(() => Object.freeze({
  NOT_FOUND: t('El archivo desapareció mientras se leía. Se vuelve a intentar solo.'),
  TIMEOUT: t('El archivo tardó demasiado en abrirse (puede que la nube lo esté bajando). Se vuelve a intentar solo.'),
  TOO_LARGE: t('El archivo es demasiado grande.'),
  NOT_TEXT: t('El archivo está dañado (no es texto).'),
  IO: REASONS().IO,
}));

/** Mensaje en palabras simples para un error al leer un archivo. */
export const fileErrorMessage = (error) => FILE_MESSAGES()[error?.code] || error?.message || t('No se pudo leer el archivo.');

/**
 * Lee la carpeta: los archivos de los otros dispositivos, juntos los de cada uno, la lista de los
 * propios (más de uno si la nube hizo copias) y la de todo lo que hay (`files`). Nunca falla por un
 * archivo: el que no se puede usar vuelve con `problem` y se vuelve a intentar la próxima vez. Solo
 * falla si no se puede leer la carpeta completa o se perdió el permiso.
 * @param {FolderPort} folder
 * @returns {Promise<{ entries: import('./round.mjs').FolderEntry[], own: FolderFile[], files: FolderFile[] }>}
 */
export async function readFolder(folder, uri, ownDeviceId) {
  let files;
  try {
    files = await folder.list(uri);
  } catch (error) {
    throw new Error(folderErrorMessage(error, t('No se pudo leer la carpeta de sincronización.')));
  }
  const entries = [];
  const own = [];
  files = [...(Array.isArray(files) ? files : [])].sort((a, b) => cmp(a?.name, b?.name));
  for (const f of files) {
    const deviceId = deviceIdFromFileName(f?.name);
    // .tmp, copias de conflicto ("atlas-sync-…-PC.json"), los de los mapas reales, los de las fotos y los que no son de la app
    if (!deviceId) continue;
    if (deviceId === ownDeviceId) {
      own.push(f);
      continue;
    }
    entries.push((await readEntry(folder, uri, f, deviceId)).entry);
  }
  return { entries: onePerDevice(entries), own, files };
}

/**
 * Lee un archivo de la lista. `unknown`: no se sabe qué trae (no se pudo leer, o es de una versión
 * más nueva de la app); si solo está dañado es false.
 */
async function readEntry(folder, uri, f, deviceId) {
  const copy = f.name !== syncFileName(deviceId);
  try {
    if (Number(f.size) > SYNC_FILE_MAX_BYTES) throw new Error(FILE_MESSAGES().TOO_LARGE);
    const text = await folder.read(uri, f.name, f.id);
    return { entry: { deviceId, copy, file: parseSyncFile(String(text), { expectedDeviceId: deviceId }), problem: null }, unknown: false };
  } catch (error) {
    if (error?.code === 'NO_ACCESS') throw new Error(folderErrorMessage(error));
    return { entry: { deviceId, copy, file: null, problem: fileErrorMessage(error) }, unknown: error?.code != null };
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
    if (unknown) throw new Error(t('Todavía no se pudo leer lo que este dispositivo había guardado. {problem}', { problem: entry.problem }));
    entries.push(entry);
  }
  const [all] = onePerDevice(entries);
  return all?.file ? all : null;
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
    throw new Error(folderErrorMessage(error, t('No se pudo guardar en la carpeta de sincronización.')));
  }
}

const cmp = (a, b) => (String(a ?? '') < String(b ?? '') ? -1 : String(a ?? '') > String(b ?? '') ? 1 : 0);
