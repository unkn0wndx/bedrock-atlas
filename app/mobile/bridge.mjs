// window.atlas del teléfono: cada método viaja por postMessage al Worker de los datos
// (platform/mobile/db-worker.mjs). Es lo mismo que hace el preload de Electron con el IPC:
// la lista de métodos sale del contrato (MOBILE_METHODS, sin los grupos que el teléfono
// todavía no tiene) y los errores llegan como texto.

import { MOBILE_METHODS } from '../../platform/mobile/methods.mjs';

const WORKER_FAILED = 'No se pudo iniciar la parte de la app que guarda tus datos.';

/**
 * Arma un objeto con la forma de window.atlas que habla con `port` (un Worker o algo con
 * `postMessage` y `onmessage`/`onerror`). Sin DOM: se prueba con Node.
 * @param {{ postMessage: (msg: any) => void, onmessage: any, onerror?: any }} port
 */
export function createWorkerAtlas(port) {
  let nextId = 1;
  /** @type {Map<number, { resolve: (v: any) => void, reject: (e: Error) => void }>} */
  const pending = new Map();
  /** @type {Error|null} */
  let failure = null;

  port.onmessage = (event) => {
    const msg = event?.data;
    const call = msg && pending.get(msg.id);
    if (!call) return;
    pending.delete(msg.id);
    if (msg.ok) call.resolve(msg.value);
    else call.reject(new Error(msg.error?.message || 'Algo falló en la app.'));
  };
  port.onerror = (event) => {
    event?.preventDefault?.();
    failure = new Error(event?.message ? `${WORKER_FAILED} ${event.message}` : WORKER_FAILED);
    for (const call of pending.values()) call.reject(failure);
    pending.clear();
  };

  const api = {};
  for (const name of MOBILE_METHODS) {
    const [ns, fn] = name.split('.');
    api[ns] ??= {};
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
          reject(new Error(`No se pudo enviar el pedido (${name}): ${error?.message ?? error}`));
        }
      });
  }
  return api;
}

/** Crea el Worker de los datos y deja window.atlas listo antes de cargar la interfaz. */
export function installMobileAtlas() {
  const worker = new Worker(new URL('../../platform/mobile/db-worker.mjs', import.meta.url), { type: 'module', name: 'atlas-datos' });
  window.atlas = createWorkerAtlas(worker);
  // Pide que el sistema no borre los datos de la app si falta espacio (si lo permite).
  navigator.storage?.persist?.().catch(() => {});
  return window.atlas;
}
