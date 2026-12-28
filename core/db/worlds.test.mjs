import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createRepositories, migrate } from './index.mjs';

const PNG = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3);

function setup() {
  const db = new DatabaseSync(':memory:');
  migrate(db);
  let t = Date.parse('2026-12-22T12:00:00.000Z');
  let n = 0;
  const repos = createRepositories(db, { now: () => new Date((t += 1000)), newId: () => `id-${++n}` });
  return { db, repos };
}

const sample = (extra = {}) => ({
  name: 'Mundo de prueba',
  seed: '4242',
  platform: 'pc',
  gameVersion: '1.21.132',
  genVersion: '1.21.60',
  ...extra,
});

test('agrega un mundo y lo devuelve con estadísticas vacías', () => {
  const { repos } = setup();
  const w = repos.worlds.add(sample({ sourceFolder: 'C:\\juego\\abc=' }));
  assert.deepEqual(w, {
    id: 'id-1',
    name: 'Mundo de prueba',
    seed: '4242',
    platform: 'pc',
    gameVersion: '1.21.132',
    genVersion: '1.21.60',
    sourceFolder: 'C:\\juego\\abc=',
    isCustomMap: false,
    realMap: null,
    createdAt: '2026-12-22T12:00:01.000Z',
    updatedAt: '2026-12-22T12:00:01.000Z',
    lastOpenedAt: null,
    stats: { marks: { unchecked: 0, found: 0, completed: 0, missing: 0, moved: 0, hidden: 0 }, markers: 0 },
  });
  assert.deepEqual(repos.worlds.get('id-1'), w);
  assert.equal(repos.worlds.get('no-existe'), null);
});

test('la seed se guarda como texto sin perder los 64 bits', () => {
  const { db, repos } = setup();
  const w = repos.worlds.add(sample({ seed: '-9223372036854775808' }));
  assert.equal(w.seed, '-9223372036854775808');
  assert.equal(db.prepare('SELECT typeof(seed) AS t FROM world').get().t, 'text');
  assert.throws(() => repos.worlds.add(sample({ seed: '9223372036854775808' })), /64 bits/);
  assert.throws(() => repos.worlds.add(sample({ seed: 'hola' })), /número entero/);
  assert.throws(() => repos.worlds.add(sample({ seed: 4242 })), /número entero/);
});

test('rechaza datos que no son válidos', () => {
  const { repos } = setup();
  assert.throws(() => repos.worlds.add(sample({ platform: 'ps5' })), /Plataforma: "ps5" no es una opción válida/);
  assert.throws(() => repos.worlds.add(sample({ name: '  ' })), /Nombre del mundo: falta este dato/);
  assert.throws(() => repos.worlds.add(sample({ gameVersion: 'nueva' })), /Versión del juego no válida/);
  assert.throws(() => repos.worlds.add(sample({ genVersion: 12 })), /versión de generación/);
  assert.throws(() => repos.worlds.add(sample({ color: 'rojo' })), /"color" no se puede guardar/);
  assert.equal(repos.worlds.list().length, 0);
});

test('un mundo de la PC no se puede agregar dos veces', () => {
  const { repos } = setup();
  repos.worlds.add(sample({ sourceFolder: 'C:\\Juego\\Mundo1' }));
  assert.throws(() => repos.worlds.add(sample({ sourceFolder: 'c:\\juego\\mundo1' })), /ya está en tus mundos/);
  // Los de Xbox (sin carpeta) sí se pueden repetir.
  repos.worlds.add(sample({ platform: 'xbox' }));
  repos.worlds.add(sample({ platform: 'xbox' }));
  assert.equal(repos.worlds.list().length, 3);
  assert.deepEqual(repos.worlds.sourceFolders(), ['C:\\Juego\\Mundo1']);
});

test('un mundo que llegó de otro dispositivo se junta con el de la PC en vez de repetirse', () => {
  const { repos } = setup();
  const arrived = repos.worlds.add(sample({ name: 'Casa  Grande', genVersion: '1.21.50' }));
  repos.worlds.add(sample({ name: 'Otro nombre' }));
  repos.worlds.add(sample({ name: 'Casa grande', platform: 'xbox' }));
  const added = repos.worlds.add(sample({ name: 'casa grande', sourceFolder: 'C:\\Juego\\Mundo1' }));
  // Conserva todo lo suyo, también la generación de su mapa y cuándo se editó.
  assert.deepEqual(added, { ...arrived, sourceFolder: 'C:\\Juego\\Mundo1' });
  assert.equal(repos.worlds.list().length, 3);
  // Otra copia del mismo mundo en la PC sí es un mundo aparte.
  assert.notEqual(repos.worlds.add(sample({ name: 'Casa grande', sourceFolder: 'C:\\Juego\\Mundo2' })).id, arrived.id);
});

test('actualiza nombre y generación; abrir el mundo no cuenta como edición', () => {
  const { repos } = setup();
  const w = repos.worlds.add(sample());
  const opened = repos.worlds.update(w.id, { lastOpenedAt: '2026-12-22T15:30:00Z' });
  assert.equal(opened.lastOpenedAt, '2026-12-22T15:30:00.000Z');
  assert.equal(opened.updatedAt, w.updatedAt);

  const edited = repos.worlds.update(w.id, { name: 'Isla del norte', genVersion: '26.60', isCustomMap: true, gameVersion: '26.60' });
  assert.equal(edited.name, 'Isla del norte');
  assert.equal(edited.genVersion, '26.60');
  assert.equal(edited.gameVersion, '26.60');
  assert.equal(edited.isCustomMap, true);
  assert.notEqual(edited.updatedAt, w.updatedAt);

  assert.throws(() => repos.worlds.update(w.id, { seed: '1' }), /"seed" no se puede guardar/);
  assert.throws(() => repos.worlds.update('no-existe', { name: 'x' }), /No existe ese mundo/);
});

test('una versión del juego guardada como 1.26.60 se lee como 26.60', () => {
  const { repos } = setup();
  const w = repos.worlds.add(sample({ gameVersion: '1.26.60' }));
  assert.equal(w.gameVersion, '26.60');
  assert.equal(repos.worlds.list()[0].gameVersion, '26.60');
});

test('la lista va del mundo abierto más recientemente al más viejo', () => {
  const { repos } = setup();
  const a = repos.worlds.add(sample({ name: 'A' }));
  const b = repos.worlds.add(sample({ name: 'B' }));
  repos.worlds.add(sample({ name: 'C' }));
  assert.deepEqual(repos.worlds.list().map((w) => w.name), ['C', 'B', 'A']);
  repos.worlds.update(a.id, { lastOpenedAt: '2027-01-01T00:00:00Z' });
  repos.worlds.update(b.id, { lastOpenedAt: '2026-12-31T00:00:00Z' });
  assert.deepEqual(repos.worlds.list().map((w) => w.name), ['A', 'B', 'C']);
});

test('las estadísticas cuentan marcas por estado y marcadores', () => {
  const { repos } = setup();
  const w = repos.worlds.add(sample());
  const other = repos.worlds.add(sample({ name: 'Otro' }));
  const mark = (type, x, status, extra = {}) =>
    repos.marks.set(w.id, { dim: 'overworld', type, predX: x, predZ: 0, status, genVersion: '1.21.60', ...extra });
  mark('village', 0, 'found');
  mark('village', 500, 'completed');
  mark('igloo', 0, 'completed');
  mark('monument', 0, 'moved', { realX: 10, realZ: 20 });
  repos.markers.create(w.id, { dim: 'nether', category: 'portal', name: 'Portal', x: 1, z: 2 });
  repos.markers.create(other.id, { dim: 'overworld', category: 'base', name: 'Casa', x: 1, z: 2 });

  const stats = repos.worlds.get(w.id).stats;
  assert.deepEqual(stats, { marks: { unchecked: 0, found: 1, completed: 2, missing: 0, moved: 1, hidden: 0 }, markers: 1 });
  assert.deepEqual(repos.worlds.list().find((x) => x.id === w.id).stats, stats);
  assert.equal(repos.worlds.get(other.id).stats.markers, 1);
});

test('borrar un mundo borra sus marcas, marcadores, fotos y su índice de búsqueda', () => {
  const { db, repos } = setup();
  const w = repos.worlds.add(sample());
  repos.marks.set(w.id, { dim: 'overworld', type: 'village', predX: 0, predZ: 0, status: 'found', note: 'Aldea con herrería', genVersion: '1.21.60' });
  repos.markers.create(w.id, { dim: 'overworld', category: 'storage', name: 'Bodega', x: 0, z: 0, contents: 'diamantes' });
  repos.snapshots.save(w.id, { dim: 'overworld', genVersion: '1.21.60', x0: 0, z0: 0, x1: 10, z1: 10, scale: 1, png: PNG });

  repos.worlds.remove(w.id);
  for (const table of ['world', 'structure_mark', 'marker', 'snapshot']) {
    assert.equal(db.prepare(`SELECT count(*) AS n FROM ${table}`).get().n, 0, table);
  }
  assert.deepEqual(repos.search.query(w.id, 'diamantes'), []);
  assert.deepEqual(repos.search.query(w.id, 'herrería'), []);
  // El índice externo quedó consistente con las tablas.
  db.prepare("INSERT INTO marker_fts (marker_fts) VALUES ('integrity-check')").run();
  db.prepare("INSERT INTO mark_fts (mark_fts) VALUES ('integrity-check')").run();
});
