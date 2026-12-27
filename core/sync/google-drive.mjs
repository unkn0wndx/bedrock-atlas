// La carpeta oculta de la app en el Google Drive del usuario (ADR 0019), con las mismas
// operaciones que la carpeta compartida (`FolderPort`, folder-port.mjs): así la sincronización no
// sabe si lee de una carpeta o de Google.
//
// Sin dependencias de plataforma: recibe `fetch` y de dónde sale el acceso. Cómo se pide el
// permiso es de cada plataforma (platform/desktop/google-auth.mjs, GoogleAccessPlugin.kt).
//
// La carpeta (`appDataFolder`) es del proyecto de Google de la app: el usuario no la ve en su
// Drive y otras apps tampoco. La app no puede ver nada más del Drive.

import { perLanguage, t } from '../i18n/index.mjs';

/** Lo que se guarda en el ajuste `syncFolder` cuando se sincroniza con Google en vez de una carpeta. */
export const GOOGLE_PLACE = 'google-drive:appDataFolder';
export const GOOGLE_LABEL = 'Google Drive';
/** El único permiso que pide la app: su propia carpeta oculta. */
export const GOOGLE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';

const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const SPACE = 'appDataFolder';
/** Cuánto se espera cada pedido a Google (ms). Un archivo grande trae su propio límite. */
export const GOOGLE_TIMEOUT_MS = 30_000;

/** ¿Este valor de `syncFolder` es Google, y no una carpeta? */
export const isGooglePlace = (value) => value === GOOGLE_PLACE;

/** Mensajes que ve el usuario. */
export const GOOGLE_MESSAGES = perLanguage(() => Object.freeze({
  NO_ACCESS: t('Bedrock Atlas ya no tiene permiso para usar tu Google Drive. Toca «Conectar con Google» otra vez en Ajustes.'),
  OFFLINE: t('No se pudo llegar a Google Drive. Revisa tu conexión: se vuelve a intentar solo.'),
  BUSY: t('Google Drive no está respondiendo bien. Se vuelve a intentar solo.'),
  FULL: t('Tu Google Drive está lleno. Libera espacio para que se guarden tus cambios.'),
  OFF: t('La sincronización con Google no está disponible por ahora. Mientras tanto, puedes usar una carpeta compartida.'),
  NOT_FOUND: t('El archivo ya no está en Google Drive.'),
}));

/** Un error de Google que ya trae un mensaje para el usuario (`friendly`). */
export function googleError(code, cause) {
  const error = /** @type {any} */ (new Error(GOOGLE_MESSAGES()[code] ?? GOOGLE_MESSAGES().BUSY, cause === undefined ? undefined : { cause }));
  error.code = code;
  error.friendly = true;
  return error;
}

/** El motivo que da Google en el cuerpo de un error ("storageQuotaExceeded", "accessNotConfigured"...). */
async function reasonOf(res) {
  try {
    const { error } = await res.json();
    return String(error?.errors?.[0]?.reason ?? error?.status ?? '');
  } catch {
    return '';
  }
}

async function errorFor(res) {
  if (res.status === 401) return googleError('NO_ACCESS');
  if (res.status === 404) return googleError('NOT_FOUND');
  if (res.status !== 403) return googleError('BUSY', new Error(`HTTP ${res.status}`));
  const reason = await reasonOf(res);
  if (/quotaexceeded/i.test(reason) && /storage/i.test(reason)) return googleError('FULL');
  if (/ratelimit|quota/i.test(reason)) return googleError('BUSY', new Error(reason));
  if (/accessNotConfigured|SERVICE_DISABLED/i.test(reason)) return googleError('OFF', new Error(reason));
  return googleError('NO_ACCESS', new Error(reason || 'HTTP 403'));
}

/**
 * @param {{
 *   getToken: (options?: { rejected?: string }) => Promise<string>,
 *   forget?: () => Promise<void>,
 *   fetch?: typeof globalThis.fetch,
 *   timeoutMs?: number,
 * }} options
 *   - getToken: un acceso que sirva, sin mostrar nada al usuario. `rejected` es el que Google acaba de
 *     no aceptar: hay que dar otro. Si ya no hay permiso, falla con `code` NO_ACCESS.
 *   - forget: olvida el acceso en este dispositivo.
 * @returns {import('./folder-port.mjs').FolderPort}
 */
export function createGoogleDrivePort({ getToken, forget = async () => {}, fetch = globalThis.fetch, timeoutMs = GOOGLE_TIMEOUT_MS }) {
  /** Hace un pedido con el acceso; si Google no lo acepta, prueba una vez con uno nuevo. */
  async function request(url, init = {}, limitMs = timeoutMs) {
    let token = await getToken();
    for (let attempt = 0; ; attempt++) {
      let res;
      try {
        res = await fetch(url, {
          ...init,
          headers: { ...init.headers, authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(limitMs),
        });
      } catch (error) {
        throw googleError('OFFLINE', error);
      }
      if (res.ok) return res;
      if (res.status === 401 && attempt === 0) {
        token = await getToken({ rejected: token });
        continue;
      }
      throw await errorFor(res);
    }
  }

  /** El cuerpo de una respuesta: si la conexión se corta a la mitad, es un error de conexión. */
  async function body(res, kind) {
    try {
      return await res[kind]();
    } catch (error) {
      throw googleError('OFFLINE', error);
    }
  }

  async function list() {
    const files = [];
    let pageToken = '';
    do {
      const query = new URLSearchParams({
        spaces: SPACE,
        q: 'trashed = false',
        orderBy: 'modifiedTime desc',
        pageSize: '1000',
        fields: 'nextPageToken,files(id,name,size,modifiedTime)',
        ...(pageToken ? { pageToken } : {}),
      });
      const page = await body(await request(`${API}?${query}`), 'json');
      for (const f of page.files ?? []) {
        files.push({ id: f.id, name: f.name, size: Number(f.size) || 0, lastModified: Date.parse(f.modifiedTime) || 0 });
      }
      pageToken = page.nextPageToken ?? '';
    } while (pageToken);
    return files;
  }

  const named = async (name) => (await list()).filter((f) => f.name === name);

  /** Lo borra del todo (la carpeta oculta no tiene papelera a la vista). Si ya no está, es lo mismo. */
  async function remove({ id }) {
    await request(`${API}/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch((error) => {
      if (error?.code !== 'NOT_FOUND') throw error;
    });
  }

  return {
    access: async () => {
      try {
        await getToken();
        return true;
      } catch (error) {
        if (error?.code === 'NO_ACCESS') return false;
        throw error;
      }
    },

    describe: async () => ({ name: GOOGLE_LABEL }),

    list,

    read: async (_place, name, id = null, { timeoutMs: limitMs } = {}) => {
      const fileId = id ?? (await named(name))[0]?.id;
      if (!fileId) throw googleError('NOT_FOUND');
      return body(await request(`${API}/${encodeURIComponent(fileId)}?alt=media`, {}, limitMs), 'text');
    },

    // Google cambia el contenido de una vez: los demás ven el archivo viejo o el nuevo, nunca a medias.
    write: async (_place, name, text, { timeoutMs: limitMs, isNew = false } = {}) => {
      const [current, ...copies] = isNew ? [] : await named(name); // buscarlo pide la lista completa
      let saved;
      if (current) {
        const url = `${UPLOAD}/${encodeURIComponent(current.id)}?uploadType=media&fields=id,size`;
        saved = await request(url, { method: 'PATCH', headers: { 'content-type': 'application/json; charset=UTF-8' }, body: text }, limitMs);
      } else {
        const boundary = `atlas-${globalThis.crypto.randomUUID()}`;
        const part = (content) => `--${boundary}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n${content}\r\n`;
        const init = {
          method: 'POST',
          headers: { 'content-type': `multipart/related; boundary=${boundary}` },
          body: `${part(JSON.stringify({ name, parents: [SPACE] }))}${part(text)}--${boundary}--`,
        };
        saved = await request(`${UPLOAD}?uploadType=multipart&fields=id,size`, init, limitMs);
      }
      // Dos escrituras a la vez pueden dejar dos archivos con el mismo nombre: queda el que se acaba de escribir.
      for (const copy of copies) await remove(copy).catch(() => {});
      const { size } = await body(saved, 'json');
      return { size: Number(size) || 0, mode: current ? 'replaced' : 'created' };
    },

    remove: (_place, file) => remove(file),

    forget: async () => {
      await forget();
    },
  };
}
