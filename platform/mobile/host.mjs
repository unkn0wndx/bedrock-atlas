// Lo que el Worker de los datos le pide a la ventana. Los plugins nativos de Capacitor solo
// se pueden llamar desde la ventana; la base vive en el Worker. Para sincronizar, el Worker
// decide todo (qué leer, cómo unir, qué escribir) y la ventana solo hace las operaciones del
// plugin FolderAccess (app/mobile/folder-access.mjs) y le devuelve el resultado.
//
// Mensajes, además de las llamadas de window.atlas (app/mobile/bridge.mjs):
//   Worker → ventana: { kind: 'host', id, op, args }
//   ventana → Worker: { kind: 'host-reply', id, ok: true, value } | { kind: 'host-reply', id, ok: false, error: { message, code } }
//   ventana → Worker: { kind: 'event', name: 'foreground' | 'background' }
//
// Sin DOM: se prueba con Node.

import { googleError } from '../../core/sync/google-drive.mjs';
import { t } from '../../core/i18n/index.mjs';

/**
 * Operaciones que la ventana sabe hacer. Cada una devuelve una promesa.
 * - device()                      → { id, name }: id de este dispositivo (fuera de la base) y su nombre.
 * - access(uri)                   → boolean: ¿sigue el permiso para la carpeta?
 * - describe(uri)                 → { name, documentId, authority, provider }: para mostrar la carpeta.
 * - list(uri)                     → [{ id, name, size, lastModified }]: los archivos de la carpeta. Falla si la nube
 *                                   todavía no la termina de cargar: nunca da una lista a medias.
 * - read(uri, name, id)           → texto UTF-8 del archivo. Con id lee justo ese (puede haber dos con el mismo nombre).
 * - write(uri, name, text)        → { size, mode }: escribe (o reemplaza) el archivo y borra sus copias.
 * - forget(uri)                   → suelta el permiso de una carpeta que ya no se usa.
 * - googleAvailable()             → boolean: ¿el teléfono tiene los servicios de Google?
 * - readFile(file)                → en la web: los bytes del archivo que se eligió con dialog.openFile (Uint8Array).
 * - saveFile(file, text)          → en la web: guarda el archivo en la ventana, listo para dialog.deliverFile.
 * - googleToken(rejected)         → el acceso a la carpeta oculta de Google Drive, sin mostrar nada.
 */
export const HOST_OPS = Object.freeze(['device', 'access', 'describe', 'list', 'read', 'write', 'forget', 'googleAvailable', 'googleToken', 'readFile', 'saveFile']);

/** Eventos de la ventana: la app volvió al frente o se fue al fondo. */
export const HOST_EVENTS = Object.freeze(['foreground', 'background']);

/**
 * Cuánto se espera una respuesta de la ventana (la nube puede tardar en bajar un archivo). Más que lo que
 * el plugin espera a que cargue la carpeta (LOADING_LIMIT_MS), para que llegue su mensaje y no este.
 */
export const HOST_TIMEOUT_MS = 90_000;

/**
 * Del lado del Worker: `call(op, ...args)` manda el pedido y espera la respuesta;
 * `call.within(ms)` es lo mismo con otro tiempo límite, para los archivos grandes;
 * `receive(msg)` entrega las respuestas (devuelve true si el mensaje era una).
 * @param {(msg: any) => void} post   self.postMessage
 */
export function createHostClient(post, { timeoutMs = HOST_TIMEOUT_MS, setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  let nextId = 1;
  /** @type {Map<number, { resolve: (v: any) => void, reject: (e: Error) => void, timer: any }>} */
  const pending = new Map();

  function send(limitMs, op, args) {
    if (!HOST_OPS.includes(op)) return Promise.reject(new Error(t('Operación desconocida: {op}', { op })));
    return new Promise((resolve, reject) => {
      const id = nextId++;
      const timer = setTimer(() => {
        pending.delete(id);
        reject(hostError({ message: t('El teléfono tardó demasiado en responder. Se vuelve a intentar solo.'), code: 'TIMEOUT' }));
      }, limitMs);
      pending.set(id, { resolve, reject, timer });
      try {
        post({ kind: 'host', id, op, args });
      } catch (error) {
        clearTimer(timer);
        pending.delete(id);
        reject(new Error(t('No se pudo enviar el pedido ({op}): {message}', { op, message: error?.message ?? error })));
      }
    });
  }

  const call = Object.assign((/** @type {string} */ op, /** @type {any[]} */ ...args) => send(timeoutMs, op, args), {
    within: (/** @type {number} */ ms) => (/** @type {string} */ op, /** @type {any[]} */ ...args) => send(ms, op, args),
  });

  function receive(msg) {
    if (msg?.kind !== 'host-reply') return false;
    const call = pending.get(msg.id);
    if (!call) return true;
    pending.delete(msg.id);
    clearTimer(call.timer);
    if (msg.ok) call.resolve(msg.value);
    else call.reject(hostError(msg.error));
    return true;
  }

  return { call, receive };
}

/**
 * La carpeta de sincronización (FolderPort de core/sync/folder-port.mjs) sobre `call` de createHostClient.
 * No tiene `remove`: el plugin no borra archivos sueltos.
 * @param {((op: string, ...args: any[]) => Promise<any>) & { within?: (ms: number) => (op: string, ...args: any[]) => Promise<any> }} call
 * @returns {import('../../core/sync/folder-port.mjs').FolderPort}
 */
export function createFolderPort(call) {
  let last = Promise.resolve();
  /**
   * El plugin hace una operación a la vez. El turno se espera aquí para que el tiempo límite no empiece a
   * contar mientras pasa el archivo de un mapa real, que puede tardar.
   */
  function inTurn(fn) {
    const run = last.then(fn);
    last = run.catch(() => {});
    return run;
  }
  const allowing = ({ timeoutMs } = /** @type {{ timeoutMs?: number }} */ ({})) => (timeoutMs && call.within ? call.within(timeoutMs) : call);

  return {
    access: async (uri) => (await call('access', uri)) === true,
    describe: (uri) => inTurn(() => call('describe', uri)),
    list: async (uri) => {
      const files = await inTurn(() => call('list', uri));
      return Array.isArray(files) ? files : [];
    },
    read: async (uri, name, id = null, options = undefined) => String(await inTurn(() => allowing(options)('read', uri, name, id))),
    write: (uri, name, text, options = undefined) => inTurn(() => allowing(options)('write', uri, name, text)),
    forget: async (uri) => {
      await call('forget', uri);
    },
  };
}

/**
 * Los archivos .atlas.json en la web: el Worker no puede abrir ni guardar archivos de la persona, así que
 * se los pide a la ventana por su nombre (app/web/files.mjs).
 * @param {(op: string, ...args: any[]) => Promise<any>} call
 */
export function createFilePort(call) {
  return {
    read: (file) => call('readFile', file),
    save: async (file, text) => Number(await call('saveFile', file, text)),
  };
}

/**
 * De dónde saca el Worker el acceso a Google Drive (`getToken` de core/sync/google-drive.mjs).
 * @param {(op: string, ...args: any[]) => Promise<any>} call
 */
export function createGoogleToken(call) {
  return async ({ rejected = null } = {}) => {
    try {
      return String(await call('googleToken', rejected));
    } catch (error) {
      if (error?.code === 'OFFLINE' || error?.code === 'TIMEOUT') throw googleError('OFFLINE', error);
      if (['NEEDS_CONSENT', 'CANCELLED', 'UNAVAILABLE'].includes(error?.code)) throw googleError('NO_ACCESS', error);
      throw googleError('BUSY', error);
    }
  };
}

/**
 * Del lado de la ventana: atiende un pedido del Worker con `host` (un objeto con las
 * operaciones de HOST_OPS) y devuelve la respuesta a mandar. Nunca lanza.
 * @param {Record<string, (...args: any[]) => Promise<any>>|null} host
 * @param {{ id: number, op: string, args?: any[] }} msg
 */
export async function serveHostRequest(host, msg) {
  const { id, op, args } = msg;
  if (!HOST_OPS.includes(op) || typeof host?.[op] !== 'function') {
    return { kind: 'host-reply', id, ok: false, error: { message: t('La carpeta de sincronización solo se puede usar en la app del teléfono.'), code: 'UNAVAILABLE' } };
  }
  try {
    const value = await host[op](...(Array.isArray(args) ? args : []));
    return { kind: 'host-reply', id, ok: true, value: value ?? null };
  } catch (error) {
    return {
      kind: 'host-reply',
      id,
      ok: false,
      error: { message: String(error?.message || error || t('Algo falló en el teléfono.')), code: typeof error?.code === 'string' ? error.code : null },
    };
  }
}

function hostError(error) {
  const out = new Error(error?.message || t('Algo falló en el teléfono.'));
  if (error?.code) /** @type {any} */ (out).code = error.code;
  return out;
}
