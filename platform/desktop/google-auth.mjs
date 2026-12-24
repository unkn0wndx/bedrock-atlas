// El permiso de Google en la PC (ADR 0019): se da en el navegador del sistema y vuelve a la app por
// 127.0.0.1, con PKCE. Lo que queda guardado es solo el permiso de este dispositivo, cifrado por el
// sistema y fuera de la base: ni los respaldos ni la sincronización lo llevan.
//
// Sin Electron: recibe cómo abrir el navegador y cómo cifrar, así se prueba con Node. Leer y
// escribir en Drive está en core/sync/google-drive.mjs.

import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { GOOGLE_SCOPE, googleError } from '../../core/sync/index.mjs';
import { writeTextAtomic } from './sync-folder.mjs';
import { currentLanguage, perLanguage, t } from '../../core/i18n/index.mjs';

const ENDPOINTS = Object.freeze({
  auth: 'https://accounts.google.com/o/oauth2/v2/auth',
  token: 'https://oauth2.googleapis.com/token',
});
/** Cuánto se espera a que se dé el permiso en el navegador (ms). */
const LOGIN_LIMIT_MS = 5 * 60_000;
const REQUEST_LIMIT_MS = 20_000;
/** El acceso dura cerca de una hora: se cambia un poco antes de que venza (ms). */
const RENEW_BEFORE_MS = 2 * 60_000;
/** Dónde queda el permiso, en la carpeta de datos de la app. */
export const GOOGLE_VAULT_FILE = 'google.json';

const MESSAGES = perLanguage(() => Object.freeze({
  denied: t('Falta el permiso: en la página de Google, deja marcada la casilla para que Bedrock Atlas guarde sus datos en tu Drive.'),
  timeout: t('Se acabó el tiempo para dar el permiso en el navegador. Vuelve a tocar «Conectar con Google».'),
  offline: t('No se pudo llegar a Google. Revisa tu conexión y vuelve a intentar.'),
  google: t('Google no aceptó la conexión. Vuelve a intentar en un rato.'),
  vault: t('Tu sistema no puede guardar el permiso de forma segura, así que no se guardó. Puedes sincronizar con una carpeta compartida.'),
}));

/**
 * Las credenciales de la app, del .json que da Google para un cliente "Desktop app". Null si no
 * está o no sirve: la app funciona igual, sin el botón.
 * @returns {{ id: string, secret: string|null }|null}
 */
export function readGoogleClient(path) {
  try {
    const { installed } = JSON.parse(readFileSync(path, 'utf8'));
    return typeof installed?.client_id === 'string' && installed.client_id ? { id: installed.client_id, secret: installed.client_secret ?? null } : null;
  } catch {
    return null;
  }
}

/**
 * Guarda un texto cifrado en un archivo.
 * @param {string} path
 * @param {{
 *   isAsyncEncryptionAvailable: () => Promise<boolean>,
 *   encryptStringAsync: (text: string) => Promise<Buffer>,
 *   decryptStringAsync: (data: Buffer) => Promise<{ result: string }>,
 * }} crypt
 *   `safeStorage` de Electron: usa la cuenta de Windows (o el llavero del sistema)
 */
export function createFileVault(path, crypt) {
  return {
    async read() {
      if (!existsSync(path)) return null;
      try {
        const data = Buffer.from(JSON.parse(readFileSync(path, 'utf8')).permiso, 'base64');
        return (await crypt.decryptStringAsync(data)).result;
      } catch {
        return null; // de otra cuenta de Windows, o dañado: hay que conectar otra vez
      }
    },
    async write(text) {
      if (!(await crypt.isAsyncEncryptionAvailable())) throw new Error(MESSAGES().vault);
      writeTextAtomic(path, JSON.stringify({ permiso: (await crypt.encryptStringAsync(text)).toString('base64') }));
    },
    async clear() {
      rmSync(path, { force: true });
    },
  };
}

/** Lo que ve el usuario en el navegador al terminar. `title` y `text` ya vienen en el idioma actual. */
const page = (title, text) => `<!doctype html><html lang="${currentLanguage()}"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>${title}</title><style>body{font:18px/1.5 system-ui,sans-serif;background:#0d1210;color:#e8efeb;display:grid;place-content:center;min-height:90vh;text-align:center;padding:16px}h1{font-size:24px}</style>
<h1>${title}</h1><p>${text}</p></html>`;

/** Espera la respuesta de Google en 127.0.0.1. Solo acepta la que trae nuestro `state`. */
async function listenForCode(state, limitMs) {
  let settle;
  /** @type {Promise<{ code?: string|null, error?: string }>} */
  const answer = new Promise((resolve) => (settle = resolve));
  const server = createServer((req, res) => {
    const url = URL.parse(req.url ?? '/', 'http://127.0.0.1'); // null si la ruta no sirve ("//"): cualquiera en esta PC puede pedirla
    const ours = req.method === 'GET' && url?.pathname === '/' && url.searchParams.get('state') === state;
    res.writeHead(ours ? 200 : 404, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', connection: 'close' });
    if (!ours) return res.end();
    const error = url.searchParams.get('error');
    res.end(error ? page(t('No se conectó'), t('Puedes cerrar esta pestaña y volver a Bedrock Atlas.')) : page(t('Listo'), t('Ya puedes cerrar esta pestaña y volver a Bedrock Atlas.')));
    settle(error ? { error } : { code: url.searchParams.get('code') });
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(undefined));
  });
  const timer = setTimeout(() => settle({ error: 'timeout' }), limitMs);
  answer.finally(() => {
    clearTimeout(timer);
    server.close();
  });
  return { redirect: `http://127.0.0.1:${/** @type {any} */ (server.address()).port}`, answer, cancel: () => settle({ error: 'replaced' }) };
}

/**
 * @param {{
 *   client: { id: string, secret: string|null },
 *   vault: { read: () => Promise<string|null>, write: (text: string) => Promise<void>, clear: () => Promise<void> },
 *   open: (url: string) => Promise<unknown>|unknown,
 *   fetch?: typeof globalThis.fetch,
 *   now?: () => number,
 *   endpoints?: typeof ENDPOINTS,
 *   loginLimitMs?: number,
 * }} options
 *   - vault: dónde se guarda el permiso (createFileVault).
 *   - open: abre una dirección en el navegador del sistema.
 */
export function createGoogleAuth({ client, vault, open, fetch = globalThis.fetch, now = Date.now, endpoints = ENDPOINTS, loginLimitMs = LOGIN_LIMIT_MS }) {
  /** El acceso de ahora, solo en memoria. */
  let access = /** @type {{ token: string, until: number }|null} */ (null);
  /** Pedido de acceso en curso: si varios lo necesitan a la vez, se pide uno. */
  let renewing = /** @type {Promise<string>|null} */ (null);
  let waiting = /** @type {{ cancel: () => void }|null} */ (null);
  /** Sube al conectar y al olvidar: lo que vuelva de un pedido anterior ya no cuenta. */
  let generation = 0;

  /** @returns {Promise<{ status: number, body: any }>} falla solo si no hay conexión */
  async function askToken(params) {
    const res = await fetch(endpoints.token, {
      method: 'POST',
      body: new URLSearchParams({ client_id: client.id, ...(client.secret ? { client_secret: client.secret } : {}), ...params }),
      signal: AbortSignal.timeout(REQUEST_LIMIT_MS),
    });
    return { status: res.status, body: await res.json().catch(() => ({})) };
  }

  const keep = (body) => {
    access = { token: body.access_token, until: now() + (Number(body.expires_in) || 3600) * 1000 };
    return access.token;
  };

  async function renew() {
    const started = generation;
    const permission = await vault.read();
    if (!permission) throw googleError('NO_ACCESS');
    let reply;
    try {
      reply = await askToken({ grant_type: 'refresh_token', refresh_token: permission });
    } catch (error) {
      throw googleError('OFFLINE', error);
    }
    if (started !== generation) throw googleError('NO_ACCESS');
    if (reply.status === 200 && reply.body.access_token) return keep(reply.body);
    const reason = String(reply.body.error ?? `HTTP ${reply.status}`);
    if (reason === 'invalid_grant') {
      // El usuario quitó el permiso en su cuenta, o venció: ya no sirve.
      await vault.clear();
      throw googleError('NO_ACCESS', new Error(reason));
    }
    throw googleError(/client/.test(reason) ? 'OFF' : 'BUSY', new Error(reason));
  }

  return {
    /**
     * Abre Google en el navegador y espera el permiso. Tocar el botón otra vez deja sin efecto la
     * espera anterior y abre otra.
     * @returns {Promise<boolean>} false si se canceló
     */
    async connect() {
      waiting?.cancel();
      const verifier = randomBytes(48).toString('base64url');
      const state = randomBytes(24).toString('base64url');
      const listener = await listenForCode(state, loginLimitMs);
      waiting = listener;
      try {
        const query = new URLSearchParams({
          client_id: client.id,
          redirect_uri: listener.redirect,
          response_type: 'code',
          scope: GOOGLE_SCOPE,
          state,
          code_challenge: createHash('sha256').update(verifier).digest('base64url'),
          code_challenge_method: 'S256',
          access_type: 'offline',
          prompt: 'consent select_account', // así Google siempre da un permiso que dura
        });
        try {
          await open(`${endpoints.auth}?${query}`);
        } catch (error) {
          throw new Error(t('No se pudo abrir el navegador. Vuelve a intentar.'), { cause: error });
        }
        const { code, error } = await listener.answer;
        if (error === 'access_denied' || error === 'replaced') return false;
        if (error === 'timeout') throw new Error(MESSAGES().timeout);
        if (!code) throw new Error(MESSAGES().google, { cause: new Error(error) });

        let reply;
        try {
          reply = await askToken({ grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: listener.redirect });
        } catch (cause) {
          throw new Error(MESSAGES().offline, { cause });
        }
        const { body } = reply;
        if (reply.status !== 200 || !body.access_token || !body.refresh_token) throw new Error(MESSAGES().google, { cause: new Error(body.error ?? `HTTP ${reply.status}`) });
        if (!String(body.scope ?? '').split(' ').includes(GOOGLE_SCOPE)) throw new Error(MESSAGES().denied);
        await vault.write(body.refresh_token);
        generation++;
        keep(body);
        return true;
      } finally {
        listener.cancel(); // cierra el puerto si se salió por un error
        if (waiting === listener) waiting = null;
      }
    },

    /** Un acceso que sirva, sin mostrar nada (`getToken` de createGoogleDrivePort). */
    async getToken({ rejected } = {}) {
      if (access && access.token !== rejected && access.until - RENEW_BEFORE_MS > now()) return access.token;
      access = null;
      renewing ??= renew().finally(() => (renewing = null));
      return renewing;
    },

    /**
     * Olvida el permiso en este dispositivo. No se le avisa a Google: quitarlo allá desconectaría
     * también a los demás dispositivos del usuario.
     */
    async forget() {
      generation++;
      access = null;
      await vault.clear();
    },
  };
}
