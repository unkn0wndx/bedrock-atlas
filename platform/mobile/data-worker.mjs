// El Worker de los datos en el teléfono y en la web: abre atlas.db con sqlite-wasm en OPFS y responde
// cada método del contrato, igual que el proceso principal de Electron con el IPC. Cada plataforma tiene
// su entrada, que llama a serveData() con lo suyo: platform/mobile/db-worker.mjs y platform/web/db-worker.mjs.
//
// Mensaje de entrada: { id, method: 'worlds.list', args: [...] }.
// Respuesta: { id, ok: true, value } o { id, ok: false, error: { message, code } }.
// La ventana lo usa con app/mobile/bridge.mjs, que arma window.atlas.
//
// Lo que solo puede hacer la ventana (los plugins de Android, los archivos en la web) se lo pide el
// Worker, y la ventana le avisa cuando la app se va al fondo o vuelve (mensajes en host.mjs).

import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { resolveLanguage, useLanguage } from '../../core/i18n/index.mjs';
import { HOST_EVENTS, createHostClient } from './host.mjs';
import { createOpfsPhotoStore } from './photo-store.mjs';
import { createOpfsStore } from './real-map-store.mjs';
import { openPersistentDatabase } from './sqlite.mjs';
import { createMobileServices, dispatch } from './services.mjs';

/* global __ATLAS_APP_VERSION__ */
const APP_VERSION = typeof __ATLAS_APP_VERSION__ === 'string' ? __ATLAS_APP_VERSION__ : '0.0.0';

// Avisos del módulo que no son errores (por ejemplo, que el VFS "opfs" necesita COOP/COEP;
// aquí se usa "opfs-sahpool", que no lo necesita).
const quiet = (...args) => console.debug('[sqlite]', ...args);

/**
 * Pone aquí el mismo idioma que la ventana: los mensajes de error nacen en el Worker (ADR 0021).
 * Sin ajustes todavía, el del dispositivo.
 */
async function followLanguage(settings) {
  try {
    await useLanguage(resolveLanguage((await settings?.get())?.language, self.navigator.languages));
  } catch (error) {
    console.error('[atlas] No se pudo poner el idioma:', error);
  }
}

/**
 * Abre los datos y atiende a la ventana. Se llama una vez, al cargar el Worker.
 * @param {{
 *   beforeOpen?: () => Promise<void>,
 *   options: (call: ReturnType<typeof createHostClient>['call']) => Promise<Partial<Parameters<typeof createMobileServices>[0]>>,
 *   onError?: (error: any, call: { method: string, reopen: () => Promise<any>, retry: () => Promise<any> }) => Promise<any>,
 * }} platform
 *   - beforeOpen: lo que se revisa antes de tocar los datos; si lanza, no se abren.
 *   - options: lo propio de la plataforma para createMobileServices.
 *   - onError: qué hacer si una llamada falla: devuelve lo que se responde, o lanza el error para el usuario.
 *     `reopen()` vuelve a tomar los archivos del almacenamiento y a abrir la base, si el sistema los cerró;
 *     `retry()` repite la llamada.
 */
export function serveData({ beforeOpen, options, onError }) {
  const host = createHostClient((msg) => self.postMessage(msg));

  let sqlitePromise = null;
  let servicesPromise = null;
  /** @type {Awaited<ReturnType<typeof openPersistentDatabase>>|null} */
  let store = null;
  let reopening = null;

  async function open() {
    await followLanguage(null);
    sqlitePromise ??= sqlite3InitModule({ print: quiet, printErr: quiet }).catch((error) => {
      sqlitePromise = null; // se puede reintentar
      throw error;
    });
    const sqlite3 = await sqlitePromise;
    await beforeOpen?.();
    const own = await options(host.call);
    await store?.pool.unpauseVfs(); // solo si quedó en pausa: reopen() no pudo volver a tomar los archivos
    store = await openPersistentDatabase(sqlite3);
    try {
      const services = await createMobileServices({
        db: store.conn,
        appVersion: APP_VERSION,
        safetyCopy: store.safetyCopy,
        mapStore: createOpfsStore(() => self.navigator.storage.getDirectory()),
        photoStore: createOpfsPhotoStore(() => self.navigator.storage.getDirectory()),
        ...own,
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
      console.error('[atlas] No se pudieron abrir los datos:', error, ...(error?.cause ? [error.cause] : []));
      servicesPromise = null;
      throw error;
    });
    return servicesPromise;
  }
  getServices().catch(() => {});

  /**
   * Cierra la base, suelta los archivos y los vuelve a tomar. No borra nada: si no se puede, la llamada
   * siguiente vuelve a intentar. Las que lleguen mientras tanto esperan, y varias que fallen juntas
   * comparten el intento.
   */
  function reopen() {
    reopening ??= (async () => {
      const old = servicesPromise;
      servicesPromise = (async () => {
        await (await old?.catch(() => null))?.close().catch(() => {});
        store?.pool.pauseVfs();
        return open();
      })().catch((error) => {
        servicesPromise = null;
        throw error;
      });
      await servicesPromise;
    })().finally(() => {
      reopening = null;
    });
    return reopening;
  }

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
    const run = async () => {
      const services = await getServices();
      const value = await dispatch(services, method, args);
      if (method === 'settings.set') await followLanguage(services.settings);
      return value;
    };
    try {
      const value = await (onError ? run().catch((error) => onError(error, { method, reopen, retry: run })) : run());
      self.postMessage({ id, ok: true, value });
    } catch (error) {
      self.postMessage({ id, ok: false, error: { message: String(error?.message ?? error), code: typeof error?.code === 'string' ? error.code : null } });
    }
  };
}
