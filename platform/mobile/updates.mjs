// Las versiones nuevas en Android (ADR 0035), con la misma forma que en la PC (updates.* del contrato).
//
// Android no deja que una app de fuera de la Play Store se actualice sola: aquí solo se le pregunta a
// GitHub cuál es la última y se avisa. El APK lo descarga el navegador, cuando la persona lo pide.
//
// No hay reloj: la interfaz pregunta el estado al abrir la app y al volver a ella, y si ya toca revisar,
// ahí empieza. Como mucho una vez al día, o una por hora si ya encontró una que no se ha instalado: puede
// salir otra después, y «Descargar» bajaría la vieja. Solo con «Buscar al abrir» prendido.
//
// Sin Node ni DOM: corre en el Worker de los datos.

import { LATEST_RELEASE_URL, isAppVersion, versionWithApk } from '../../core/api/releases.mjs';
import { compareVersions } from '../../core/worlds/game-version.mjs';
import { t } from '../../core/i18n/index.mjs';

/** Llave de meta: lo último que contestó GitHub, `{ checkedAt, version }`. Es de este dispositivo. */
export const UPDATES_KEY = 'updates.last';

const CHECK_EVERY = 24 * 60 * 60_000;
/** Lo mismo, con una versión nueva ya encontrada y sin instalar. */
const CHECK_PENDING_EVERY = 60 * 60_000;
/** Después de una búsqueda que falló, cuánto se espera para otra que nadie pidió. */
const RETRY_AFTER = 60 * 60_000;
const ANSWER_LIMIT = 20_000;

/** @typedef {import('../../core/api/contract.mjs').UpdateStatus} UpdateStatus */
/** @typedef {{ checkedAt: string, version: string|null }} LastAnswer   version: null si la última no trae APK. */

/** @returns {LastAnswer|null} */
function parseLast(text) {
  try {
    const { checkedAt, version } = JSON.parse(text ?? 'null') ?? {};
    if (Number.isNaN(Date.parse(checkedAt)) || (version !== null && !isAppVersion(version))) return null;
    return { checkedAt, version };
  } catch {
    return null;
  }
}

/**
 * @param {{
 *   fetch: typeof globalThis.fetch|null,
 *   currentVersion: string,
 *   autoCheck: () => Promise<boolean>,
 *   load: () => Promise<string|null>,
 *   save: (text: string) => Promise<void>,
 *   now?: () => Date,
 * }} options
 *   - fetch: null si aquí no se buscan versiones (en el navegador).
 *   - autoCheck: el ajuste «Buscar al abrir».
 *   - load, save: el texto de UPDATES_KEY.
 */
export function createPhoneUpdates({ fetch, currentVersion, autoCheck, load, save, now = () => new Date() }) {
  /** @type {LastAnswer|null|undefined} undefined: todavía no se lee */
  let last;
  /** @type {Promise<void>|null} */
  let running = null;
  let triedAt = NaN;
  /** @type {'offline'|'other'|null} */
  let failure = null;

  /** ¿Ya pasó ese tiempo? También si no hay fecha, o si quedó en el futuro porque el reloj cambió. */
  const passed = (since, limit) => {
    const age = now().getTime() - since;
    return !(age >= 0 && age < limit);
  };

  async function search() {
    triedAt = now().getTime();
    failure = null;
    let response;
    try {
      response = await fetch(LATEST_RELEASE_URL, {
        headers: { Accept: 'application/vnd.github+json' },
        cache: 'no-store',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: AbortSignal.timeout(ANSWER_LIMIT),
      });
    } catch {
      failure = 'offline';
      return;
    }
    try {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      last = { checkedAt: now().toISOString(), version: versionWithApk(await response.json()) };
    } catch {
      failure = 'other';
      return;
    }
    await save(JSON.stringify(last)).catch(() => {}); // sin guardar, se vuelve a preguntar al abrir
  }

  function start() {
    running ??= search().finally(() => {
      running = null;
    });
    return running;
  }

  /** La versión nueva que ya se encontró y no se ha instalado, o null. */
  const pending = () => (last?.version && compareVersions(last.version, currentVersion) > 0 ? last.version : null);

  /** Por qué no se pudo la última búsqueda, o null. */
  function failureText() {
    if (!failure) return null;
    return failure === 'offline'
      ? t('No se pudo revisar si hay versiones nuevas: parece que no hay conexión a internet.')
      : t('No se pudo revisar si hay versiones nuevas. Vuelve a intentarlo más tarde.');
  }

  /** @param {UpdateStatus['state']} state @returns {UpdateStatus} */
  const answer = (state, more = {}) => ({ state, currentVersion, version: null, progress: null, checkedAt: last?.checkedAt ?? null, error: null, ...more });

  /** @returns {Promise<UpdateStatus>} */
  async function status() {
    if (!fetch) return answer('unsupported');
    if (last === undefined) {
      const saved = parseLast(await load());
      last ??= saved; // una búsqueda pudo terminar mientras tanto
    }
    const old = passed(Date.parse(last?.checkedAt), pending() ? CHECK_PENDING_EVERY : CHECK_EVERY);
    const auto = await autoCheck();
    if (auto && old && passed(triedAt, RETRY_AFTER)) start();

    // Lo que ya se sabe va primero: el aviso no se quita mientras se revisa otra vez, ni sin internet.
    const version = pending();
    if (version) return answer('published', { version, error: failureText(), ...(running && { searching: true }) });
    if (running) return answer('checking');
    if (failure) return answer('error', { error: failureText() });
    if (!old) return answer('none');
    return answer(auto ? 'idle' : 'disabled');
  }

  return {
    status,
    /** Busca ahora, también con «Buscar al abrir» apagado: lo pidió la persona. */
    async check() {
      if (fetch) await start();
      return status();
    },
  };
}
