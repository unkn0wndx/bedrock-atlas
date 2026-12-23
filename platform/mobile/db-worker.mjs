// Web Worker de los datos del teléfono: abre atlas.db con sqlite-wasm en OPFS y responde
// cada método del contrato, igual que el proceso principal de Electron con el IPC.
//
// Mensaje de entrada: { id, method: 'worlds.list', args: [...] }.
// Respuesta: { id, ok: true, value } o { id, ok: false, error: { message } }.
// La ventana lo usa con app/mobile/bridge.mjs, que arma window.atlas.

import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { openPersistentDatabase } from './sqlite.mjs';
import { createMobileServices, dispatch } from './services.mjs';

/* global __ATLAS_APP_VERSION__ */
const APP_VERSION = typeof __ATLAS_APP_VERSION__ === 'string' ? __ATLAS_APP_VERSION__ : '0.0.0';

// Avisos del módulo que no son errores (por ejemplo, que el VFS "opfs" necesita COOP/COEP;
// aquí se usa "opfs-sahpool", que no lo necesita).
const quiet = (...args) => console.debug('[sqlite]', ...args);

let sqlitePromise = null;
let servicesPromise = null;

async function open() {
  sqlitePromise ??= sqlite3InitModule({ print: quiet, printErr: quiet });
  const sqlite3 = await sqlitePromise;
  const store = await openPersistentDatabase(sqlite3);
  try {
    return await createMobileServices({
      db: store.conn,
      appVersion: APP_VERSION,
      dataDir: 'Dentro de la app, en este teléfono',
      safetyCopy: store.safetyCopy,
    });
  } catch (error) {
    store.conn.close();
    throw error;
  }
}

/** Abre los datos la primera vez. Si falla, la llamada siguiente vuelve a intentar ("Reintentar"). */
function getServices() {
  servicesPromise ??= open().catch((error) => {
    console.error('[atlas] No se pudieron abrir los datos:', error);
    servicesPromise = null;
    throw error;
  });
  return servicesPromise;
}
getServices().catch(() => {});

self.onmessage = async (event) => {
  const { id, method, args } = event.data ?? {};
  try {
    const services = await getServices();
    const value = await dispatch(services, method, args);
    self.postMessage({ id, ok: true, value });
  } catch (error) {
    self.postMessage({ id, ok: false, error: { message: String(error?.message ?? error) } });
  }
};
