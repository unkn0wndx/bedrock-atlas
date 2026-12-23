// Actualizaciones de la app instalada, con electron-updater y GitHub Releases (ADR 0007).
//
// - Solo funciona en la app instalada. En desarrollo y en la prueba de humo el estado es
//   'unsupported' y electron-updater ni se carga.
// - Al abrir, si el usuario dejó "Buscar actualizaciones al abrir" (settings.checkUpdates),
//   revisa una vez sin bloquear la ventana y descarga en segundo plano.
// - updates.check() revisa en ese momento aunque checkUpdates esté apagado: lo pidió el usuario.
// - La UI pregunta el estado con updates.status(); no hay eventos por IPC.
// - Instalar corre primero el cierre normal de la app (el respaldo al cerrar) y luego el instalador.
//   Si el usuario no instala, la versión descargada se instala sola al cerrar la app.
// - Ningún error de aquí tumba la app: queda como texto corto en status.error.
//
// Este archivo no importa Electron: recibe lo que necesita, así se prueba con Node.

/** Espera antes de la búsqueda al abrir, para no competir con la carga de la ventana. */
export const STARTUP_CHECK_DELAY_MS = 8_000;

const BUSY_STATES = new Set(['checking', 'available', 'downloading']);
const NETWORK_CODES = new Set(['ENOTFOUND', 'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN', 'ENETUNREACH', 'EHOSTUNREACH']);
const NOT_PUBLISHED_CODES = new Set([
  'HTTP_ERROR_401',
  'HTTP_ERROR_403',
  'HTTP_ERROR_404',
  'ERR_UPDATER_NO_PUBLISHED_VERSIONS',
  'ERR_UPDATER_LATEST_VERSION_NOT_FOUND',
  'ERR_UPDATER_CHANNEL_FILE_NOT_FOUND',
]);

/**
 * Mensaje corto en español para un error de electron-updater.
 * @param {any} err
 * @param {'check'|'download'|'install'} [phase] en qué paso falló
 */
export function updateErrorMessage(err, phase = 'check') {
  const code = String(err?.code ?? '');
  const text = String(err?.message ?? err ?? '');
  const offline =
    NETWORK_CODES.has(code) ||
    /net::ERR_(INTERNET_DISCONNECTED|NAME_NOT_RESOLVED|NETWORK_CHANGED|NETWORK_ACCESS_DENIED|CONNECTION_\w+|TIMED_OUT|ADDRESS_UNREACHABLE|PROXY_\w+)/.test(text) ||
    /\b(ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN)\b/.test(text);

  if (phase === 'install') return 'No se pudo abrir el instalador de la versión nueva. Vuelve a intentarlo más tarde.';
  if (phase === 'download') {
    return offline
      ? 'Se cortó la descarga de la versión nueva. Revisa tu conexión a internet y vuelve a buscar.'
      : 'No se pudo descargar la versión nueva. Vuelve a intentarlo más tarde.';
  }
  if (offline) return 'No se pudo revisar si hay versiones nuevas: parece que no hay conexión a internet.';
  // electron-updater lee resources/app-update.yml para saber dónde buscar. Si el instalador no lo
  // trae (pasó en v0.2.0 y v0.3.0), ninguna revisión va a funcionar: hay que instalar a mano.
  if (code === 'ENOENT' && /app-update\.yml/.test(text)) {
    return 'Esta instalación no puede buscar versiones nuevas sola. Descarga la última desde la página de versiones e instálala encima: tus datos se quedan.';
  }
  if (NOT_PUBLISHED_CODES.has(code)) {
    return 'No se pudo revisar si hay versiones nuevas: no se encontraron versiones publicadas. Puede que la página de versiones todavía no sea pública.';
  }
  return 'No se pudo revisar si hay versiones nuevas. Vuelve a intentarlo más tarde.';
}

/** Carga electron-updater (CommonJS) solo cuando hace falta. */
async function loadElectronUpdater() {
  const mod = await import('electron-updater');
  return (mod.default ?? mod).autoUpdater;
}

/**
 * @typedef {import('../../core/api/contract.mjs').UpdateStatus} UpdateStatus
 *
 * @param {{
 *   currentVersion: string,
 *   supported: boolean,                          // true solo en la app instalada (y fuera de la prueba de humo)
 *   autoCheckEnabled: () => boolean|Promise<boolean>, // settings.checkUpdates
 *   prepareQuit: () => Promise<void>,            // corre el cierre normal (respaldo) una sola vez
 *   cancelQuit?: () => void,                     // el instalador no arrancó: la app sigue abierta
 *   loadAutoUpdater?: () => Promise<any>,        // para las pruebas
 *   log?: Pick<Console, 'log'|'warn'|'error'>,
 *   now?: () => Date,
 * }} options
 */
export function createUpdater({
  currentVersion,
  supported,
  autoCheckEnabled,
  prepareQuit,
  cancelQuit = () => {},
  loadAutoUpdater = loadElectronUpdater,
  log = console,
  now = () => new Date(),
}) {
  /** @type {UpdateStatus} */
  const status = {
    state: supported ? 'idle' : 'unsupported',
    currentVersion,
    version: null,
    progress: null,
    checkedAt: null,
    error: null,
  };
  /** @type {any} */
  let autoUpdater = null;
  /** @type {'check'|'download'|'install'} */
  let phase = 'check';
  let installing = false;

  const snapshot = () => ({ ...status });
  const set = (patch) => Object.assign(status, patch);
  const info = (message) => log.log(`[atlas] Actualizaciones: ${message}`);

  function fail(err) {
    const message = updateErrorMessage(err, phase);
    if (status.state === 'error' && status.error === message) return; // el mismo error llega por el evento y por la promesa
    set({ state: 'error', error: message, progress: null });
    log.warn(`[atlas] Actualizaciones: ${message} (${err?.code ?? err?.message ?? err})`);
  }

  async function readAutoCheck() {
    try {
      return !!(await autoCheckEnabled());
    } catch {
      return true; // si no se pueden leer los ajustes se usa el valor por defecto
    }
  }

  function wire(updater) {
    updater.autoDownload = true;
    updater.autoInstallOnAppQuit = true;
    updater.allowPrerelease = false;
    updater.allowDowngrade = false;
    updater.logger = {
      info: (m) => info(m),
      warn: (m) => log.warn(`[atlas] Actualizaciones: ${m}`),
      error: (m) => log.error(`[atlas] Actualizaciones: ${m}`),
      debug: () => {},
    };
    updater.on('checking-for-update', () => {
      phase = 'check';
      set({ state: 'checking', error: null, progress: null });
    });
    updater.on('update-available', (update) => {
      phase = 'download';
      set({ state: 'available', version: update?.version ?? null, progress: 0, checkedAt: now().toISOString(), error: null });
    });
    updater.on('update-not-available', () => {
      set({ state: 'none', version: null, progress: null, checkedAt: now().toISOString(), error: null });
    });
    updater.on('download-progress', (p) => {
      const percent = Number(p?.percent);
      set({ state: 'downloading', progress: Number.isFinite(percent) ? Math.min(100, Math.max(0, Math.floor(percent))) : status.progress });
    });
    updater.on('update-downloaded', (update) => {
      phase = 'install';
      set({ state: 'ready', version: update?.version ?? status.version, progress: 100, error: null });
    });
    updater.on('error', (err) => fail(err));
  }

  async function getAutoUpdater() {
    if (!autoUpdater) {
      const updater = await loadAutoUpdater();
      if (!autoUpdater) {
        wire(updater);
        autoUpdater = updater;
      }
    }
    return autoUpdater;
  }

  /** @returns {Promise<UpdateStatus>} */
  async function getStatus() {
    if (status.state === 'idle' || status.state === 'disabled') {
      set({ state: (await readAutoCheck()) ? 'idle' : 'disabled' });
    }
    return snapshot();
  }

  /** Busca una versión nueva ahora. Si hay, la descarga en segundo plano. @returns {Promise<UpdateStatus>} */
  async function check() {
    if (!supported || installing) return snapshot();
    if (BUSY_STATES.has(status.state) || status.state === 'ready') return snapshot();
    phase = 'check';
    set({ state: 'checking', error: null, progress: null });
    try {
      const updater = await getAutoUpdater();
      const result = await updater.checkForUpdates();
      // La descarga sigue sola; si falla, el error llega por el evento 'error'.
      result?.downloadPromise?.catch(() => {});
      if (result == null && status.state === 'checking') set({ state: 'unsupported' });
    } catch (err) {
      fail(err);
    }
    return snapshot();
  }

  /** Cierra la app (con su respaldo al cerrar) e instala la versión descargada. */
  async function install() {
    if (!supported) throw new Error('Las actualizaciones solo funcionan en la app instalada.');
    if (status.state !== 'ready' || !autoUpdater) throw new Error('Todavía no hay una versión nueva lista para instalar.');
    if (installing) return;
    installing = true;
    info(`se cierra la app para instalar la versión ${status.version}.`);
    try {
      await prepareQuit();
    } catch (err) {
      log.error('[atlas] Actualizaciones: falló el cierre antes de instalar:', err);
    }
    // Instalación sin ventanas y la app se vuelve a abrir sola al terminar.
    autoUpdater.quitAndInstall(true, true);
    if (status.state === 'error') {
      // El instalador no arrancó (el error llega en el momento): la app sigue abierta.
      installing = false;
      cancelQuit();
      throw new Error(status.error);
    }
  }

  /** Programa la búsqueda al abrir. Devuelve una función para cancelarla. */
  function scheduleStartupCheck(delayMs = STARTUP_CHECK_DELAY_MS) {
    if (!supported) return () => {};
    const timer = setTimeout(async () => {
      if (!(await readAutoCheck())) {
        if (status.state === 'idle') set({ state: 'disabled' });
        info('la búsqueda al abrir está apagada en Ajustes.');
        return;
      }
      await check();
    }, delayMs);
    timer.unref?.();
    return () => clearTimeout(timer);
  }

  return { status: getStatus, check, install, scheduleStartupCheck };
}
