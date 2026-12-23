// El adaptador de sqlite-wasm se tiene que portar igual que node:sqlite (DatabaseSync),
// que es lo que usan core/db y el escritorio. Se prueba con la misma versión de sqlite-wasm
// que va en el teléfono, en memoria (en Node no hay OPFS).

import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { before, test } from 'node:test';
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { createRepositories, migrate, transaction } from '../../core/db/index.mjs';
import { configureConnection, openMemoryDatabase, openPersistentDatabase, wrapDatabase } from './sqlite.mjs';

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
  await assert.rejects(openPersistentDatabase(fake), /no permite guardar la base de datos/);
});
