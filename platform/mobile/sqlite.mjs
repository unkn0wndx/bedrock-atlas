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
/** atlas.db, su diario, las copias de seguridad (hasta 10, más la que se está haciendo) y archivos temporales. */
const POOL_CAPACITY = 20;

/**
 * Copias internas de seguridad y cuántas se guardan de cada tipo (las más viejas se borran):
 * - pre-migration: antes de actualizar el esquema de la base.
 * - pre-gen-change: antes de cambiar la generación de un mundo (a mano o porque llegó de otro dispositivo).
 * - pre-sync: antes de aplicar el borrado de un mundo que llegó de otro dispositivo (ADR 0009).
 * - pre-delete: antes de borrar un mundo desde este teléfono (ADR 0015).
 */
export const SAFETY_KEEP = Object.freeze({ 'pre-migration': 1, 'pre-gen-change': 3, 'pre-sync': 3, 'pre-delete': 3 });
export const SAFETY_KINDS = /** @type {Array<keyof typeof SAFETY_KEEP>} */ (Object.keys(SAFETY_KEEP));

/**
 * Nombre de una copia dentro del almacenamiento: `/atlas-pre-sync-20261222T210500123Z.db`.
 * Sin fecha es el nombre de antes (una sola copia por tipo), que cuenta como la más vieja.
 * @param {string} kind
 * @param {string|null} [stamp]
 */
export const safetyFileName = (kind, stamp = null) => (stamp ? `/atlas-${kind}-${stamp}.db` : `/atlas-${kind}.db`);

/** Fecha para el nombre de una copia: 2026-12-22T21:05:00.123Z → 20261222T210500123Z (se ordena como texto). */
export const safetyStamp = (date) => date.toISOString().replace(/[-:.]/g, '');

const SAFETY_RE = /^\/atlas-(pre-[a-z-]+?)(?:-(\d{8}T\d{9}Z))?\.db$/;

/** Tipo y fecha de una copia a partir de su nombre, o null si no es una copia. */
export function parseSafetyFileName(name) {
  const m = typeof name === 'string' ? SAFETY_RE.exec(name) : null;
  if (!m || !SAFETY_KINDS.includes(/** @type {any} */ (m[1]))) return null;
  return { kind: m[1], stamp: m[2] ?? null };
}

/**
 * Copias de un tipo que sobran (las más viejas), para quedarse con `keep`.
 * @param {string[]} names nombres de los archivos del almacenamiento
 */
export function safetyCopiesToRemove(names, kind, keep) {
  const copies = names
    .map((name) => ({ name, info: parseSafetyFileName(name) }))
    .filter((c) => c.info?.kind === kind)
    .sort((a, b) => (a.info.stamp ?? '').localeCompare(b.info.stamp ?? ''));
  return copies.slice(0, Math.max(0, copies.length - keep)).map((c) => c.name);
}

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
 * @returns {Promise<{ conn: ReturnType<typeof wrapDatabase>, safetyCopy: (kind: string) => Promise<void>, listSafetyCopies: () => Array<{ name: string, kind: string, stamp: string|null }>, pool: any, location: string }>}
 */
export async function openPersistentDatabase(sqlite3, { fileName = DB_FILE, directory = POOL_DIRECTORY, now = () => new Date() } = {}) {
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

  /**
   * Copia la base tal como está a `atlas-<tipo>-<fecha>.db` dentro del mismo almacenamiento y
   * borra las más viejas de ese tipo (SAFETY_KEEP). Si falla, lanza: quien la pidió no sigue.
   */
  async function safetyCopy(kind) {
    if (!SAFETY_KINDS.includes(/** @type {any} */ (kind))) throw new Error(`Copia de seguridad desconocida: "${kind}"`);
    let bytes;
    try {
      bytes = sqlite3.capi.sqlite3_js_db_export(conn.raw.pointer);
      const names = new Set(pool.getFileNames());
      let at = now().getTime();
      while (names.has(safetyFileName(kind, safetyStamp(new Date(at))))) at++;
      await pool.importDb(safetyFileName(kind, safetyStamp(new Date(at))), bytes);
    } catch (error) {
      throw new Error(`No se pudo hacer la copia de seguridad interna: ${error?.message ?? error}`);
    }
    for (const name of safetyCopiesToRemove(pool.getFileNames(), kind, SAFETY_KEEP[kind])) {
      try {
        pool.unlink(name);
      } catch {
        // se vuelve a intentar con la próxima copia
      }
    }
  }

  /** Las copias que hay, de la más nueva a la más vieja (para recuperarlas, ver docs/android.md). */
  function listSafetyCopies() {
    return pool
      .getFileNames()
      .map((name) => ({ name, ...parseSafetyFileName(name) }))
      .filter((c) => c.kind)
      .sort((a, b) => (b.stamp ?? '').localeCompare(a.stamp ?? ''));
  }

  return { conn, safetyCopy, listSafetyCopies, pool, location: `OPFS/${directory}${fileName}` };
}
