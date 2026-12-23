// Cierre de la app: espera el respaldo (con un tiempo máximo) antes de salir y, si el usuario
// vuelve a abrir la app mientras tanto, la deja abierta en vez de cerrarla.
//
// Este archivo no importa Electron: recibe lo que necesita, así se prueba con Node.

/**
 * @param {{
 *   onQuit: () => Promise<unknown>|unknown,   lo que hay que terminar antes de salir (archivo de sincronización y respaldo)
 *   quit: () => void,                         app.quit
 *   timeoutMs: number,
 *   log?: Pick<Console, 'warn'|'error'>,
 * }} options
 */
export function createQuitFlow({ onQuit, quit, timeoutMs, log = console }) {
  /** El cierre en curso, o null si la app no se está cerrando. */
  let closing = /** @type {{ done: boolean, promise: Promise<void> }|null} */ (null);
  let quitting = false; // before-quit espera a que termine para salir

  async function run() {
    let timer;
    const timeout = new Promise((resolve) => {
      timer = setTimeout(() => {
        log.warn(`[atlas] El respaldo al cerrar tardó más de ${timeoutMs / 1000} s; la app se cierra sin esperarlo.`);
        resolve();
      }, timeoutMs);
    });
    try {
      await Promise.race([Promise.resolve().then(onQuit), timeout]);
    } catch (err) {
      log.error('[atlas] Falló el respaldo al cerrar:', err);
    } finally {
      clearTimeout(timer);
    }
  }

  function start() {
    if (!closing) {
      const current = { done: false, promise: run().then(() => { current.done = true; }) };
      closing = current;
    }
    return closing;
  }

  /** La app sigue abierta; al cerrarla se vuelve a hacer todo. */
  function cancel() {
    closing = null;
    quitting = false;
  }

  return {
    /** Corre el cierre normal una sola vez. Lo usan cerrar la app y "Reiniciar e instalar". */
    prepare: () => start().promise,

    cancel,

    /** Evento 'before-quit' de Electron: detiene la salida hasta que termine el cierre. */
    beforeQuit(event) {
      if (closing?.done) return;
      event.preventDefault();
      if (quitting) return;
      quitting = true;
      const current = start();
      current.promise.then(() => {
        if (closing !== current) return; // se canceló: la app sigue abierta
        quitting = false;
        quit();
      });
    },

    /**
     * El usuario abrió la app otra vez mientras se cerraba. El respaldo que está corriendo
     * termina, pero la app ya no sale.
     * @returns {boolean} true si hay que volver a mostrar la ventana
     */
    reopen() {
      if (!quitting) return false;
      cancel();
      return true;
    },
  };
}
