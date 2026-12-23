import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { readableDbError, sqliteErrorCode, transaction } from './sql.mjs';

function smallDb() {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE t (a BLOB); PRAGMA max_page_count = 20');
  return db;
}
const fill = (db) => {
  const insert = db.prepare('INSERT INTO t VALUES (zeroblob(20000))');
  for (let i = 0; i < 50; i++) insert.run();
};

test('con el disco lleno se ve el error de verdad, no el de deshacer', () => {
  const db = smallDb();
  // Anidada: las dos transacciones pierden su savepoint cuando SQLite deshace todo.
  assert.throws(
    () => transaction(db, () => transaction(db, () => fill(db))),
    (error) => {
      assert.match(error.message, /No queda espacio/);
      assert.equal(sqliteErrorCode(error.cause), 13);
      assert.match(error.cause.message, /full/);
      return true;
    },
  );
  assert.equal(db.prepare('SELECT count(*) AS n FROM t').get().n, 0, 'no quedó nada a medias');
  // La conexión sigue sirviendo.
  transaction(db, () => db.prepare('INSERT INTO t VALUES (1)').run());
  assert.equal(db.prepare('SELECT count(*) AS n FROM t').get().n, 1);
  db.close();
});

test('un error cualquiera pasa tal cual y deshace solo lo suyo', () => {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE t (a INTEGER UNIQUE)');
  const add = (a) => db.prepare('INSERT INTO t VALUES (?)').run(a);
  transaction(db, () => {
    add(1);
    const own = new Error('falla propia');
    assert.throws(() => transaction(db, () => { add(2); throw own; }), (error) => error === own);
    assert.throws(() => transaction(db, () => add(1)), /UNIQUE/);
    add(3);
  });
  assert.deepEqual(db.prepare('SELECT a FROM t ORDER BY a').all().map((r) => r.a), [1, 3]);
  db.close();
});

test('el código del error sale igual con node:sqlite y con sqlite-wasm', () => {
  assert.equal(sqliteErrorCode({ errcode: 13 }), 13);
  assert.equal(sqliteErrorCode({ resultCode: 13 }), 13);
  assert.equal(sqliteErrorCode({ errcode: 11 | (1 << 8) }), 11, 'sin la parte extendida');
  assert.equal(sqliteErrorCode(new Error('otra cosa')), null);
  assert.match(readableDbError({ errcode: 26 }).message, /dañado/);
  const plain = new Error('otra cosa');
  assert.equal(readableDbError(plain), plain);
});
