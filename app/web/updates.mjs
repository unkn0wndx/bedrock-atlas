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
 *   holdsData?: () => Promise<boolean>,
 *   reload: () => void,
 *   visible?: () => boolean,
 *   now?: () => Date,
 *   setTimer?: typeof setTimeout,
 *   clearTimer?: typeof clearTimeout,
 * }} options
 *   - entry: la dirección del archivo principal de esta página: dice de qué versión es.
 *   - holdsData: ¿esta página tiene los datos abiertos? Solo una a la vez los tiene.
 *   - settle: espera a que se guarde lo que ya se mandó a guardar, antes de recargar.
 */
export function createWebUpdates({ serviceWorker, currentVersion, entry, settle = async () => {}, holdsData = async () => true, reload, visible = () => true, now = () => new Date(), setTimer = setTimeout, clearTimer = clearTimeout }) {
  /** @type {ServiceWorkerRegistration|null} */
  let registration = null;
  let script = '';
  let checkedAt = null;
  let lastCheck = 0;
  let error = null;
  let switching = false;
  /** Esta página ya es de la versión nueva y le está cediendo el lugar: no hace falta recargar. */
  let adopting = false;
  /** La página sirve una versión anterior a la que está en uso, y el service worker no la aceptó. */
  let older = false;
  let stale = false;
  let controlled = Boolean(serviceWorker?.controller);
  /** Lo que contestó cada service worker, para no preguntarle otra vez. */
  const answers = new WeakMap();

  serviceWorker?.addEventListener('controllerchange', () => {
    if (switching) return reload();
    if (!controlled || adopting) {
      controlled = true; // es la misma versión que ya estaba abierta
      adopting = false;
      return;
    }
    // Se actualizó desde otra pestaña. Esta no tiene los datos (solo una los abre a la vez), así que no hay
    // nada a medias: se pone al día cuando se vuelva a ver, y mientras la otra ya tomó los datos.
    stale = true;
    if (visible()) setTimer(reload, 3_000);
  });

  serviceWorker?.addEventListener('message', (event) => {
    if (event.data?.type !== 'older') return;
    older = true;
    event.ports?.[0]?.postMessage(true); // sw.js lo espera
  });

  /** Le pregunta algo a un service worker. null si no contesta a tiempo. */
  function ask(worker, message, limit) {
    return new Promise((resolve) => {
      const { port1, port2 } = new MessageChannel();
      const done = (answer) => {
        clearTimer(timer);
        port1.close();
        resolve(answer);
      };
      const timer = setTimer(() => done(null), limit);
      port1.onmessage = (event) => done(event.data ?? null);
      worker.postMessage(message, [port2]);
    });
  }

  /** Qué versión trae y si es la de esta página. @returns {Promise<{ version: string, mine: boolean }|null>} */
  function about(worker) {
    if (!answers.has(worker)) {
      const answer = ask(worker, { type: 'version', entry }, 1_500);
      answers.set(worker, answer);
      answer.then((known) => known || answers.delete(worker)); // no contestó a tiempo: se pregunta otra vez
    }
    return answers.get(worker);
  }

  async function status() {
    const base = { currentVersion, version: null, progress: null, checkedAt, error: null };
    if (!registration) return { ...base, state: /** @type {const} */ (error ? 'error' : serviceWorker ? 'idle' : 'unsupported'), error };
    const next = registration.waiting && (await about(registration.waiting));
    // Si es la misma que ya está abierta, no hay nada que instalar.
    if (registration.waiting && !next?.mine) {
      const version = next?.version ?? null;
      return { ...base, state: /** @type {const} */ ('ready'), version: version === currentVersion ? null : version };
    }
    // La primera descarga guarda la versión que ya se está usando: no es una actualización.
    if (registration.installing && registration.active) return { ...base, state: /** @type {const} */ ('downloading') };
    if (error) return { ...base, state: /** @type {const} */ ('error'), error };
    return { ...base, state: checkedAt ? /** @type {const} */ ('none') : /** @type {const} */ ('idle') };
  }

  /** Espera a que un service worker llegue a uno de esos estados. */
  function reaches(worker, states, limit) {
    return new Promise((resolve) => {
      const timer = setTimer(resolve, limit);
      const look = () => {
        if (!states.includes(worker.state)) return;
        clearTimer(timer);
        resolve(undefined);
      };
      worker.addEventListener('statechange', look);
      look();
    });
  }

  /** Espera a que termine de descargarse lo que se encontró. */
  const installed = (worker) => reaches(worker, ['installed', 'activated', 'redundant'], INSTALL_LIMIT);

  /**
   * Una recarga forzada abre la versión nueva desde la red aunque la de antes siga en uso: la recarga
   * siguiente regresaría a la de antes, con los datos ya abiertos por la nueva. Si la que espera es la de esta
   * página, toma su lugar sin recargar. Solo si esta página tiene los datos: así ninguna otra pierde nada.
   */
  async function adopt() {
    const next = registration?.waiting;
    if (!next || switching || adopting || !(await about(next))?.mine) return;
    const { controller } = serviceWorker;
    if (controller && (await about(controller))?.mine) return;
    if (!(await holdsData()) || switching || adopting) return;
    adopting = true;
    setTimer(() => (adopting = false), SWITCH_LIMIT);
    next.postMessage({ type: 'activate' });
    await reaches(next, ['activated', 'redundant'], SWITCH_LIMIT);
    if (!controller && next.state === 'activated') next.postMessage({ type: 'claim', entry });
  }

  /** Lo que se esté descargando, ahora o después. */
  function follow() {
    const watch = () => registration.installing && installed(registration.installing).then(adopt);
    registration.addEventListener('updatefound', watch);
    watch();
    return adopt();
  }

  /** Que no falte ningún archivo para abrir sin internet (sw.js, repair). Con otra versión en camino, da igual. */
  async function complete() {
    if (!registration?.active) return;
    const answer = await ask(registration.active, { type: 'repair' }, INSTALL_LIMIT);
    if (answer?.ok === false && !registration.waiting && !registration.installing) error = NOT_SAVED();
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
    if (worker) await installed(worker);
    // El aviso pudo llegar antes de buscar: el navegador ya la estaba revisando. Por eso se olvida aquí.
    const rejected = worker?.state === 'redundant' && !older;
    older = false;
    if (!rejected) await complete();
    else error = t('No se pudo descargar completa la versión nueva. Se vuelve a intentar más tarde; mientras, sigues con la que tienes.');
  }

  return {
    /** Registra el service worker: desde ahí la app abre sin internet. */
    async start(url) {
      if (!serviceWorker) return;
      script = url;
      try {
        await save();
        // El navegador busca versiones al abrir una página, pero no si la abrió sin pasar por el service worker
        // (recarga forzada), y register() tampoco lo hace.
        if (registration.active && !serviceWorker.controller) await registration.update().catch(() => {});
        await Promise.all([follow(), complete()]);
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
