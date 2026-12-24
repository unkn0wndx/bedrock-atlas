// Lo que corre solo mientras la app está abierta y al cerrarla: respaldos, sincronización y
// actualizaciones. Si algo de esto dejara de arrancar, el usuario no vería ningún error: por eso está
// aquí, con pruebas, y no en main.mjs.
//
// Este archivo no importa Electron: recibe lo que necesita, así se prueba con Node.

import { createQuitFlow } from './quit.mjs';
import { createUpdater } from './updater.mjs';

/** Lo más que se espera el respaldo al cerrar. */
const QUIT_TIMEOUT_MS = 10_000;

/**
 * @param {{
 *   app: { on: (event: string, fn: (...args: any[]) => void) => unknown, quit: () => void, getVersion: () => string, isPackaged: boolean },
 *   smoke: boolean,                  la prueba de humo no respalda, no sincroniza ni busca versiones
 *   getServices: () => any,          los servicios (platform/desktop/services.mjs), o null si todavía no abren
 *   timeoutMs?: number,
 *   loadAutoUpdater?: () => Promise<any>,   para las pruebas
 *   log?: Pick<Console, 'log'|'warn'|'error'>,
 * }} options
 */
export function createLifecycle({ app, smoke, getServices, timeoutMs = QUIT_TIMEOUT_MS, loadAutoUpdater, log = console }) {
  const quitFlow = createQuitFlow({ onQuit: () => getServices()?.onQuit?.(), quit: () => app.quit(), timeoutMs, log });

  const updater = createUpdater({
    currentVersion: app.getVersion(),
    // Solo la app instalada se actualiza.
    supported: app.isPackaged && !smoke,
    autoCheckEnabled: async () => (await getServices()?.settings?.get?.())?.checkUpdates !== false,
    prepareQuit: quitFlow.prepare,
    cancelQuit: quitFlow.cancel,
    loadAutoUpdater,
    log,
  });

  return {
    quitFlow,
    updater,

    /** Antes de abrir la ventana: al cerrar la app se espera el respaldo. */
    wireQuit() {
      if (smoke) {
        // La prueba de humo sale con app.exit() y nunca corre onQuit: no debe escribir respaldos.
        app.on('window-all-closed', () => {});
        return;
      }
      app.on('before-quit', quitFlow.beforeQuit);
      app.on('window-all-closed', () => app.quit());
    },

    /** Con la ventana creada y los servicios abiertos. */
    startBackground(window) {
      if (smoke) return;
      // La búsqueda de versiones nuevas espera a que la ventana se vea y no la bloquea.
      window.once('ready-to-show', () => updater.scheduleStartupCheck());
      const services = getServices();
      // Sincronización por carpeta: no hace nada mientras no se elija una carpeta en Ajustes.
      services?.startBackgroundSync?.();
      // Respaldos: por si la vez pasada Windows se apagó con la app abierta (ahí no corre onQuit).
      services?.startBackgroundBackups?.();
    },
  };
}
