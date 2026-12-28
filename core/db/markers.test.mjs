import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { buildFtsQuery, createRepositories, migrate } from './index.mjs';

function setup() {
  const db = new DatabaseSync(':memory:');
  migrate(db);
  let t = Date.parse('2026-12-22T12:00:00.000Z');
  let n = 0;
  const repos = createRepositories(db, { now: () => new Date((t += 1000)), newId: () => `m-${++n}` });
  const world = repos.worlds.add({ name: 'Mundo de prueba', seed: '4242', platform: 'pc', genVersion: '1.21.60' });
  return { db, repos, world };
}

const chest = { dim: 'overworld', category: 'storage', name: 'Bodega principal', x: 10, y: 64, z: -20 };

test('crea, lista, cambia y borra marcadores', () => {
  const { repos, world } = setup();
  const m = repos.markers.create(world.id, { ...chest, color: '#57D38C', contents: 'Diamantes y hierro' });
  assert.equal(m.worldId, world.id);
  assert.equal(m.name, 'Bodega principal');
  assert.equal(m.note, null);
  assert.equal(m.contents, 'Diamantes y hierro');
  repos.markers.create(world.id, { dim: 'nether', category: 'portal', name: 'Portal de la base', x: 1, z: -2 });

  assert.equal(repos.markers.list(world.id).length, 2);
  assert.deepEqual(repos.markers.list(world.id, 'overworld').map((x) => x.id), [m.id]);

  const changed = repos.markers.update(m.id, { note: 'Junto al lago', y: null });
  assert.equal(changed.note, 'Junto al lago');
  assert.equal(changed.y, null);
  assert.equal(changed.contents, 'Diamantes y hierro'); // lo que no viene no se toca
  assert.notEqual(changed.updatedAt, m.updatedAt);

  repos.markers.remove(m.id);
  assert.equal(repos.markers.get(m.id), null);
  assert.equal(repos.markers.list(world.id).length, 1);
});

test('guarda el color y el ícono tal cual, también los que esta versión no conoce', () => {
  const { repos, world } = setup();
  const m = repos.markers.create(world.id, { ...chest, color: 'blue', icon: 'chest' });
  assert.deepEqual([m.color, m.icon], ['blue', 'chest']);
  assert.deepEqual([repos.markers.get(m.id).color, repos.markers.get(m.id).icon], ['blue', 'chest']);

  // Cambiar otra cosa no toca el color ni el ícono.
  const renamed = repos.markers.update(m.id, { name: 'Bodega nueva' });
  assert.deepEqual([renamed.color, renamed.icon], ['blue', 'chest']);

  // Una llave de una versión más nueva de la app se guarda igual (la interfaz la muestra como automática).
  const newer = repos.markers.update(m.id, { color: 'aurora', icon: 'dragon' });
  assert.deepEqual([newer.color, newer.icon], ['aurora', 'dragon']);

  // Volver a "Automático" es guardar null.
  const auto = repos.markers.update(m.id, { color: null });
  assert.deepEqual([auto.color, auto.icon], [null, 'dragon']);

  const plain = repos.markers.create(world.id, { ...chest, name: 'Sin estilo' });
  assert.deepEqual([plain.color, plain.icon], [null, null]);
  assert.throws(() => repos.markers.update(m.id, { icon: 'x'.repeat(33) }), /32/);
});

test('la búsqueda trae la categoría, el color y el ícono de cada marcador', () => {
  const { repos, world } = setup();
  repos.markers.create(world.id, { ...chest, name: 'Granja de hierro', category: 'farm', color: 'green', icon: 'pickaxe' });
  const [r] = repos.search.query(world.id, 'granja');
  assert.deepEqual([r.kind, r.category, r.color, r.icon], ['marker', 'farm', 'green', 'pickaxe']);
});

test('valida los marcadores', () => {
  const { repos, world } = setup();
  assert.throws(() => repos.markers.create(world.id, { ...chest, category: 'cofre' }), /Categoría: "cofre" no es una opción válida/);
  assert.throws(() => repos.markers.create(world.id, { ...chest, name: '' }), /Nombre del marcador: falta este dato/);
  assert.throws(() => repos.markers.create(world.id, { ...chest, x: '10' }), /entero/);
  assert.throws(() => repos.markers.create('no-existe', chest), /No existe ese mundo/);
  assert.throws(() => repos.markers.update('no-existe', { name: 'x' }), /No existe ese marcador/);
  assert.throws(() => repos.markers.update(repos.markers.create(world.id, chest).id, { worldId: 'otro' }), /"worldId" no se puede guardar/);
});

test('arma consultas de búsqueda seguras', () => {
  assert.equal(buildFtsQuery('  '), null);
  assert.equal(buildFtsQuery('***'), null);
  assert.equal(buildFtsQuery('diam'), '"diam"*');
  assert.equal(buildFtsQuery('cofre "de" (oro) OR'), '"cofre"* "de"* "oro"* "OR"*');
});

test('busca en nombre, nota y contenido de marcadores, sin importar acentos', () => {
  const { repos, world } = setup();
  repos.markers.create(world.id, { ...chest, contents: 'Diamantes, hierro y redstone' });
  repos.markers.create(world.id, { ...chest, name: 'Granja de hierro', category: 'farm', note: 'Cerca de la aldea', x: 300, z: 300 });

  const diam = repos.search.query(world.id, 'diam');
  assert.equal(diam.length, 1);
  assert.deepEqual(
    { ...diam[0], markerId: undefined },
    {
      kind: 'marker', dim: 'overworld', x: 10, z: -20, title: 'Bodega principal', snippet: 'Diamantes, hierro y redstone', markerId: undefined,
      category: 'storage', color: null, icon: null, area: null,
    },
  );
  assert.equal(repos.search.query(world.id, 'hierro').length, 2);
  // El nombre pesa más que el contenido.
  assert.equal(repos.search.query(world.id, 'hierro')[0].title, 'Granja de hierro');
  assert.equal(repos.search.query(world.id, 'BODEGA')[0].title, 'Bodega principal');
  assert.equal(repos.search.query(world.id, 'aldéa').length, 1);
  assert.deepEqual(repos.search.query(world.id, 'esmeraldas'), []);
  assert.deepEqual(repos.search.query(world.id, '"('), []);
});

test('busca en las notas de estructuras y usa la posición real si está movida', () => {
  const { repos, world } = setup();
  repos.marks.set(world.id, {
    dim: 'overworld', type: 'village', predX: 96, predZ: -208, status: 'moved', realX: 120, realZ: -190,
    note: 'Aldea con herrería y cama', genVersion: '1.21.60',
  });
  repos.marks.set(world.id, { dim: 'nether', type: 'fortress', predX: 0, predZ: 16, status: 'found', note: 'Faltan las verrugas', genVersion: '1.21.60' });

  const [village] = repos.search.query(world.id, 'herreria');
  assert.deepEqual(village, {
    kind: 'mark', dim: 'overworld', x: 120, z: -190, title: 'village', snippet: 'Aldea con herrería y cama',
    type: 'village', predX: 96, predZ: -208,
  });
  const [fortress] = repos.search.query(world.id, 'verrugas');
  assert.deepEqual([fortress.kind, fortress.dim, fortress.x, fortress.z], ['mark', 'nether', 0, 16]);
});

test('la búsqueda se mantiene al día con cambios y borrados, y no mezcla mundos', () => {
  const { repos, world } = setup();
  const other = repos.worlds.add({ name: 'Otro', seed: '1', platform: 'xbox', genVersion: '1.21.60' });
  const m = repos.markers.create(world.id, { ...chest, contents: 'Diamantes' });
  repos.markers.create(other.id, { ...chest, contents: 'Diamantes' });
  assert.equal(repos.search.query(world.id, 'diamantes').length, 1);

  repos.markers.update(m.id, { contents: 'Solo oro' });
  assert.deepEqual(repos.search.query(world.id, 'diamantes'), []);
  assert.equal(repos.search.query(world.id, 'oro').length, 1);

  repos.markers.remove(m.id);
  assert.deepEqual(repos.search.query(world.id, 'oro'), []);

  const mark = { dim: 'overworld', type: 'igloo', predX: 0, predZ: 0 };
  repos.marks.set(world.id, { ...mark, status: 'found', note: 'Tiene sótano', genVersion: '1.21.60' });
  repos.marks.set(world.id, { ...mark, status: 'completed', note: 'Sótano saqueado', genVersion: '1.21.60' });
  assert.equal(repos.search.query(world.id, 'saqueado').length, 1);
  assert.equal(repos.search.query(world.id, 'tiene').length, 0);
  repos.marks.clear(world.id, mark);
  assert.deepEqual(repos.search.query(world.id, 'sotano'), []);
});

test('createMany y updateMany deshacen todo si algo falla a la mitad; removeMany deja su lápida a cada uno', () => {
  const { repos, db, world } = setup();
  const list = ['Uno', 'Dos', 'Tres'].map((name) => ({ ...chest, name }));
  db.exec(`CREATE TRIGGER falla BEFORE INSERT ON marker WHEN NEW.name = 'Tres' BEGIN SELECT RAISE(ABORT, 'disco lleno'); END`);
  assert.throws(() => repos.markers.createMany(world.id, list), /disco lleno/);
  assert.deepEqual(repos.markers.list(world.id), []);
  db.exec('DROP TRIGGER falla');
  const created = repos.markers.createMany(world.id, list);
  db.exec(`CREATE TRIGGER falla BEFORE UPDATE ON marker WHEN NEW.name = 'Tres' BEGIN SELECT RAISE(ABORT, 'disco lleno'); END`);
  const ids = created.map((m) => m.id);
  assert.throws(() => repos.markers.updateMany(ids, { category: 'farm' }), /disco lleno/);
  assert.deepEqual(repos.markers.list(world.id), created, 'updateMany tampoco deja nada a medias');
  db.exec('DROP TRIGGER falla');
  repos.markers.removeMany(created.map((m) => m.id));
  assert.deepEqual(repos.markers.list(world.id), []);
  assert.equal(db.prepare('SELECT count(*) AS n FROM deleted_marker').get().n, 3);
});

test('una zona se guarda en el marcador y solo cambia cuando se dice', () => {
  const { repos, db, world } = setup();
  const circle = { shape: 'circle', r: 128 };
  const polygon = { shape: 'polygon', points: [[-8, -8], [8, -8], [8, 8], [-8, 8]] };
  const farm = repos.markers.create(world.id, { ...chest, category: 'farm', area: circle });
  assert.deepEqual([farm.area, repos.markers.get(farm.id).area], [circle, circle]);
  assert.equal(repos.markers.create(world.id, chest).area, null);

  const moved = repos.markers.update(farm.id, { x: 500, name: 'Granja' });
  assert.deepEqual([moved.x, moved.area], [500, circle]);
  const redrawn = repos.markers.update(farm.id, { x: 0, z: 0, area: polygon });
  assert.deepEqual([redrawn.x, redrawn.area], [0, polygon]);
  assert.deepEqual(repos.markers.update(farm.id, { area: polygon }), redrawn, 'la misma no es una edición');
  assert.deepEqual(repos.markers.updateMany([farm.id], { color: 'green' })[0].area, polygon);
  assert.throws(() => repos.markers.update(farm.id, { name: 'Otra', area: { shape: 'circle', r: 0 } }), /de 1 a/);
  assert.equal(repos.markers.get(farm.id).name, 'Granja', 'un área mala no guarda lo demás');
  const plain = repos.markers.update(farm.id, { area: null });
  assert.deepEqual([plain.area, plain.updatedAt > redrawn.updatedAt], [null, true]);

  // Una que esta versión no entiende no se ve, y guardar otra cosa no la da por borrada.
  db.prepare('UPDATE marker SET area = ? WHERE id = ?').run('{"shape":"star"}', farm.id);
  assert.equal(repos.markers.update(farm.id, { name: 'Estrella', area: null }).area, null);
  assert.equal('area' in repos.sync.exportState().markers.find((m) => m.id === farm.id), false);
});
