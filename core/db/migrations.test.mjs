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

test('no repite una migración que otro proceso aplicó mientras tanto', () => {
  const db = new DatabaseSync(':memory:');
  migrate(db);
  const v = LATEST_SCHEMA_VERSION;
  const next = [
    ...MIGRATIONS,
    { version: v + 1, name: 'una', up: (d) => d.exec('ALTER TABLE world ADD COLUMN extra TEXT') },
    { version: v + 2, name: 'otra', up: (d) => d.exec('ALTER TABLE marker ADD COLUMN extra TEXT') },
  ];
  let raced = false;
  const late = {
    prepare: (sql) => db.prepare(sql),
    exec(sql) {
      if (!raced) {
        raced = true;
        migrate(db, next); // el otro proceso termina justo antes de la primera transacción
      }
      return db.exec(sql);
    },
  };
  assert.deepEqual(migrate(late, next).applied, []);
  assert.equal(getSchemaVersion(db), v + 2);
  assert.deepEqual(migrate(db, next).applied, [], 'la base sigue abriendo');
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

test('la migración 3 acepta más plataformas sin perder marcas, marcadores ni alias', () => {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  migrate(db, MIGRATIONS.filter((m) => m.version <= 2));
  db.exec(`
    INSERT INTO world (id, name, seed, platform, gen_version, source_folder, created_at, updated_at) VALUES
      ('a', 'Isla', '-1835621934', 'xbox', '1.21.60', NULL, 't0', 't0'),
      ('b', 'Casa', '4242', 'pc', '26.60', 'C:\\Mundos\\b', 't0', 't0');
    INSERT INTO structure_mark (world_id, dim, type, pred_x, pred_z, status, note, gen_version, updated_at) VALUES ('a', 'overworld', 'village', 8, 8, 'found', 'con herrero', '1.21.60', 't0');
    INSERT INTO marker (id, world_id, dim, category, name, x, z, created_at, updated_at) VALUES ('m', 'a', 'overworld', 'base', 'Base', 1, 2, 't0', 't0');
    INSERT INTO world_alias (alias, world_id) VALUES ('viejo', 'a');
  `);
  const seq = createRepositories(db).meta.changeSeq();

  assert.deepEqual(migrate(db, MIGRATIONS.filter((m) => m.version <= 3)).applied, [3]);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  migrate(db); // los repositorios usan el esquema más nuevo

  const repos = createRepositories(db);
  assert.equal(repos.meta.changeSeq(), seq); // migrar no cuenta como un cambio del usuario
  assert.deepEqual(repos.worlds.list().map((w) => [w.id, w.platform]).sort(), [['a', 'xbox'], ['b', 'pc']]);
  assert.equal(repos.marks.list('a', 'overworld')[0].note, 'con herrero');
  assert.equal(repos.markers.list('a').length, 1);
  assert.deepEqual(repos.worlds.aliases('a'), ['viejo']);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);

  assert.equal(repos.worlds.update('a', { platform: 'playstation' }).platform, 'playstation');
  assert.ok(repos.meta.changeSeq() > seq); // el trigger sigue mirando la plataforma
  assert.throws(() => repos.worlds.update('a', { platform: 'atari' }), /Plataforma/);
  assert.throws(() => repos.worlds.add({ name: 'x', seed: '1', platform: 'pc', genVersion: '26.60', sourceFolder: 'c:\\mundos\\B' }), /ya está/);
  repos.worlds.remove('a');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM marker').get().n, 0); // el borrado en cascada sigue
});

test('la migración 4 conserva las lápidas de antes, que no dicen de qué mundo eran', () => {
  const db = new DatabaseSync(':memory:');
  migrate(db, MIGRATIONS.filter((m) => m.version <= 3));
  db.exec(`
    INSERT INTO world (id, name, seed, platform, gen_version, created_at, updated_at) VALUES ('a', 'Isla', '4242', 'switch', '26.60', 't0', 't0');
    INSERT INTO deleted_marker (id, deleted_at) VALUES ('m', '2026-12-22T12:00:00.000Z');
  `);
  const seq = db.prepare("SELECT value FROM meta WHERE key = 'change_seq'").get()?.value;
  assert.deepEqual(migrate(db, MIGRATIONS.filter((m) => m.version <= 4)).applied, [4]);
  const repos = createRepositories(db);
  assert.equal(String(repos.meta.changeSeq()), String(seq ?? 0));
  migrate(db); // los repositorios leen el esquema de hoy
  const state = repos.sync.exportState();
  assert.deepEqual(state.deleted.markers, [{ id: 'm', deletedAt: '2026-12-22T12:00:00.000Z', worldId: null }]);
  assert.deepEqual(state.worlds.map((w) => [w.platform, w.platformAt]), [['switch', null]]);
});

test('la migración 5 deja los mundos sin mapa real, y ligar uno cuenta para el próximo respaldo', () => {
  const db = new DatabaseSync(':memory:');
  migrate(db, MIGRATIONS.filter((m) => m.version <= 4));
  db.exec("INSERT INTO world (id, name, seed, platform, gen_version, created_at, updated_at) VALUES ('a', 'Isla', '4242', 'xbox', '26.60', 't0', 't0')");
  const seq = createRepositories(db).meta.changeSeq();
  assert.deepEqual(migrate(db, MIGRATIONS.filter((m) => m.version <= 5)).applied, [5]);
  const repos = createRepositories(db);
  assert.equal(repos.meta.changeSeq(), seq);
  assert.equal(repos.worlds.get('a').realMap, null);
  repos.worlds.update('a', { lastOpenedAt: '2026-12-24T10:00:00.000Z' });
  assert.equal(repos.meta.changeSeq(), seq, 'abrirlo sigue sin contar');
  repos.worlds.setRealMap('a', { id: '5a3c1d10-0000-4000-8000-000000000001', name: 'Copia', readAt: '2026-12-24T10:00:00.000Z', parts: 1, sizeBytes: 10 });
  assert.ok(repos.meta.changeSeq() > seq);
});

test('la migración 8 conserva los marcadores, sus fotos y lo oculto, y no dice que no tengan área', () => {
  const db = new DatabaseSync(':memory:');
  migrate(db, MIGRATIONS.filter((m) => m.version <= 7));
  const photos = [{ id: 'a'.repeat(32), width: 10, height: 10, sizeBytes: 100 }];
  db.exec(`
    INSERT INTO world (id, name, seed, platform, gen_version, created_at, updated_at) VALUES ('a', 'Isla', '4242', 'xbox', '26.60', 't0', 't0');
    INSERT INTO marker (id, world_id, dim, category, name, x, z, note, hidden, photos, photos_at, created_at, updated_at)
      VALUES ('m', 'a', 'nether', 'farm', 'Granja', 1, 2, 'De blazes', 1, '${JSON.stringify(photos)}', '2026-12-26T10:00:00.000Z', 't0', '2026-12-26T10:00:00.000Z');
    INSERT INTO structure_mark (world_id, dim, type, pred_x, pred_z, status, gen_version, updated_at) VALUES ('a', 'overworld', 'village', 8, 8, 'hidden', '26.60', 't0');
  `);
  const seq = createRepositories(db).meta.changeSeq();
  assert.deepEqual(migrate(db, MIGRATIONS.filter((m) => m.version <= 8)).applied, [8]);
  const repos = createRepositories(db);
  assert.equal(repos.meta.changeSeq(), seq);
  const [m] = repos.markers.list('a');
  assert.deepEqual([m.name, m.note, m.hidden, m.photos, m.area], ['Granja', 'De blazes', true, photos, null]);
  assert.equal(repos.marks.list('a')[0].status, 'hidden');
  assert.equal(repos.search.query('a', 'blazes').length, 1);
  // Otro dispositivo, ya con esta versión, pudo ponerle una zona: no se le dice que no tiene.
  assert.equal('area' in repos.sync.exportState().markers[0], false);
  assert.equal('area' in repos.transfer.exportData('a').markers[0], false);

  const area = { shape: 'circle', r: 40 };
  assert.deepEqual(repos.markers.update('m', { area }).area, area);
  assert.ok(repos.meta.changeSeq() > seq, 'ponerle un área cuenta para el próximo respaldo');
  assert.deepEqual(repos.sync.exportState().markers[0].area, area);
});
