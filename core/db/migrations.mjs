// Migraciones del esquema de atlas.db. Sin dependencias de plataforma: reciben una
// conexión con la forma de DatabaseSync.
//
// Reglas:
// - Una migración publicada no se edita nunca. Para cambiar el esquema, agrega otra al final.
// - Cada migración corre en una transacción junto con el cambio de `schema_version`.
// - Antes de migrar una base con datos, la plataforma hace un respaldo "pre-migration".
// - Seeds y versiones son texto; no se guardan ids del motor (reglas 2 y 3 de AGENTS.md).

import { transaction } from './sql.mjs';
import { t } from '../i18n/index.mjs';

// Sube `meta.change_seq` cada vez que cambia algo del usuario. Sirve para el
// respaldo "cada vez que cambie algo": si el número cambió desde el último respaldo, toca otro.
const BUMP = "UPDATE meta SET value = CAST(value AS INTEGER) + 1 WHERE key = 'change_seq';";

function changeTriggers(table, updateColumns = null) {
  const of = updateColumns ? ` OF ${updateColumns.join(', ')}` : '';
  return `
CREATE TRIGGER ${table}_changed_ai AFTER INSERT ON ${table} BEGIN ${BUMP} END;
CREATE TRIGGER ${table}_changed_au AFTER UPDATE${of} ON ${table} BEGIN ${BUMP} END;
CREATE TRIGGER ${table}_changed_ad AFTER DELETE ON ${table} BEGIN ${BUMP} END;`;
}

const DIM_CHECK = "CHECK (dim IN ('overworld', 'nether', 'end'))";
const TOKENIZE = "tokenize = 'unicode61 remove_diacritics 2'";

const V1 = `
CREATE TABLE meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
INSERT INTO meta (key, value) VALUES ('change_seq', '0');

CREATE TABLE world (
  id             TEXT PRIMARY KEY,
  name           TEXT NOT NULL,
  seed           TEXT NOT NULL,
  platform       TEXT NOT NULL CHECK (platform IN ('pc', 'xbox', 'otro')),
  game_version   TEXT,
  gen_version    TEXT NOT NULL,
  source_folder  TEXT,
  is_custom_map  INTEGER NOT NULL DEFAULT 0 CHECK (is_custom_map IN (0, 1)),
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL,
  last_opened_at TEXT
);
CREATE UNIQUE INDEX world_source_folder ON world (source_folder COLLATE NOCASE) WHERE source_folder IS NOT NULL;

CREATE TABLE structure_mark (
  seq         INTEGER PRIMARY KEY,
  world_id    TEXT NOT NULL REFERENCES world (id) ON DELETE CASCADE,
  dim         TEXT NOT NULL ${DIM_CHECK},
  type        TEXT NOT NULL,
  pred_x      INTEGER NOT NULL,
  pred_z      INTEGER NOT NULL,
  status      TEXT NOT NULL CHECK (status IN ('unchecked', 'found', 'completed', 'missing', 'moved')),
  real_x      INTEGER,
  real_y      INTEGER,
  real_z      INTEGER,
  note        TEXT,
  gen_version TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  UNIQUE (world_id, dim, type, pred_x, pred_z)
);

CREATE TABLE marker (
  seq        INTEGER PRIMARY KEY,
  id         TEXT NOT NULL UNIQUE,
  world_id   TEXT NOT NULL REFERENCES world (id) ON DELETE CASCADE,
  dim        TEXT NOT NULL ${DIM_CHECK},
  category   TEXT NOT NULL CHECK (category IN ('base', 'storage', 'portal', 'farm', 'other')),
  name       TEXT NOT NULL,
  x          INTEGER NOT NULL,
  y          INTEGER,
  z          INTEGER NOT NULL,
  color      TEXT,
  icon       TEXT,
  note       TEXT,
  contents   TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX marker_world ON marker (world_id, dim);

CREATE TABLE snapshot (
  id          TEXT PRIMARY KEY,
  world_id    TEXT NOT NULL REFERENCES world (id) ON DELETE CASCADE,
  dim         TEXT NOT NULL ${DIM_CHECK},
  gen_version TEXT NOT NULL,
  x0          INTEGER NOT NULL,
  z0          INTEGER NOT NULL,
  x1          INTEGER NOT NULL,
  z1          INTEGER NOT NULL,
  scale       REAL NOT NULL,
  png         BLOB NOT NULL,
  created_at  TEXT NOT NULL
);
CREATE INDEX snapshot_world ON snapshot (world_id, created_at);

CREATE TABLE setting (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Búsqueda. Contenido externo: el texto vive en marker / structure_mark y aquí solo el índice.
-- Las tablas tienen INTEGER PRIMARY KEY (seq) para que el rowid no cambie con un VACUUM.
CREATE VIRTUAL TABLE marker_fts USING fts5 (name, note, contents, content = 'marker', content_rowid = 'seq', ${TOKENIZE});
CREATE TRIGGER marker_fts_ai AFTER INSERT ON marker BEGIN
  INSERT INTO marker_fts (rowid, name, note, contents) VALUES (new.seq, new.name, new.note, new.contents);
END;
CREATE TRIGGER marker_fts_ad AFTER DELETE ON marker BEGIN
  INSERT INTO marker_fts (marker_fts, rowid, name, note, contents) VALUES ('delete', old.seq, old.name, old.note, old.contents);
END;
CREATE TRIGGER marker_fts_au AFTER UPDATE OF name, note, contents ON marker BEGIN
  INSERT INTO marker_fts (marker_fts, rowid, name, note, contents) VALUES ('delete', old.seq, old.name, old.note, old.contents);
  INSERT INTO marker_fts (rowid, name, note, contents) VALUES (new.seq, new.name, new.note, new.contents);
END;

CREATE VIRTUAL TABLE mark_fts USING fts5 (note, content = 'structure_mark', content_rowid = 'seq', ${TOKENIZE});
CREATE TRIGGER mark_fts_ai AFTER INSERT ON structure_mark BEGIN
  INSERT INTO mark_fts (rowid, note) VALUES (new.seq, new.note);
END;
CREATE TRIGGER mark_fts_ad AFTER DELETE ON structure_mark BEGIN
  INSERT INTO mark_fts (mark_fts, rowid, note) VALUES ('delete', old.seq, old.note);
END;
CREATE TRIGGER mark_fts_au AFTER UPDATE OF note ON structure_mark BEGIN
  INSERT INTO mark_fts (mark_fts, rowid, note) VALUES ('delete', old.seq, old.note);
  INSERT INTO mark_fts (rowid, note) VALUES (new.seq, new.note);
END;

-- Abrir un mundo (last_opened_at) no cuenta como cambio.
${changeTriggers('world', ['name', 'seed', 'platform', 'game_version', 'gen_version', 'source_folder', 'is_custom_map'])}
${changeTriggers('structure_mark')}
${changeTriggers('marker')}
${changeTriggers('snapshot')}
${changeTriggers('setting')}
`;

// Sincronización por carpeta (ADR 0009).
// - world_alias: otros ids con los que otro dispositivo conoce a un mundo de esta base
//   (el mismo mundo agregado por separado en dos dispositivos). Se borran con el mundo.
// - deleted_*: lápidas. Qué se borró y cuándo, para que el borrado viaje a los otros
//   dispositivos. No dependen del mundo (sin llave foránea): si un mundo borrado vuelve
//   porque otro dispositivo lo editó después, sus lápidas siguen sirviendo.
// Ninguna de estas tablas sube change_seq: los borrados ya lo suben al borrar la fila.
const V2 = `
CREATE TABLE world_alias (
  alias    TEXT PRIMARY KEY,
  world_id TEXT NOT NULL REFERENCES world (id) ON DELETE CASCADE
);
CREATE INDEX world_alias_world ON world_alias (world_id);

CREATE TABLE deleted_world (
  id         TEXT PRIMARY KEY,
  deleted_at TEXT NOT NULL
);

CREATE TABLE deleted_marker (
  id         TEXT PRIMARY KEY,
  deleted_at TEXT NOT NULL
);

CREATE TABLE deleted_mark (
  world_id   TEXT NOT NULL,
  dim        TEXT NOT NULL ${DIM_CHECK},
  type       TEXT NOT NULL,
  pred_x     INTEGER NOT NULL,
  pred_z     INTEGER NOT NULL,
  deleted_at TEXT NOT NULL,
  PRIMARY KEY (world_id, dim, type, pred_x, pred_z)
);
`;

// Más plataformas (PlayStation, Switch, teléfono). La columna original solo aceptaba tres, y
// rehacer la tabla borraría en cascada marcas y marcadores: se cambia solo la columna. La lista
// de plataformas ya no vive en la base (la revisa PLATFORMS del contrato), así que agregar otra
// no pide migración. El trigger nombra la columna: hay que quitarlo antes y volver a ponerlo.
const V3 = `
DROP TRIGGER world_changed_au;
ALTER TABLE world ADD COLUMN platform_v3 TEXT NOT NULL DEFAULT 'otro';
UPDATE world SET platform_v3 = platform;
ALTER TABLE world DROP COLUMN platform;
ALTER TABLE world RENAME COLUMN platform_v3 TO platform;
CREATE TRIGGER world_changed_au AFTER UPDATE OF name, seed, platform, game_version, gen_version, source_folder, is_custom_map ON world BEGIN ${BUMP} END;
`;

// Lo que le faltaba a la sincronización (ADR 0014). En lo que ya existe quedan vacías, igual que
// en lo que llega de una versión que no las manda.
// - deleted_marker.world_id: de qué mundo era el marcador borrado.
// - world.platform_at: cuándo se cambió la plataforma (null si nunca se cambió).
const V4 = `
ALTER TABLE deleted_marker ADD COLUMN world_id TEXT;
ALTER TABLE world ADD COLUMN platform_at TEXT;
`;

// El mapa real de cada mundo (ADR 0031): solo la referencia, en JSON (WorldRealMap del contrato). Los datos
// van en archivos aparte. real_map_at: cuándo se ligó o se quitó (null si nunca tuvo uno).
const V5 = `
DROP TRIGGER world_changed_au;
ALTER TABLE world ADD COLUMN real_map TEXT;
ALTER TABLE world ADD COLUMN real_map_at TEXT;
CREATE TRIGGER world_changed_au AFTER UPDATE OF name, seed, platform, game_version, gen_version, source_folder, is_custom_map, real_map ON world BEGIN ${BUMP} END;
`;

// Las fotos de los marcadores (ADR 0036): la lista de cada uno, en JSON (MarkerPhoto del contrato). Las imágenes
// van en archivos aparte. photos_at: cuándo se cambió la lista (null si nunca tuvo).
const V6 = `
ALTER TABLE marker ADD COLUMN photos TEXT;
ALTER TABLE marker ADD COLUMN photos_at TEXT;
`;

// Las estructuras que agrega el usuario porque el mapa no las predice, que son marcas con added = 1, y lo que
// oculta (ADR 0037). La columna del estado solo aceptaba cinco: se cambia como la plataforma en V3, y la lista
// ya no vive en la base (la revisa STRUCTURE_STATUS del contrato). Pasar los estados no cuenta como un cambio.
const V7 = `
DROP TRIGGER structure_mark_changed_au;
ALTER TABLE structure_mark ADD COLUMN status_v7 TEXT NOT NULL DEFAULT 'unchecked';
UPDATE structure_mark SET status_v7 = status;
ALTER TABLE structure_mark DROP COLUMN status;
ALTER TABLE structure_mark RENAME COLUMN status_v7 TO status;
ALTER TABLE structure_mark ADD COLUMN added INTEGER NOT NULL DEFAULT 0 CHECK (added IN (0, 1));
CREATE TRIGGER structure_mark_changed_au AFTER UPDATE ON structure_mark BEGIN ${BUMP} END;
ALTER TABLE marker ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0 CHECK (hidden IN (0, 1));
`;

// El área de los marcadores que son una zona (ADR 0038), en JSON (MarkerArea del contrato). `null`, en JSON, es que
// no tiene; NULL es que no se sabe: así quedan los de antes, que pudieron llegar de un dispositivo que sí la conoce.
const V8 = `
ALTER TABLE marker ADD COLUMN area TEXT;
`;

// "Movida" ya no es un estado (ADR 0041): las que lo tenían se encontraron, y su lugar sigue en real_x y real_z. Las
// fotos de una estructura van como las de un marcador (V6, ADR 0042). Pasar los estados no cuenta como un cambio.
const V9 = `
DROP TRIGGER structure_mark_changed_au;
UPDATE structure_mark SET status = 'found' WHERE status = 'moved';
ALTER TABLE structure_mark ADD COLUMN photos TEXT;
ALTER TABLE structure_mark ADD COLUMN photos_at TEXT;
CREATE TRIGGER structure_mark_changed_au AFTER UPDATE ON structure_mark BEGIN ${BUMP} END;
`;

/**
 * @typedef {{ version: number, name: string, up: (db: any) => void }} Migration
 * @type {readonly Migration[]}
 */
export const MIGRATIONS = Object.freeze([
  { version: 1, name: 'Esquema inicial', up: (db) => db.exec(V1) },
  { version: 2, name: 'Sincronización: lápidas y alias de mundos', up: (db) => db.exec(V2) },
  { version: 3, name: 'Más plataformas', up: (db) => db.exec(V3) },
  { version: 4, name: 'Sincronización: el mundo de lo borrado y la fecha de la plataforma', up: (db) => db.exec(V4) },
  { version: 5, name: 'El mapa real de cada mundo', up: (db) => db.exec(V5) },
  { version: 6, name: 'Fotos en los marcadores', up: (db) => db.exec(V6) },
  { version: 7, name: 'Estructuras agregadas y lo oculto', up: (db) => db.exec(V7) },
  { version: 8, name: 'Zonas: marcadores con área', up: (db) => db.exec(V8) },
  { version: 9, name: 'Movida deja de ser un estado, y fotos en las estructuras', up: (db) => db.exec(V9) },
]);

export const LATEST_SCHEMA_VERSION = MIGRATIONS[MIGRATIONS.length - 1].version;

/** Versión del esquema de una base. 0 si está vacía (sin tabla meta). */
export function getSchemaVersion(db) {
  const hasMeta = db.prepare("SELECT 1 AS ok FROM sqlite_master WHERE type = 'table' AND name = 'meta'").get();
  if (!hasMeta) return 0;
  const row = db.prepare("SELECT value FROM meta WHERE key = 'schema_version'").get();
  return row ? Number(row.value) : 0;
}

/**
 * Lleva la base a la última versión del esquema.
 * @param {any} db
 * @param {readonly Migration[]} [migrations]
 * @returns {{ from: number, to: number, applied: number[] }}
 */
export function migrate(db, migrations = MIGRATIONS) {
  const latest = migrations.length ? migrations[migrations.length - 1].version : 0;
  const from = getSchemaVersion(db);
  if (from > latest) {
    throw new Error(
      t('La base de datos es de una versión más nueva de la app (esquema {from}; esta versión llega hasta el {latest}). Actualiza la app.', { from, latest }),
    );
  }
  const applied = [];
  for (const migration of migrations) {
    if (migration.version <= from) continue;
    const done = transaction(db, () => {
      // Otro proceso pudo aplicarla mientras tanto: repetirla dejaría la base sin poder abrirse.
      if (getSchemaVersion(db) >= migration.version) return false;
      migration.up(db);
      db.prepare(
        "INSERT INTO meta (key, value) VALUES ('schema_version', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
      ).run(String(migration.version));
      return true;
    });
    if (done) applied.push(migration.version);
  }
  return { from, to: Math.max(from, latest), applied };
}
