// Utilidades de SQL sin dependencias de plataforma.
//
// `db` es cualquier conexión con la forma de DatabaseSync de node:sqlite:
// `exec(sql)` y `prepare(sql)` → `{ run, get, all }`.

import { perLanguage, t } from '../i18n/index.mjs';

let savepointCounter = 0;

/** Códigos de SQLite que la app distingue (https://sqlite.org/rescode.html). */
export const SQLITE = Object.freeze({ PERM: 3, BUSY: 5, LOCKED: 6, IOERR: 10, CORRUPT: 11, FULL: 13, CANTOPEN: 14, NOTADB: 26 });

/** Mensajes para lo que el usuario puede entender y resolver. */
const MESSAGES = perLanguage(() => Object.freeze({
  [SQLITE.BUSY]: t('Otro programa está usando la base de datos de la app. Ciérralo y vuelve a intentarlo.'),
  [SQLITE.CORRUPT]: t('Una parte de tus datos está dañada y no se puede leer.'),
  [SQLITE.FULL]: t('No queda espacio para guardar. Libera espacio y vuelve a intentarlo: lo que ya tenías sigue igual.'),
  [SQLITE.NOTADB]: t('El archivo de tus datos está dañado y no se puede leer.'),
}));

/** Código de SQLite de un error (node:sqlite lo da en `errcode`; sqlite-wasm en `resultCode`), o null. */
export function sqliteErrorCode(error) {
  const code = error?.errcode ?? error?.resultCode;
  return Number.isInteger(code) ? code & 0xff : null; // sin la parte extendida
}

/**
 * El mismo error, pero con un mensaje en español si es de los que el usuario puede resolver.
 * El original queda en `cause`.
 */
export function readableDbError(error) {
  const message = MESSAGES()[sqliteErrorCode(error)];
  return message ? new Error(message, { cause: error }) : error;
}

/**
 * Corre `fn` dentro de una transacción. Usa SAVEPOINT para que se pueda anidar.
 * `fn` tiene que ser síncrona: node:sqlite es síncrono y una promesa dejaría la
 * transacción abierta.
 * @template T
 * @param {{ exec: (sql: string) => void }} db
 * @param {() => T} fn
 * @returns {T}
 */
export function transaction(db, fn) {
  const name = `atlas_sp_${++savepointCounter}`;
  db.exec(`SAVEPOINT ${name}`);
  try {
    const result = fn();
    if (result && typeof (/** @type {any} */ (result)).then === 'function') {
      throw new Error(t('transaction() no acepta funciones asíncronas'));
    }
    db.exec(`RELEASE ${name}`);
    return result;
  } catch (error) {
    undo(db, name);
    throw readableDbError(error);
  }
}

/**
 * Deshace un SAVEPOINT. Con algunos errores (el disco lleno, por ejemplo) SQLite ya deshizo la
 * transacción entera y el savepoint no existe: eso no debe tapar el error que lo causó.
 */
function undo(db, name) {
  try {
    db.exec(`ROLLBACK TO ${name}`);
    db.exec(`RELEASE ${name}`);
  } catch {
    // ya no hay nada que deshacer
  }
}

/**
 * Prepara cada consulta la primera vez que se usa y la reutiliza después.
 * Se prepara tarde a propósito: así un repositorio se puede crear sobre una base
 * con un esquema viejo (antes de migrar) sin fallar.
 * @param {{ prepare: (sql: string) => any }} db
 * @returns {(sql: string) => any}
 */
export function statementCache(db) {
  const cache = new Map();
  return (sql) => {
    let stmt = cache.get(sql);
    if (!stmt) {
      stmt = db.prepare(sql);
      cache.set(sql, stmt);
    }
    return stmt;
  };
}
