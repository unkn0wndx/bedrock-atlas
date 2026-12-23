import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { LATEST_SCHEMA_VERSION, MIGRATIONS, createRepositories, getSchemaVersion, migrate } from './index.mjs';

const tables = (db) =>
  db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '%fts_%' ORDER BY name")
    .all()
    .map((r) => r.name);

test('una base vacía queda en la última versión del esquema', () => {
  const db = new DatabaseSync(':memory:');
  assert.equal(getSchemaVersion(db), 0);
  assert.deepEqual(migrate(db), { from: 0, to: LATEST_SCHEMA_VERSION, applied: MIGRATIONS.map((m) => m.version) });
  assert.equal(getSchemaVersion(db), LATEST_SCHEMA_VERSION);
  for (const t of ['meta', 'world', 'structure_mark', 'marker', 'snapshot', 'setting', 'marker_fts', 'mark_fts', 'world_alias', 'deleted_world', 'deleted_marker', 'deleted_mark']) {
    assert.ok(tables(db).includes(t), `falta la tabla ${t}`);
  }
  // Correr otra vez no hace nada.
  assert.deepEqual(migrate(db).applied, []);
});

test('aplica solo las migraciones pendientes', () => {
  const db = new DatabaseSync(':memory:');
  migrate(db);
  const v = LATEST_SCHEMA_VERSION + 1;
  const next = [...MIGRATIONS, { version: v, name: 'prueba', up: (d) => d.exec('CREATE TABLE extra (a TEXT)') }];
  assert.deepEqual(migrate(db, next), { from: LATEST_SCHEMA_VERSION, to: v, applied: [v] });
  assert.equal(getSchemaVersion(db), v);
  assert.ok(tables(db).includes('extra'));
});

test('una migración que falla no deja cambios a medias', () => {
  const db = new DatabaseSync(':memory:');
  migrate(db);
  const broken = [
    ...MIGRATIONS,
    { version: LATEST_SCHEMA_VERSION + 1, name: 'rota', up: (d) => d.exec('CREATE TABLE extra (a TEXT); SELECT * FROM no_existe') },
  ];
  assert.throws(() => migrate(db, broken), /no_existe/);
  assert.equal(getSchemaVersion(db), LATEST_SCHEMA_VERSION);
  assert.ok(!tables(db).includes('extra'));
});

test('no abre una base de una versión más nueva de la app', () => {
  const db = new DatabaseSync(':memory:');
  migrate(db);
  db.prepare("UPDATE meta SET value = '99' WHERE key = 'schema_version'").run();
  assert.throws(() => migrate(db), /versión más nueva/);
});

test('el contador de cambios sube con lo que edita el usuario, no al abrir un mundo', () => {
  const db = new DatabaseSync(':memory:');
  migrate(db);
  const repos = createRepositories(db);
  assert.equal(repos.meta.changeSeq(), 0);
  const w = repos.worlds.add({ name: 'Mundo de prueba', seed: '4242', platform: 'pc', genVersion: '1.21.60' });
  const afterAdd = repos.meta.changeSeq();
  assert.ok(afterAdd > 0);
  repos.worlds.update(w.id, { lastOpenedAt: '2026-12-22T10:00:00.000Z' });
  assert.equal(repos.meta.changeSeq(), afterAdd);
  repos.settings.set({ theme: 'light' });
  assert.ok(repos.meta.changeSeq() > afterAdd);
});
