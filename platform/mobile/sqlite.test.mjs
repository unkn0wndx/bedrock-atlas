// El adaptador de sqlite-wasm se tiene que portar igual que node:sqlite (DatabaseSync),
// que es lo que usan core/db y el escritorio. Se prueba con la misma versión de sqlite-wasm
// que va en el teléfono, en memoria (en Node no hay OPFS).

import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { before, test } from 'node:test';
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { createRepositories, migrate, transaction } from '../../core/db/index.mjs';
import {
  SAFETY_KEEP,
  configureConnection,
  openMemoryDatabase,
  openPersistentDatabase,
  parseSafetyFileName,
  safetyCopiesToRemove,
  safetyFileName,
  safetyStamp,
  wrapDatabase,
} from './sqlite.mjs';

let sqlite3;
before(async () => {
  sqlite3 = await sqlite3InitModule({ print: () => {}, printErr: () => {} });
});

/** Las dos bases, con la misma tabla. */
function both() {
  const node = new DatabaseSync(':memory:');
  const wasm = openMemoryDatabase(sqlite3);
  for (const db of [node, wasm]) db.exec('CREATE TABLE t (id INTEGER PRIMARY KEY, name TEXT, score REAL, data BLOB)');
  return { node, wasm, close: () => (node.close(), wasm.close()) };
}

/** Filas como objetos simples (node:sqlite y sqlite-wasm las dan sin prototipo). */
const plain = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v, (_k, x) => (x instanceof Uint8Array ? [...x] : x))));

test('run, get y all devuelven lo mismo que node:sqlite', () => {
  const { node, wasm, close } = both();
  try {
    for (const db of [node, wasm]) {
      const insert = db.prepare('INSERT INTO t (name, score, data) VALUES (?, ?, ?)');
      assert.deepEqual(insert.run('uno', 1.5, Uint8Array.of(1, 2, 3)), { changes: 1, lastInsertRowid: 1 });
      assert.deepEqual(insert.run('dos', null, null), { changes: 1, lastInsertRowid: 2 });
    }
    const queries = [
      ['SELECT id, name, score, data FROM t WHERE id = ?', [1]],
      ['SELECT id, name, score, data FROM t WHERE id = ?', [99]],
      ['SELECT count(*) AS n FROM t', []],
      ['SELECT name FROM t ORDER BY id', []],
    ];
    for (const [sql, args] of queries) {
      assert.deepEqual(plain(wasm.prepare(sql).get(...args)), plain(node.prepare(sql).get(...args)), sql);
      assert.deepEqual(plain(wasm.prepare(sql).all(...args)), plain(node.prepare(sql).all(...args)), sql);
    }
    assert.equal(wasm.prepare('SELECT id FROM t WHERE id = ?').get(99), undefined);
    const blob = wasm.prepare('SELECT data FROM t WHERE id = 1').get().data;
    assert.ok(blob instanceof Uint8Array);
    assert.deepEqual([...blob], [1, 2, 3]);
    assert.deepEqual(wasm.prepare('UPDATE t SET name = ?').run('x'), { changes: 2, lastInsertRowid: 2 });
  } finally {
    close();
  }
});

test('una consulta preparada se puede usar muchas veces con otros parámetros', () => {
  const wasm = openMemoryDatabase(sqlite3);
  try {
    wasm.exec('CREATE TABLE t (a INTEGER)');
    const insert = wasm.prepare('INSERT INTO t (a) VALUES (?)');
    for (let i = 0; i < 5; i++) insert.run(i);
    const get = wasm.prepare('SELECT a FROM t WHERE a = ?');
    assert.equal(get.get(3).a, 3);
    assert.equal(get.get(4).a, 4);
    // Cortar a la mitad (get) no deja la consulta trabada para la siguiente vez.
    const all = wasm.prepare('SELECT a FROM t ORDER BY a');
    assert.equal(all.get().a, 0);
    assert.deepEqual(all.all().map((r) => r.a), [0, 1, 2, 3, 4]);
  } finally {
    wasm.close();
  }
});

test('acepta lo mismo que node:sqlite: undefined no, booleanos como 1 y 0', () => {
  const { node, wasm, close } = both();
  try {
    assert.throws(() => node.prepare('SELECT ? AS v').get(undefined));
    assert.throws(() => wasm.prepare('SELECT ? AS v').get(undefined), /No se puede guardar el valor 1/);
    // Los booleanos: las versiones nuevas de Node 24 los guardan como 1 y 0 y las viejas los
    // rechazan. El teléfono los acepta siempre, con el mismo resultado que las nuevas.
    for (const [value, stored] of [[true, 1], [false, 0]]) {
      assert.equal(wasm.prepare('SELECT ? AS v').get(value).v, stored);
      let fromNode;
      try {
        fromNode = node.prepare('SELECT ? AS v').get(value).v;
      } catch {
        continue; // este Node todavía no acepta booleanos
      }
      assert.equal(fromNode, stored);
    }
    assert.throws(() => wasm.prepare('SELEC nada'), /syntax error/);
  } finally {
    close();
  }
});

test('las transacciones de core/db (SAVEPOINT) se deshacen si algo falla', () => {
  const wasm = openMemoryDatabase(sqlite3);
  try {
    wasm.exec('CREATE TABLE t (a INTEGER UNIQUE)');
    transaction(wasm, () => wasm.prepare('INSERT INTO t VALUES (1)').run());
    assert.throws(() =>
      transaction(wasm, () => {
        wasm.prepare('INSERT INTO t VALUES (2)').run();
        wasm.prepare('INSERT INTO t VALUES (1)').run(); // repetido: falla
      }),
    );
    assert.deepEqual(wasm.prepare('SELECT a FROM t').all().map((r) => r.a), [1]);
  } finally {
    wasm.close();
  }
});

test('core/db funciona entero sobre sqlite-wasm, con la búsqueda FTS5 sin acentos', () => {
  const wasm = openMemoryDatabase(sqlite3);
  try {
    migrate(wasm);
    let n = 0;
    const repos = createRepositories(wasm, { now: () => new Date('2026-12-22T12:00:00Z'), newId: () => `id-${++n}` });
    const world = repos.worlds.add({ name: 'Isla', seed: '4242', platform: 'xbox', gameVersion: null, genVersion: '1.21.60' });
    repos.markers.create(world.id, { dim: 'overworld', category: 'storage', name: 'Bodega', x: 10, z: -4, contents: 'Diamantes y esmeraldas' });
    repos.marks.set(world.id, { dim: 'overworld', type: 'village', predX: 100, predZ: 200, status: 'found', note: 'Herrería con obsidiana', genVersion: '1.21.60' });

    const found = repos.search.query(world.id, 'diamante');
    assert.equal(found.length, 1);
    assert.equal(found[0].title, 'Bodega');
    assert.equal(repos.search.query(world.id, 'HERRERIA')[0].type, 'village');
    assert.equal(repos.worlds.get(world.id).stats.marks.found, 1);

    // Las llaves foráneas están activas: borrar el mundo borra lo suyo.
    repos.worlds.remove(world.id);
    assert.equal(wasm.prepare('SELECT count(*) AS n FROM marker').get().n, 0);
    assert.equal(wasm.prepare('SELECT count(*) AS n FROM structure_mark').get().n, 0);
  } finally {
    wasm.close();
  }
});

test('configureConnection deja las llaves foráneas activas y sin WAL', () => {
  const conn = wrapDatabase(new sqlite3.oo1.DB(':memory:', 'c'));
  try {
    configureConnection(conn);
    assert.equal(conn.prepare('PRAGMA foreign_keys').get().foreign_keys, 1);
    assert.notEqual(conn.prepare('PRAGMA journal_mode').get().journal_mode, 'wal');
  } finally {
    conn.close();
  }
});

test('close() cierra también las consultas preparadas', () => {
  const conn = openMemoryDatabase(sqlite3);
  conn.prepare('SELECT 1');
  conn.prepare('SELECT 2');
  conn.close();
  assert.equal(conn.isOpen, false);
});

test('sin OPFS (como en Node) avisa en español en vez de romperse', async () => {
  const fake = { ...sqlite3, installOpfsSAHPoolVfs: undefined };
  await assert.rejects(openPersistentDatabase(fake, { supported: true }), /no permite guardar la base de datos/);
  // Un WebView viejo sí trae la función, pero no los archivos que necesita.
  await assert.rejects(openPersistentDatabase({ ...sqlite3, installOpfsSAHPoolVfs: () => assert.fail('no se intenta') }), /Actualiza "Android System WebView"/);
});

/** Un almacenamiento de mentira con la forma del de opfs-sahpool; la base es la de verdad, en memoria. */
function fakePool(files = new Map()) {
  return {
    reserveMinimumCapacity: async () => 16,
    OpfsSAHPoolDb: class extends sqlite3.oo1.DB {
      constructor() {
        super(':memory:', 'c');
      }
    },
    importDb: async (name, bytes) => files.set(name, bytes),
    getFileNames: () => ['/atlas.db', ...files.keys()],
    unlink: (name) => files.delete(name),
  };
}
const busy = () => Object.assign(new Error('Access Handles cannot be created if there is another open Access Handle'), { name: 'NoModificationAllowedError' });

test('si el almacenamiento está ocupado vuelve a intentar, y nunca deja que se borre', async () => {
  const calls = [];
  const install = async (options) => {
    calls.push(options);
    if (calls.length < 3) throw busy();
    return fakePool();
  };
  const store = await openPersistentDatabase({ ...sqlite3, installOpfsSAHPoolVfs: install }, { supported: true, retryDelays: [0, 0, 0] });
  store.conn.close();
  assert.equal(calls.length, 3);
  for (const options of calls) {
    assert.equal(options.preserveOnInitFailure, true, 'sin esto, sqlite-wasm borra la carpeta con la base y sus copias');
    assert.equal(options.forceReinitIfPreviouslyFailed, true, 'sin esto, cada intento repite el primer error');
  }
});

test('si sigue ocupado dice qué hacer; con otro error, cuál fue', async () => {
  const open = (error) =>
    openPersistentDatabase({ ...sqlite3, installOpfsSAHPoolVfs: () => Promise.reject(error) }, { supported: true, retryDelays: [0] });
  await assert.rejects(open(busy()), /ya está abierta en otra ventana.*«Reintentar»/);
  await assert.rejects(open(new Error('disco lleno')), /No se pudo abrir el almacenamiento de la app: disco lleno/);
});

test('copias internas: el nombre lleva el tipo y la fecha, y se quedan las más nuevas de cada tipo', () => {
  assert.equal(safetyStamp(new Date('2026-12-22T21:05:00.123Z')), '20261222T210500123Z');
  assert.equal(safetyFileName('pre-sync', '20261222T210500123Z'), '/atlas-pre-sync-20261222T210500123Z.db');
  assert.deepEqual(parseSafetyFileName('/atlas-pre-gen-change-20261222T210500123Z.db'), { kind: 'pre-gen-change', stamp: '20261222T210500123Z' });
  assert.deepEqual(parseSafetyFileName('/atlas-pre-gen-change.db'), { kind: 'pre-gen-change', stamp: null }, 'el nombre de antes');
  for (const name of ['/atlas.db', '/atlas.db-journal', '/atlas-pre-otra.db', 'atlas-pre-sync.db']) assert.equal(parseSafetyFileName(name), null, name);

  const names = ['/atlas.db', '/atlas-pre-gen-change.db', ...[1, 2, 3, 4].map((m) => `/atlas-pre-sync-2026122${m}T210500000Z.db`)];
  const sync = (day) => `/atlas-pre-sync-202612${day}T210500000Z.db`;
  assert.deepEqual(safetyCopiesToRemove(names, 'pre-sync', 3, sync(24)), [sync(21)]);
  assert.deepEqual(safetyCopiesToRemove(names, 'pre-gen-change', 3, '/atlas-pre-gen-change.db'), []);
  const change = '/atlas-pre-gen-change-20261222T000000000Z.db';
  assert.deepEqual(safetyCopiesToRemove([...names, change], 'pre-gen-change', 1, change), ['/atlas-pre-gen-change.db']);

  // Con el reloj atrasado, la recién hecha parece la más vieja: no se borra, ni tampoco las que parecen del futuro.
  assert.deepEqual(safetyCopiesToRemove([...names, sync('01')], 'pre-sync', 3, sync('01')), []);
  assert.deepEqual(safetyCopiesToRemove([...names, sync('01'), sync('02')], 'pre-sync', 1, sync('02')), [sync('01')]);
  assert.equal(SAFETY_KEEP['pre-sync'], 3);
});

test('safetyCopy guarda la base en el almacenamiento y borra las copias que sobran', async () => {
  const files = new Map();
  const pool = fakePool(files);
  let t = Date.UTC(2026, 11, 22, 21, 5);
  const store = await openPersistentDatabase({ ...sqlite3, installOpfsSAHPoolVfs: async () => pool }, { now: () => new Date(t), supported: true });
  migrate(store.conn);
  store.conn.prepare("INSERT INTO world (id, name, seed, platform, gen_version, created_at, updated_at) VALUES ('w', 'Isla', '1', 'xbox', '1.21.60', 'x', 'x')").run();
  for (let i = 0; i < 5; i++) {
    await store.safetyCopy('pre-sync');
    t += 60_000;
  }
  await store.safetyCopy('pre-delete');
  t += 60_000;
  await store.safetyCopy('pre-gen-change');
  const listed = store.listSafetyCopies();
  assert.deepEqual(listed.map((c) => c.kind), ['pre-gen-change', 'pre-delete', 'pre-sync', 'pre-sync', 'pre-sync']);
  assert.equal(listed[2].stamp, '20261222T210900000Z', 'la más nueva primero');
  await assert.rejects(store.safetyCopy('otra'), /desconocida/);

  // La copia es la base completa: se puede abrir y tiene el mundo.
  const copy = new sqlite3.oo1.DB(':memory:', 'c');
  const bytes = files.get(listed[1].name);
  const p = sqlite3.wasm.allocFromTypedArray(bytes);
  sqlite3.capi.sqlite3_deserialize(copy.pointer, 'main', p, bytes.length, bytes.length, sqlite3.capi.SQLITE_DESERIALIZE_FREEONCLOSE);
  assert.equal(copy.selectValue('SELECT name FROM world'), 'Isla');
  copy.close();
  store.conn.close();
});

test('la base del teléfono espera a que el disco confirme cada cambio', () => {
  const db = openMemoryDatabase(sqlite3);
  configureConnection(db);
  assert.equal(Object.values(db.prepare('PRAGMA synchronous').get())[0], 2);
  db.close();
});
