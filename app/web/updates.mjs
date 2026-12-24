// Las actualizaciones de la web (ADR 0028), con la misma forma que las de la PC (updates.* del contrato).
//
// El service worker (sw.js) descarga completa la versión nueva sin tocar la que está abierta. Se pone sola
// la próxima vez que se abre la app, o cuando el usuario toca «Reiniciar e instalar»: nunca se recarga
// mientras está anotando algo.

import { perLanguage, t } from '../../core/i18n/index.mjs';

/** Cada cuánto se busca al volver a la app (ms). Al abrirla, el navegador ya busca solo. */
const CHECK_EVERY = 60 * 60_000;
const SWITCH_LIMIT = 8_000;
const INSTALL_LIMIT = 120_000;
const NOT_SAVED = perLanguage(() => t('No se pudo guardar la app para usarla sin internet. Ábrela otra vez con conexión.'));

/**
 * @param {{
 *   serviceWorker: ServiceWorkerContainer|undefined,
 *   currentVersion: string,
 *   entry: string|null,
 *   settle?: () => Promise<any>,
 *   reload: () => void,
 *   visible?: () => boolean,
 *   now?: () => Date,
 *   setTimer?: typeof setTimeout,
 *   clearTimer?: typeof clearTimeout,
 * }} options
 *   - entry: la dirección del archivo principal de esta página: dice de qué versión es.
 *   - settle: espera a que se guarde lo que ya se mandó a guardar, antes de recargar.
 */
export function createWebUpdates({ serviceWorker, currentVersion, entry, settle = async () => {}, reload, visible = () => true, now = () => new Date(), setTimer = setTimeout, clearTimer = clearTimeout }) {
  /** @type {ServiceWorkerRegistration|null} */
  let registration = null;
  let script = '';
  let checkedAt = null;
  let lastCheck = 0;
  let error = null;
  let switching = false;
  let stale = false;
  let controlled = Boolean(serviceWorker?.controller);
  /** La versión de cada service worker que espera, para no preguntarla otra vez. */
  const versions = new WeakMap();

  serviceWorker?.addEventListener('controllerchange', () => {
    if (switching) return reload();
    if (!controlled) {
      controlled = true; // la primera vez: es la misma versión que ya estaba abierta
      return;
    }
    // Se actualizó desde otra pestaña. Esta no tiene los datos (solo una los abre a la vez), así que no hay
    // nada a medias: se pone al día cuando se vuelva a ver, y mientras la otra ya tomó los datos.
    stale = true;
    if (visible()) setTimer(reload, 3_000);
  });

  /** Le pregunta al service worker qué versión trae. */
  function versionOf(worker) {
    if (!versions.has(worker)) {
      versions.set(
        worker,
        new Promise((resolve) => {
          const { port1, port2 } = new MessageChannel();
          const timer = setTimer(() => done(null), 1_500);
          const done = (version) => {
            clearTimer(timer);
            port1.close();
            if (!version) versions.delete(worker); // no contestó a tiempo: se pregunta otra vez
            resolve(version);
          };
          port1.onmessage = (event) => done(event.data?.version ?? null);
          worker.postMessage({ type: 'version' }, [port2]);
        }),
      );
    }
    return versions.get(worker);
  }

  async function status() {
    const base = { currentVersion, version: null, progress: null, checkedAt, error: null };
    if (!registration) return { ...base, state: /** @type {const} */ (error ? 'error' : serviceWorker ? 'idle' : 'unsupported'), error };
    if (registration.waiting) {
      const version = await versionOf(registration.waiting);
      return { ...base, state: /** @type {const} */ ('ready'), version: version === currentVersion ? null : version };
    }
    // La primera descarga guarda la versión que ya se está usando: no es una actualización.
    if (registration.installing && registration.active) return { ...base, state: /** @type {const} */ ('downloading') };
    if (error) return { ...base, state: /** @type {const} */ ('error'), error };
    return { ...base, state: checkedAt ? /** @type {const} */ ('none') : /** @type {const} */ ('idle') };
  }

  /** Espera a que termine de descargarse lo que se encontró. */
  function installed(worker) {
    return new Promise((resolve) => {
      const timer = setTimer(resolve, INSTALL_LIMIT);
      const look = () => {
        if (!['installed', 'activated', 'redundant'].includes(worker.state)) return;
        clearTimer(timer);
        resolve(undefined);
      };
      worker.addEventListener('statechange', look);
      look();
    });
  }

  /**
   * Guarda la app completa por primera vez. Si falta un archivo no queda nada a medias: el navegador olvida
   * el registro, y la app sigue abierta con lo que ya cargó.
   */
  async function save() {
    registration = await serviceWorker.register(script, { updateViaCache: 'none' });
    lastCheck = now().getTime();
    const first = registration.active ? null : registration.installing;
    if (!first) return;
    await installed(first);
    if (first.state === 'redundant') throw new Error('sw.js: redundant');
    // Que esta página ya use lo guardado, si es de su misma versión.
    if (!serviceWorker.controller && entry) (await serviceWorker.ready).active?.postMessage({ type: 'claim', entry });
  }

  async function find() {
    lastCheck = now().getTime();
    error = null;
    if (!registration?.active) {
      try {
        await save();
      } catch {
        error = NOT_SAVED();
      }
      return;
    }
    try {
      await registration.update();
    } catch {
      error = t('No se pudo buscar una versión nueva. Revisa tu conexión a internet.');
      return;
    }
    const worker = registration.installing;
    if (!worker) return;
    await installed(worker);
    if (worker.state === 'redundant') error = t('No se pudo descargar completa la versión nueva. Se vuelve a intentar más tarde; mientras, sigues con la que tienes.');
  }

  return {
    /** Registra el service worker: desde ahí la app abre sin internet. */
    async start(url) {
      if (!serviceWorker) return;
      script = url;
      try {
        await save();
      } catch (cause) {
        error = NOT_SAVED();
        console.warn('[atlas] Service worker:', cause);
      }
    },

    /** La app volvió al frente. */
    async foreground() {
      if (stale) return reload();
      if (script && now().getTime() - lastCheck >= CHECK_EVERY) {
        await find();
        if (registration?.active) error = null; // nadie lo pidió: sin conexión no es un problema
      }
    },

    /** updates.* del contrato. */
    own: {
      'updates.status': status,
      async 'updates.check'() {
        if (!script) return status();
        await find();
        if (!error) checkedAt = now().toISOString();
        return status();
      },
      async 'updates.install'() {
        const waiting = registration?.waiting;
        if (!waiting) return reload();
        await settle();
        switching = true;
        waiting.postMessage({ type: 'activate' });
        await new Promise((_, reject) => {
          setTimer(() => {
            switching = false;
            reject(new Error(t('No se pudo abrir la versión nueva. Cierra la app por completo y ábrela otra vez.')));
          }, SWITCH_LIMIT);
        });
      },
    },
  };
}
