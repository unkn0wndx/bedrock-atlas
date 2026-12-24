// Web Worker de los datos del teléfono: abre atlas.db con sqlite-wasm en OPFS y responde
// cada método del contrato, igual que el proceso principal de Electron con el IPC.
//
// Mensaje de entrada: { id, method: 'worlds.list', args: [...] }.
// Respuesta: { id, ok: true, value } o { id, ok: false, error: { message } }.
// La ventana lo usa con app/mobile/bridge.mjs, que arma window.atlas.
//
// Para sincronizar (ADR 0009), el Worker le pide a la ventana las operaciones del plugin de la
// carpeta y la ventana le avisa cuando la app se va al fondo o vuelve (mensajes en host.mjs).

import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { resolveLanguage, t, useLanguage } from '../../core/i18n/index.mjs';
import { createGoogleDrivePort } from '../../core/sync/google-drive.mjs';
import { HOST_EVENTS, createFolderPort, createGoogleToken, createHostClient } from './host.mjs';
import { openPersistentDatabase } from './sqlite.mjs';
import { createMobileServices, dispatch } from './services.mjs';

/* global __ATLAS_APP_VERSION__ */
const APP_VERSION = typeof __ATLAS_APP_VERSION__ === 'string' ? __ATLAS_APP_VERSION__ : '0.0.0';

// Avisos del módulo que no son errores (por ejemplo, que el VFS "opfs" necesita COOP/COEP;
// aquí se usa "opfs-sahpool", que no lo necesita).
const quiet = (...args) => console.debug('[sqlite]', ...args);

const host = createHostClient((msg) => self.postMessage(msg));

/**
 * Pone aquí el mismo idioma que la ventana: los mensajes de error nacen en el Worker (ADR 0021).
 * Sin ajustes todavía, el del teléfono.
 */
async function followLanguage(settings) {
  try {
    await useLanguage(resolveLanguage((await settings?.get())?.language, self.navigator.languages));
  } catch (error) {
    console.error('[atlas] No se pudo poner el idioma:', error);
  }
}

let sqlitePromise = null;
let servicesPromise = null;

async function open() {
  await followLanguage(null);
  sqlitePromise ??= sqlite3InitModule({ print: quiet, printErr: quiet }).catch((error) => {
    sqlitePromise = null; // se puede reintentar
    throw error;
  });
  const sqlite3 = await sqlitePromise;
  // El id de este dispositivo lo guarda el plugin fuera de la base (y fuera de la copia de
  // seguridad de Android). Sin plugin (en el navegador) no hay sincronización.
  const device = await host.call('device').catch(() => null);
  const google = device !== null && (await host.call('googleAvailable').catch(() => false)) === true;
  const store = await openPersistentDatabase(sqlite3);
  try {
    const services = await createMobileServices({
      db: store.conn,
      appVersion: APP_VERSION,
      dataDir: () => t('Dentro de la app, en este teléfono'),
      safetyCopy: store.safetyCopy,
      folder: device ? createFolderPort(host.call) : null,
      google: google ? createGoogleDrivePort({ getToken: createGoogleToken(host.call) }) : null,
      device,
    });
    await followLanguage(services.settings);
    services.startBackgroundSync();
    return services;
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
  const msg = event.data ?? {};
  if (host.receive(msg)) return;
  if (msg.kind === 'event') {
    if (HOST_EVENTS.includes(msg.name)) {
      getServices()
        .then(async (services) => {
          // El idioma del teléfono pudo cambiar. Al irse al fondo no se espera nada: Android puede
          // detener la app antes de que se escriba el archivo de sincronización.
          if (msg.name === 'foreground') await followLanguage(services.settings);
          return services.lifecycle[msg.name]();
        })
        .catch(() => {});
    }
    return;
  }
  const { id, method, args } = msg;
  try {
    const services = await getServices();
    const value = await dispatch(services, method, args);
    if (method === 'settings.set') await followLanguage(services.settings);
    self.postMessage({ id, ok: true, value });
  } catch (error) {
    self.postMessage({ id, ok: false, error: { message: String(error?.message ?? error) } });
  }
};
