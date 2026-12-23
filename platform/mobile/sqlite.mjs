// SQLite en el teléfono: la versión oficial en WebAssembly (@sqlite.org/sqlite-wasm, trae FTS5),
// con la forma de DatabaseSync de node:sqlite que espera core/db (ver ADR 0010).
//
// - wrapDatabase(db): adapta una base `sqlite3.oo1.DB` a `exec(sql)` y `prepare(sql)` → `{ run, get, all }`.
// - openPersistentDatabase(sqlite3): abre atlas.db en el VFS "opfs-sahpool", que guarda en el
//   almacenamiento privado del origen (OPFS). Solo funciona dentro de un Web Worker.
//
// Sin Node ni DOM: corre igual en el Worker del teléfono y en las pruebas con Node (base en memoria).

export const DB_FILE = '/atlas.db';
/** Carpeta de OPFS donde el VFS guarda sus archivos. Cambiarla deja huérfanos los datos. */
export const POOL_DIRECTORY = '.bedrock-atlas';
/** atlas.db, su diario, dos copias de seguridad y archivos temporales. */
const POOL_CAPACITY = 10;

/** Copias internas de seguridad: una por tipo, la nueva reemplaza a la anterior. */
export const SAFETY_KINDS = /** @type {const} */ (['pre-migration', 'pre-gen-change']);

/** @param {string} kind */
export const safetyFileName = (kind) => `/atlas-${kind}.db`;

/**
 * Lo que acepta un parámetro de node:sqlite: número, texto, null, BigInt, bytes y booleanos
 * (las versiones nuevas de Node 24 los guardan como 1 y 0; las viejas los rechazan, así que
 * aquí se acepta lo más amplio). `undefined` lo rechazan todas; aquí igual, para que un error
 * se vea en las pruebas de las dos plataformas.
 */
function checkParam(value, index) {
  if (value === null || typeof value === 'number' || typeof value === 'string' || typeof value === 'bigint') return value;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (value instanceof Uint8Array) return value;
  throw new TypeError(`No se puede guardar el valor ${index + 1} de la consulta (${value === undefined ? 'undefined' : typeof value})`);
}

/**
 * Adapta una base `oo1.DB` de sqlite-wasm a la forma de DatabaseSync.
 * - `get()` devuelve la fila como objeto o `undefined`; `all()` una lista de objetos.
 * - `run()` devuelve `{ changes, lastInsertRowid }` como node:sqlite.
 * - Los enteros llegan como Number (BigInt solo si no caben), los BLOB como Uint8Array.
 * @param {any} db  `sqlite3.oo1.DB` abierta
 */
export function wrapDatabase(db) {
  const statements = new Set();

  function prepare(sql) {
    const stmt = db.prepare(sql);
    statements.add(stmt);
    const columns = stmt.columnCount;

    /** Corre la consulta con los parámetros y llama a `onRow` por cada fila. */
    function each(params, onRow) {
      try {
        if (params.length) stmt.bind(params.map(checkParam));
        while (stmt.step()) {
          if (onRow(columns ? stmt.get({}) : {}) === false) break;
        }
      } finally {
        stmt.reset(true);
      }
    }

    return {
      run(...params) {
        each(params, () => true);
        return { changes: db.changes(), lastInsertRowid: lastRowid(db) };
      },
      get(...params) {
        let row;
        each(params, (r) => {
          row = r;
          return false;
        });
        return row;
      },
      all(...params) {
        const rows = [];
        each(params, (r) => {
          rows.push(r);
        });
        return rows;
      },
      finalize() {
        if (statements.delete(stmt)) stmt.finalize();
      },
    };
  }

  return {
    exec(sql) {
      db.exec(sql);
    },
    prepare,
    get isOpen() {
      return db.isOpen();
    },
    close() {
      for (const stmt of statements) {
        try {
          stmt.finalize();
        } catch {
          // ya estaba cerrada
        }
      }
      statements.clear();
      db.close();
    },
    /** La base de sqlite-wasm, para lo que no es parte de DatabaseSync (exportar, por ejemplo). */
    raw: db,
  };
}

function lastRowid(db) {
  const id = db.selectValue('SELECT last_insert_rowid()');
  return typeof id === 'bigint' && id <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(id) : id;
}

/** Lo mismo que hace el escritorio al abrir: llaves foráneas (borrar un mundo borra sus marcas). */
export function configureConnection(conn) {
  conn.exec('PRAGMA foreign_keys = ON');
  // El VFS de OPFS no tiene memoria compartida: sin WAL. TRUNCATE evita crear y borrar el diario cada vez.
  conn.exec('PRAGMA journal_mode = TRUNCATE');
  conn.exec('PRAGMA synchronous = NORMAL');
}

/** Base en memoria con la misma forma (pruebas y respaldo si no hay OPFS). */
export function openMemoryDatabase(sqlite3) {
  const conn = wrapDatabase(new sqlite3.oo1.DB(':memory:', 'c'));
  conn.exec('PRAGMA foreign_keys = ON');
  return conn;
}

/**
 * Abre (o crea) atlas.db en OPFS con el VFS "opfs-sahpool". Tiene que correr en un Worker.
 * @param {any} sqlite3  módulo ya iniciado (`await sqlite3InitModule()`)
 * @returns {Promise<{ conn: ReturnType<typeof wrapDatabase>, safetyCopy: (kind: string) => Promise<void>, location: string }>}
 */
export async function openPersistentDatabase(sqlite3, { fileName = DB_FILE, directory = POOL_DIRECTORY } = {}) {
  if (typeof sqlite3.installOpfsSAHPoolVfs !== 'function') {
    throw new Error('Este teléfono no permite guardar la base de datos (falta OPFS en el WebView). Actualiza "Android System WebView" desde la Play Store.');
  }
  let pool;
  try {
    pool = await sqlite3.installOpfsSAHPoolVfs({ directory, initialCapacity: POOL_CAPACITY });
    await pool.reserveMinimumCapacity(POOL_CAPACITY);
  } catch (error) {
    throw new Error(`No se pudo abrir el almacenamiento de la app: ${error?.message ?? error}`);
  }
  const conn = wrapDatabase(new pool.OpfsSAHPoolDb(fileName));
  try {
    configureConnection(conn);
  } catch (error) {
    conn.close();
    throw error;
  }

  /** Copia la base tal como está a `atlas-<tipo>.db` dentro del mismo almacenamiento. */
  async function safetyCopy(kind) {
    if (!SAFETY_KINDS.includes(/** @type {any} */ (kind))) throw new Error(`Copia de seguridad desconocida: "${kind}"`);
    const bytes = sqlite3.capi.sqlite3_js_db_export(conn.raw.pointer);
    await pool.importDb(safetyFileName(kind), bytes);
  }

  return { conn, safetyCopy, location: `OPFS/${directory}${fileName}` };
}
