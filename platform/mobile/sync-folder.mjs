// La carpeta de sincronización en el teléfono (ADR 0009, docs/android.md). Es la misma idea que
// platform/desktop/sync-folder.mjs, con dos diferencias:
//
// - La carpeta no es una ruta: es el permiso que da el selector de carpetas de Android
//   (Storage Access Framework), un URI `content://…/tree/…` que se guarda en `syncFolder`.
// - Cada operación pasa por el plugin FolderAccess, que solo se puede llamar desde la ventana
//   (host.mjs): todo es asíncrono. Aquí se recibe un `folder` con las operaciones de HOST_OPS.
//
// Qué se hace con lo leído lo decide core/sync. Sin Node ni DOM: se prueba con Node.

import { SYNC_FILE_MAX_BYTES, deviceIdFromFileName, newestPerDevice, parseSyncFile, syncFileName } from '../../core/sync/index.mjs';

/**
 * @typedef {object} FolderPort           Lo que hace el plugin FolderAccess (ver host.mjs).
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

/** Mensajes para los códigos del plugin (FolderAccessPlugin.kt) que el usuario puede entender. */
const MESSAGES = Object.freeze({
  NO_ACCESS: NO_ACCESS_MESSAGE,
  NOT_FOUND: 'No se encuentra la carpeta de sincronización. Si la moviste o le cambiaste el nombre, elígela otra vez en Ajustes.',
  LOADING: 'La nube todavía está cargando la carpeta de sincronización. Se vuelve a intentar solo.',
  PROVIDER: 'La nube no pudo mostrar la carpeta de sincronización completa. Revisa tu conexión: se vuelve a intentar solo.',
  TIMEOUT: 'La carpeta de sincronización tardó demasiado en responder. Se vuelve a intentar solo.',
});

const TREE_RE = /^content:\/\/([^/\s]+)\/tree\/([^/\s]+)/;
const EXTERNAL_STORAGE = 'com.android.externalstorage.documents';

/** ¿Es el permiso de una carpeta que dio el selector de Android? */
export function isTreeUri(value) {
  return typeof value === 'string' && value.length <= 2048 && TREE_RE.test(value);
}

/**
 * Cómo se muestra la carpeta: "Teléfono › Documents › Bedrock Atlas › Sincronización" para las
 * del almacenamiento del teléfono, "OneDrive › Sincronización" para las de otra app.
 * @param {string} uri
 * @param {{ name?: string|null, documentId?: string|null, authority?: string|null, provider?: string|null }|null} [info]
 */
export function folderLabel(uri, info = null) {
  const m = TREE_RE.exec(String(uri ?? ''));
  const authority = info?.authority ?? m?.[1] ?? null;
  let documentId = info?.documentId ?? null;
  if (!documentId && m) {
    try {
      documentId = decodeURIComponent(m[2]);
    } catch {
      documentId = null;
    }
  }
  if (authority === EXTERNAL_STORAGE && documentId?.includes(':')) {
    const volume = documentId.slice(0, documentId.indexOf(':'));
    const parts = documentId.slice(documentId.indexOf(':') + 1).split('/').filter(Boolean);
    return [volume === 'primary' ? 'Teléfono' : 'Tarjeta SD', ...parts].join(' › ');
  }
  const name = clean(info?.name);
  const provider = clean(info?.provider);
  if (provider && name && provider !== name) return `${provider} › ${name}`;
  return name || provider || 'Carpeta elegida';
}

const clean = (text) => (typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, 80) : '');

/** Mensaje en palabras simples para un error del plugin. */
export function folderErrorMessage(error, fallback = 'No se pudo usar la carpeta de sincronización') {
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
 * @returns {Promise<{ entries: import('../../core/sync/round.mjs').FolderEntry[], own: FolderFile[] }>}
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
    const copy = f.name !== syncFileName(deviceId);
    try {
      if (Number(f.size) > SYNC_FILE_MAX_BYTES) throw new Error('El archivo es demasiado grande.');
      const text = await folder.read(uri, f.name, f.id);
      entries.push({ deviceId, copy, file: parseSyncFile(String(text), { expectedDeviceId: deviceId }), problem: null });
    } catch (error) {
      if (error?.code === 'NO_ACCESS') throw new Error(NO_ACCESS_MESSAGE);
      const problem =
        error?.code === 'NOT_FOUND'
          ? 'El archivo desapareció mientras se leía. Se vuelve a intentar solo.'
          : error?.code === 'TIMEOUT'
            ? 'El archivo tardó demasiado en abrirse (puede que la nube lo esté bajando). Se vuelve a intentar solo.'
            : error?.message || 'No se pudo leer el archivo.';
      entries.push({ deviceId, copy, file: null, problem });
    }
  }
  return { entries: newestPerDevice(entries), own };
}

/** El archivo propio tal como está en la carpeta (o null si no está o no se puede leer). */
export async function readOwnFile(folder, uri, deviceId) {
  try {
    return parseSyncFile(String(await folder.read(uri, syncFileName(deviceId))), { expectedDeviceId: deviceId });
  } catch (error) {
    if (error?.code === 'NO_ACCESS') throw new Error(NO_ACCESS_MESSAGE);
    return null;
  }
}

/**
 * Escribe el archivo de este dispositivo. El plugin escribe un .tmp y lo renombra si la carpeta lo
 * permite, y borra las copias del propio que haya hecho la nube.
 */
export async function writeOwnFile(folder, uri, deviceId, text) {
  try {
    return await folder.write(uri, syncFileName(deviceId), text);
  } catch (error) {
    throw new Error(folderErrorMessage(error, 'No se pudo guardar en la carpeta de sincronización'));
  }
}

const cmp = (a, b) => (String(a ?? '') < String(b ?? '') ? -1 : String(a ?? '') > String(b ?? '') ? 1 : 0);
