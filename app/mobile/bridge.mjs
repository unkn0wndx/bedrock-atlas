// window.atlas del teléfono: cada método viaja por postMessage al Worker de los datos
// (platform/mobile/db-worker.mjs; en la web, platform/web/db-worker.mjs). Es lo mismo que hace el preload de Electron con el IPC:
// la lista de métodos sale del contrato (MOBILE_METHODS) y los errores llegan como texto.
//
// Además, la ventana hace lo que el Worker no puede: llamar al plugin nativo de la carpeta de
// sincronización (FolderAccess). El Worker le pide cada operación y la ventana responde
// (platform/mobile/host.mjs). `dialog.pickFolder` y `sync.connectGoogle` los atiende la ventana
// directamente: abren el selector de carpetas de Android y la ventana de Google.

import { serveHostRequest } from '../../platform/mobile/host.mjs';
import { MOBILE_METHODS } from '../../platform/mobile/methods.mjs';
import { perLanguage, t } from '../../core/i18n/index.mjs';

const WORKER_FAILED = perLanguage(() => t('No se pudo iniciar la parte de la app que guarda tus datos.'));

/** Después de estos ya hay algo del usuario que cuidar (storage-care.mjs). */
const SAVES = ['worlds.add', 'markers.create', 'markers.createMany', 'marks.set', 'marks.setMany'];

/**
 * Arma un objeto con la forma de window.atlas que habla con `port` (un Worker o algo con
 * `postMessage` y `onmessage`/`onerror`). Sin DOM: se prueba con Node.
 * @param {{ postMessage: (msg: any) => void, onmessage: any, onerror?: any }} port
 * @param {{
 *   host?: Record<string, (...args: any[]) => Promise<any>>|null,
 *   storageCare?: ReturnType<typeof import('./storage-care.mjs').createStorageCare>|null,
 *   methods?: readonly string[],
 *   own?: Record<string, (...args: any[]) => Promise<any>>,
 * }} [options]
 *   host: las operaciones del plugin de la carpeta (app/mobile/folder-access.mjs), o null si no hay.
 *   methods: los del contrato que tiene la plataforma; own: los que atiende la ventana sin pasar por el
 *   Worker (la web: archivos y actualizaciones).
 *   storageCare: si el sistema cuida los datos. Solo la ventana lo puede pedir; se agrega a `app.info()`.
 */
export function createWorkerAtlas(port, { host = null, storageCare = null, methods = MOBILE_METHODS, own = {} } = {}) {
  let nextId = 1;
  /** @type {Map<number, { resolve: (v: any) => void, reject: (e: Error) => void }>} */
  const pending = new Map();
  /** @type {Error|null} */
  let failure = null;

  port.onmessage = (event) => {
    const msg = event?.data;
    if (msg?.kind === 'host') {
      // Un pedido del Worker para el plugin de la carpeta.
      serveHostRequest(host, msg).then((reply) => {
        try {
          port.postMessage(reply);
        } catch {
          // el Worker ya no está
        }
      });
      return;
    }
    const call = msg && pending.get(msg.id);
    if (!call) return;
    pending.delete(msg.id);
    if (msg.ok) call.resolve(msg.value);
    else call.reject(Object.assign(new Error(msg.error?.message || t('Algo falló en la app.')), msg.error?.code && { code: msg.error.code }));
  };
  port.onerror = (event) => {
    event?.preventDefault?.();
    failure = new Error(event?.message ? `${WORKER_FAILED()} ${event.message}` : WORKER_FAILED());
    for (const call of pending.values()) call.reject(failure);
    pending.clear();
  };

  /** Métodos que atiende la ventana en lugar del Worker: usan un plugin nativo o algo del navegador. */
  const local = {
    ...own,
    ...(host?.pickFolder && { 'dialog.pickFolder': () => host.pickFolder() }),
    ...(host?.connectGoogle && { 'sync.connectGoogle': () => host.connectGoogle() }),
  };

  const api = {};
  for (const name of methods) {
    const [ns, fn] = name.split('.');
    api[ns] ??= {};
    const inWindow = local[name];
    if (inWindow) {
      api[ns][fn] = async (...args) => {
        try {
          return await inWindow(...args);
        } catch (error) {
          throw new Error(error?.message || t('Algo falló en el teléfono.'));
        }
      };
      continue;
    }
    api[ns][fn] = (...args) =>
      new Promise((resolve, reject) => {
        if (failure) {
          reject(failure);
          return;
        }
        const id = nextId++;
        pending.set(id, { resolve, reject });
        try {
          port.postMessage({ id, method: name, args });
        } catch (error) {
          // Algo que no se puede clonar (una función, por ejemplo).
          pending.delete(id);
          reject(new Error(t('No se pudo enviar el pedido ({name}): {message}', { name, message: error?.message ?? error })));
        }
      });
  }
  if (storageCare) {
    const info = api.app.info;
    api.app.info = async () => {
      const [value, dataProtected] = await Promise.all([info(), storageCare.status()]);
      return { ...value, dataProtected };
    };
    for (const name of SAVES) {
      const [ns, fn] = name.split('.');
      const save = api[ns][fn];
      api[ns][fn] = async (...args) => {
        const value = await save(...args);
        storageCare.onSaved();
        return value;
      };
    }
  }
  return api;
}

/** Le avisa al Worker que la app volvió al frente ('foreground') o se fue al fondo ('background'). */
export function notifyWorker(port, name) {
  try {
    port.postMessage({ kind: 'event', name });
  } catch {
    // el Worker ya no está
  }
}
