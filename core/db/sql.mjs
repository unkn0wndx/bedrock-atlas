// Utilidades de SQL sin dependencias de plataforma.
//
// `db` es cualquier conexión con la forma de DatabaseSync de node:sqlite:
// `exec(sql)` y `prepare(sql)` → `{ run, get, all }`.

let savepointCounter = 0;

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
      throw new Error('transaction() no acepta funciones asíncronas');
    }
    db.exec(`RELEASE ${name}`);
    return result;
  } catch (error) {
    db.exec(`ROLLBACK TO ${name}`);
    db.exec(`RELEASE ${name}`);
    throw error;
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
