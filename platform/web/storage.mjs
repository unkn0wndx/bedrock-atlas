// El almacenamiento del navegador para la versión web (ADR 0028): qué se revisa antes de abrir los datos
// y qué se le dice al usuario cuando algo falla. Los datos viven en OPFS, igual que en el teléfono
// (platform/mobile/sqlite.mjs). Aquí no se borra nada.
//
// Sin DOM: se prueba con Node.

import { SQLITE, sqliteErrorCode } from '../../core/db/index.mjs';
import { t } from '../../core/i18n/index.mjs';

/** Una sola pestaña a la vez tiene los datos. El nombre no se cambia: dos versiones deben respetarse. */
export const DATA_LOCK = 'bedrock-atlas-datos';
/** `code` del error si los datos los tiene otra pestaña (lo lee la pantalla de App.jsx que lo dice). */
export const OTHER_TAB = 'OTHER_TAB';
/** Esperas (ms) si está tomado: al recargar, la página anterior tarda un momento en soltarlo. */
const LOCK_DELAYS = Object.freeze([150, 300, 600, 1200]);
/** Lo que se intenta escribir (bytes) para saber si queda espacio. */
const PROBE_SIZE = 1024 * 1024;
const PROBE_FILE = '.bedrock-atlas-prueba';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Toma el turno de los datos hasta que se cierre la pestaña. Se usa Web Locks y no solo el bloqueo de
 * los archivos porque cada navegador da un error distinto cuando ya están abiertos.
 * @param {LockManager|undefined} locks
 */
export function createDataLock(locks, { delays = LOCK_DELAYS } = {}) {
  let held = false;

  const attempt = () =>
    new Promise((resolve, reject) => {
      locks
        .request(DATA_LOCK, { ifAvailable: true }, (lock) => {
          resolve(lock !== null);
          return lock ? new Promise(() => {}) : undefined; // se suelta solo al cerrar la pestaña
        })
        .catch(reject);
    });

  return async function take() {
    if (!locks) return; // un navegador tan viejo tampoco deja guardar: eso lo dice assertStorage()
    for (let i = 0; !held; i++) {
      held = await attempt();
      if (held) return;
      if (i >= delays.length) {
        const error = new Error(t('Bedrock Atlas ya está abierta en otra pestaña o ventana. Para no mezclar tus datos, solo se usa en una a la vez: cierra la otra y toca «Reintentar».'));
        throw Object.assign(error, { code: OTHER_TAB });
      }
      await wait(delays[i]);
    }
  };
}

/** Prueba con un archivo propio y lo quita. @param {(access: any) => void} [use] */
async function withProbeFile(storage, use = () => {}) {
  const root = await storage.getDirectory();
  const name = `${PROBE_FILE}-${globalThis.crypto.randomUUID()}`;
  const file = await root.getFileHandle(name, { create: true });
  try {
    const access = await file.createSyncAccessHandle();
    try {
      use(access);
    } finally {
      access.close();
    }
  } finally {
    await root.removeEntry(name).catch(() => {});
  }
}

/**
 * ¿Queda espacio? Se escribe de verdad: `storage.estimate()` no dice la cuota real en todos los navegadores.
 * @param {{ getDirectory?: () => Promise<any> }} storage
 */
export async function hasSpace(storage) {
  let fits = true;
  try {
    await withProbeFile(storage, (access) => {
      fits = access.write(new Uint8Array(PROBE_SIZE), { at: 0 }) === PROBE_SIZE;
    });
  } catch (error) {
    return !isQuota(error);
  }
  return fits;
}

/**
 * ¿Deja guardar este navegador? Se prueba de verdad, con un archivo propio: en una ventana privada las
 * funciones existen pero fallan al usarlas.
 * @param {{ getDirectory?: () => Promise<any> }|undefined} storage  navigator.storage
 */
export async function assertStorage(storage) {
  try {
    await withProbeFile(storage);
  } catch (error) {
    if (isQuota(error)) throw noSpaceToOpenError(error);
    throw new Error(
      t('Este navegador no deja guardar tus datos aquí. Si es una ventana privada, abre la página en una normal. Si no, actualiza el navegador: en el iPhone hace falta iOS 16.4 o más nuevo.'),
      { cause: error },
    );
  }
}

const isQuota = (error) => error?.name === 'QuotaExceededError';
const noSpaceError = (cause) =>
  new Error(t('No queda espacio para guardar, así que esto no se guardó. Libera espacio en el dispositivo y vuelve a intentarlo: lo que ya tenías sigue igual.'), { cause });

/** Al abrir (o al leer) nadie estaba guardando nada. */
const noSpaceToOpenError = (cause) =>
  new Error(t('El dispositivo no tiene espacio, y la app necesita un poco para abrir tus datos. No se borró nada: libera espacio y toca «Reintentar».'), { cause });

/** Las causas de un error, de la de afuera a la de adentro. */
function* causes(error) {
  for (let e = error, i = 0; e && i < 5; e = e.cause, i++) yield e;
}

/** Lo que se puede repetir sin miedo a hacerlo dos veces. */
const ONLY_READS = /\.(list|get|status|query|read|info|previewImport|index|tile)$/;

/**
 * Una llamada falló. Si fue el almacenamiento (falta espacio, o el sistema cerró los archivos mientras la
 * app estaba en segundo plano), se vuelve a abrir: lo que solo lee se repite, y lo que guarda se avisa,
 * porque repetirlo podría hacerlo dos veces. Los demás errores pasan tal cual.
 * @param {() => Promise<boolean>} spaceLeft  hasSpace()
 */
export function createStorageRescue(spaceLeft) {
  return async function rescue(error, { method, reopen, retry }) {
    const list = [...causes(error)];
    const codes = list.map(sqliteErrorCode);
    // SQLite lo dice con IOERR (sqlite-patch.mjs); InvalidStateError es de lo que lee los archivos sin SQLite.
    const closed = codes.includes(SQLITE.IOERR) || codes.includes(SQLITE.CANTOPEN) || list.some((e) => e?.name === 'InvalidStateError');
    const full = list.some(isQuota) || codes.includes(SQLITE.FULL);
    if (!full && !closed) throw error;
    const onlyReads = ONLY_READS.test(method);

    const noSpace = full || !(await spaceLeft());
    try {
      await reopen();
    } catch (cause) {
      if (noSpace) throw onlyReads ? noSpaceToOpenError(cause) : noSpaceError(cause);
      throw new Error(t('El navegador cerró el acceso a tus datos y no se pudieron volver a abrir. No se borró nada: cierra Bedrock Atlas por completo y ábrela otra vez.'), { cause });
    }
    if (onlyReads) return retry();
    if (noSpace) throw noSpaceError(error);
    throw new Error(t('El navegador cerró un momento el acceso a tus datos y esto quizá no se guardó. Ya se abrieron otra vez: revisa y vuelve a intentarlo.'), { cause: error });
  };
}
