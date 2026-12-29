import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { MIGRATIONS, createRepositories, migrate } from './index.mjs';

function setup() {
  const db = new DatabaseSync(':memory:');
  migrate(db);
  let t = Date.parse('2026-12-22T12:00:00.000Z');
  const repos = createRepositories(db, { now: () => new Date((t += 1000)) });
  const world = repos.worlds.add({ name: 'Mundo de prueba', seed: '4242', platform: 'pc', genVersion: '1.21.60' });
  return { db, repos, world };
}

const key = { dim: 'overworld', type: 'village', predX: 96, predZ: -208 };

test('guarda una marca y la lista por dimensión', () => {
  const { repos, world } = setup();
  const m = repos.marks.set(world.id, { ...key, status: 'found', note: 'Tiene herrería', genVersion: '1.21.60' });
  assert.deepEqual(m, {
    ...key,
    status: 'found',
    realX: null,
    realY: null,
    realZ: null,
    note: 'Tiene herrería',
    added: false,
    photos: [],
    genVersion: '1.21.60',
    updatedAt: m.updatedAt,
  });
  repos.marks.set(world.id, { dim: 'nether', type: 'fortress', predX: 0, predZ: 0, status: 'completed', genVersion: '1.21.60' });
  assert.deepEqual(repos.marks.list(world.id, 'overworld'), [m]);
  assert.equal(repos.marks.list(world.id, 'nether').length, 1);
  assert.equal(repos.marks.list(world.id).length, 2);
  assert.deepEqual(repos.marks.get(world.id, key), m);
});

test('la misma llave actualiza la marca en lugar de duplicarla', () => {
  const { repos, world } = setup();
  repos.marks.set(world.id, { ...key, status: 'found', genVersion: '1.21.60' });
  repos.marks.set(world.id, { ...key, status: 'completed', genVersion: '1.21.60' });
  const list = repos.marks.list(world.id, 'overworld');
  assert.equal(list.length, 1);
  assert.equal(list[0].status, 'completed');
});

test('una estructura agregada lo sigue siendo al cambiarla, y al quitarla deja su lápida', () => {
  const { db, repos, world } = setup();
  const added = repos.marks.set(world.id, { ...key, status: 'found', added: true, genVersion: '1.21.60' });
  assert.equal(added.added, true);
  const changed = repos.marks.set(world.id, { ...key, status: 'completed', realX: 100, realZ: -200, genVersion: '1.21.60' });
  assert.deepEqual([changed.added, changed.status, changed.predX, changed.realX], [true, 'completed', 96, 100]);
  assert.equal(repos.marks.set(world.id, { ...key, status: 'found', added: false, genVersion: '1.21.60' }).added, true);
  assert.throws(() => repos.marks.set(world.id, { ...key, status: 'found', added: 1, genVersion: '1.21.60' }), /debe ser sí o no/);
  repos.marks.clear(world.id, key);
  assert.equal(repos.marks.get(world.id, key), null);
  assert.equal(db.prepare('SELECT count(*) AS n FROM deleted_mark').get().n, 1);
  assert.equal(repos.marks.set(world.id, { ...key, status: 'found', genVersion: '1.21.60' }).added, false, 'marcada de nuevo, ya es una más');
});

test('la migración 7 conserva las marcas, su búsqueda y el contador de cambios, y ya acepta "oculto"', () => {
  const db = new DatabaseSync(':memory:');
  const upTo = (version) => MIGRATIONS.filter((m) => m.version <= version);
  migrate(db, upTo(6));
  db.exec("INSERT INTO world (id, name, seed, platform, gen_version, created_at, updated_at) VALUES ('a', 'Isla', '4242', 'xbox', '26.60', 't0', 't0')");
  const put = db.prepare("INSERT INTO structure_mark (world_id, dim, type, pred_x, pred_z, status, note, gen_version, updated_at) VALUES ('a', 'overworld', 'village', ?, 0, ?, ?, '26.60', 't0')");
  const statuses = ['unchecked', 'found', 'completed', 'missing', 'moved'];
  statuses.forEach((status, i) => put.run(i, status, status === 'found' ? 'Con herrero' : null));
  const seq = createRepositories(db).meta.changeSeq();
  migrate(db, upTo(7));
  assert.deepEqual(db.prepare('SELECT status, added FROM structure_mark ORDER BY pred_x').all().map((m) => [m.status, m.added]), statuses.map((s) => [s, 0]));
  migrate(db);
  const repos = createRepositories(db);
  assert.equal(repos.meta.changeSeq(), seq);
  assert.equal(repos.search.query('a', 'herrero').length, 1);
  repos.marks.set('a', { dim: 'overworld', type: 'village', predX: 1, predZ: 0, status: 'hidden', genVersion: '26.60' });
  assert.deepEqual([repos.marks.list('a')[1].status, repos.marks.list('a')[1].note], ['hidden', 'Con herrero']);
  assert.ok(repos.meta.changeSeq() > seq, 'cambiar una marca sigue contando como cambio');
});

test('la migración 9 pasa las movidas a encontradas, con su lugar, y no cuenta como un cambio', () => {
  const db = new DatabaseSync(':memory:');
  migrate(db, MIGRATIONS.filter((m) => m.version <= 8));
  db.exec("INSERT INTO world (id, name, seed, platform, gen_version, created_at, updated_at) VALUES ('a', 'Isla', '4242', 'xbox', '26.60', 't0', 't0')");
  const put = db.prepare("INSERT INTO structure_mark (world_id, dim, type, pred_x, pred_z, status, real_x, real_z, note, gen_version, updated_at) VALUES ('a', 'overworld', 'village', ?, 0, ?, ?, ?, ?, '26.60', 't0')");
  put.run(1, 'moved', 120, -190, 'Con herrero');
  put.run(2, 'completed', 30, 40, null);
  put.run(3, 'missing', null, null, null);
  const seq = createRepositories(db).meta.changeSeq();
  assert.deepEqual(migrate(db).applied, [9]);
  const repos = createRepositories(db);
  assert.equal(repos.meta.changeSeq(), seq);
  assert.deepEqual(repos.marks.list('a').map((m) => [m.status, m.realX, m.realZ, m.note, m.photos, m.updatedAt]), [
    ['found', 120, -190, 'Con herrero', [], 't0'],
    ['completed', 30, 40, null, [], 't0'],
    ['missing', null, null, null, [], 't0'],
  ]);
  const [found] = repos.search.query('a', 'herrero');
  assert.deepEqual([found.x, found.z], [120, -190]);
  repos.marks.set('a', { dim: 'overworld', type: 'village', predX: 1, predZ: 0, status: 'completed', genVersion: '26.60' });
  assert.ok(repos.meta.changeSeq() > seq, 'cambiar una marca sigue contando como cambio');
});

test('que esté en otro lugar no es un estado: van las coordenadas reales, y la llave es la posición predicha', () => {
  const { repos, world } = setup();
  assert.throws(() => repos.marks.set(world.id, { ...key, status: 'moved', realX: 120, realZ: -190, genVersion: '1.21.60' }), /Estado: "moved" no es una opción válida/);
  const m = repos.marks.set(world.id, { ...key, status: 'completed', realX: 120, realY: 64, realZ: -190, genVersion: '1.21.60' });
  assert.deepEqual([m.predX, m.predZ, m.realX, m.realY, m.realZ], [96, -208, 120, 64, -190]);
});

test('cambiar solo el estado no borra la nota ni las coordenadas; null sí las borra', () => {
  const { repos, world } = setup();
  repos.marks.set(world.id, { ...key, status: 'found', realX: 120, realZ: -190, note: 'Al lado del río', genVersion: '1.21.60' });
  const found = repos.marks.set(world.id, { ...key, status: 'completed', genVersion: '1.21.60' });
  assert.equal(found.note, 'Al lado del río');
  assert.equal(found.realX, 120);
  const cleared = repos.marks.set(world.id, { ...key, status: 'completed', note: null, realX: null, realZ: null, genVersion: '1.21.60' });
  assert.equal(cleared.note, null);
  assert.equal(cleared.realX, null);
});

test('las marcas no se borran al cambiar la generación del mundo (regla 5)', () => {
  const { repos, world } = setup();
  repos.marks.set(world.id, { ...key, status: 'completed', genVersion: '1.21.60' });
  repos.worlds.update(world.id, { genVersion: '26.60' });
  const [m] = repos.marks.list(world.id, 'overworld');
  assert.equal(m.genVersion, '1.21.60'); // la interfaz decide si quedó huérfana
  assert.equal(m.status, 'completed');
});

test('clear quita la marca y la estructura vuelve a sin revisar', () => {
  const { repos, world } = setup();
  repos.marks.set(world.id, { ...key, status: 'missing', genVersion: '1.21.60' });
  repos.marks.clear(world.id, key);
  assert.deepEqual(repos.marks.list(world.id, 'overworld'), []);
  assert.equal(repos.marks.get(world.id, key), null);
  repos.marks.clear(world.id, key); // otra vez no falla
});

test('rechaza estados, dimensiones y mundos que no existen', () => {
  const { repos, world } = setup();
  assert.throws(() => repos.marks.set(world.id, { ...key, status: 'perdida', genVersion: '1.21.60' }), /Estado: "perdida" no es una opción válida/);
  assert.throws(() => repos.marks.set(world.id, { ...key, dim: 'aether', status: 'found', genVersion: '1.21.60' }), /Dimensión: "aether" no es una opción válida/);
  assert.throws(() => repos.marks.set(world.id, { ...key, predX: 1.5, status: 'found', genVersion: '1.21.60' }), /entero/);
  assert.throws(() => repos.marks.set(world.id, { ...key, status: 'found' }), /versión de generación/);
  assert.throws(() => repos.marks.set('no-existe', { ...key, status: 'found', genVersion: '1.21.60' }), /No existe ese mundo/);
});

test('la posición real se conserva al cambiar el estado, y la búsqueda lleva ahí con cualquier estado', () => {
  const { repos, world } = setup();
  repos.marks.set(world.id, { ...key, status: 'found', realX: 120, realZ: -190, note: 'herrería', genVersion: '1.21.60' });
  const m = repos.marks.set(world.id, { ...key, status: 'completed', genVersion: '1.21.60' });
  assert.deepEqual([m.realX, m.realZ, m.note], [120, -190, 'herrería']);
  const [found] = repos.search.query(world.id, 'herrería');
  assert.deepEqual([found.x, found.z], [120, -190]);
  // La Y sola no mueve nada.
  repos.marks.set(world.id, { ...key, predX: 500, status: 'found', realY: 70, note: 'faro', genVersion: '1.21.60' });
  assert.deepEqual(repos.search.query(world.id, 'faro').map((r) => [r.x, r.z]), [[500, -208]]);
});

test('setMany marca varias, en orden, y deshace todo si una falla', () => {
  const { db, repos, world } = setup();
  const place = (predX, data) => ({ dim: 'overworld', type: 'village', predX, predZ: 0, genVersion: '1.21.60', status: 'found', ...data });
  const first = repos.marks.set(world.id, place(1, { note: 'Con herrero', realX: 3, realZ: 4 }));
  const seen = repos.marks.setMany(world.id, [place(2), place(1, { status: 'completed' })]);
  assert.deepEqual(seen.map((m) => [m.predX, m.status, m.note, m.realX]), [[2, 'found', null, null], [1, 'completed', 'Con herrero', 3]], 'lo que no viene se conserva');

  const before = repos.marks.list(world.id);
  assert.throws(() => repos.marks.setMany(world.id, [place(3), place(1, { status: 'found' }), place(4, { status: 'nada' })]), /no es una opción válida/);
  db.exec(`CREATE TRIGGER falla BEFORE INSERT ON structure_mark WHEN NEW.pred_x = 9 BEGIN SELECT RAISE(ABORT, 'disco lleno'); END`);
  assert.throws(() => repos.marks.setMany(world.id, [place(3), place(9)]), /disco lleno/);
  assert.deepEqual(repos.marks.list(world.id), before);
  assert.throws(() => repos.marks.setMany('nada', [place(1)]), /No existe ese mundo/);
  assert.ok(first);
});

test('para deshacer: setMany con las marcas de antes y clearMany con las que no tenían', () => {
  const { db, repos, world } = setup();
  const place = (predX, data) => ({ dim: 'overworld', type: 'village', predX, predZ: 0, genVersion: '1.21.60', ...data });
  repos.marks.set(world.id, place(1, { status: 'found', realX: 5, realY: 70, realZ: 6, note: 'Al norte' }));
  repos.marks.set(world.id, place(2, { status: 'unchecked', added: true }));
  const plain = (list) => list.map(({ updatedAt, ...m }) => m);
  const before = plain(repos.marks.list(world.id));
  repos.marks.setMany(world.id, [1, 2, 3, 4].map((x) => place(x, { status: 'completed' })));

  assert.deepEqual(plain(repos.marks.setMany(world.id, before)), before);
  repos.marks.clearMany(world.id, [place(3), place(4), place(5)]);
  assert.deepEqual(plain(repos.marks.list(world.id)), before);
  assert.equal(db.prepare('SELECT count(*) AS n FROM deleted_mark').get().n, 2, 'el borrado también viaja; la que no tenía marca no deja nada');
  assert.throws(() => repos.marks.clearMany(world.id, [place(1), { dim: 'overworld' }]));
  assert.equal(repos.marks.list(world.id).length, 2, 'todas o ninguna');
});
