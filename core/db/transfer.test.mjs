import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { planSync } from '../sync/index.mjs';
import { buildWorldFile, parseWorldFile, serializeWorldFile } from '../worlds/atlas-file.mjs';
import { createRepositories, migrate } from './index.mjs';

const PNG = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82, 7);

/** Una base en memoria con su propio reloj: cada lectura avanza un segundo. */
function database(prefix = 'a', start = '2026-12-22T12:00:00.000Z') {
  const db = new DatabaseSync(':memory:');
  migrate(db);
  let t = Date.parse(start);
  let n = 0;
  const repos = createRepositories(db, { now: () => new Date((t += 1000)), newId: () => `${prefix}-${++n}` });
  return { db, repos, setClock: (iso) => (t = Date.parse(iso)) };
}

/** Lo que haría la plataforma: armar el archivo y volver a leerlo como si viniera de disco. */
function roundTrip(repos, worldId) {
  const file = buildWorldFile({ appVersion: '0.1.0', exportedAt: '2026-12-22T13:00:00.000Z', ...repos.transfer.exportData(worldId) });
  return parseWorldFile(serializeWorldFile(file));
}

function fill(repos) {
  const world = repos.worlds.add({ name: 'Mundo de prueba', seed: '4242', platform: 'pc', gameVersion: '1.21.132', genVersion: '1.21.60' });
  repos.marks.set(world.id, { dim: 'overworld', type: 'village', predX: 96, predZ: -208, status: 'completed', note: 'Con herrería', genVersion: '1.21.60' });
  repos.marks.set(world.id, { dim: 'nether', type: 'fortress', predX: 0, predZ: 16, status: 'found', realX: 8, realZ: 30, genVersion: '1.21.60' });
  const base = repos.markers.create(world.id, { dim: 'overworld', category: 'base', name: 'Casa', x: 0, y: 64, z: 0 });
  const chest = repos.markers.create(world.id, { dim: 'overworld', category: 'storage', name: 'Bodega', x: 5, z: 5, contents: 'Diamantes' });
  const snap = repos.snapshots.save(world.id, { dim: 'overworld', genVersion: '1.21.60', x0: -64, z0: -64, x1: 64, z1: 64, scale: 1, png: PNG });
  return { world, base, chest, snap };
}

const count = (db, table) => db.prepare(`SELECT count(*) AS n FROM ${table}`).get().n;

test('exportData trae todo el mundo, de las tres dimensiones y con los PNG', () => {
  const { repos } = database();
  const { world, base, chest } = fill(repos);
  const data = repos.transfer.exportData(world.id);
  assert.equal(data.world.id, world.id);
  assert.deepEqual(data.marks.map((m) => m.dim).sort(), ['nether', 'overworld']);
  assert.deepEqual(data.markers.map((m) => m.id), [base.id, chest.id]);
  assert.deepEqual([...data.snapshots[0].png], [...PNG]);
  assert.throws(() => repos.transfer.exportData('no-existe'), /No existe ese mundo/);
});

test('importar como nuevo en otra base copia todo, con las mismas fechas e ids', () => {
  const a = database('a');
  const { world } = fill(a.repos);
  const file = roundTrip(a.repos, world.id);

  const b = database('b');
  const result = b.repos.transfer.importFile(file, { mode: 'new' });
  assert.deepEqual(result.added, { marks: 2, markers: 2, snapshots: 1 });
  assert.deepEqual(result.updated, { marks: 0, markers: 0 });
  const copy = b.repos.worlds.get(result.worldId);
  assert.deepEqual([copy.name, copy.seed, copy.genVersion, copy.gameVersion, copy.sourceFolder], ['Mundo de prueba', '4242', '1.21.60', '1.21.132', null]);
  assert.deepEqual(b.repos.marks.list(copy.id), a.repos.marks.list(world.id));
  const strip = (list) => list.map(({ worldId, ...rest }) => rest);
  assert.deepEqual(strip(b.repos.markers.list(copy.id)), strip(a.repos.markers.list(world.id)));
  const [snap] = b.repos.snapshots.list(copy.id);
  assert.equal(snap.createdAt, a.repos.snapshots.list(world.id)[0].createdAt);
  assert.deepEqual([...b.repos.snapshots.read(snap.id)], [...PNG]);
  // La búsqueda ve lo importado.
  assert.equal(b.repos.search.query(copy.id, 'diamantes').length, 1);
});

test('importar como nuevo en la misma base no choca con los ids ni con el nombre', () => {
  const { repos } = database();
  const { world } = fill(repos);
  const file = roundTrip(repos, world.id);
  const first = repos.transfer.importFile(file, { mode: 'new' });
  const second = repos.transfer.importFile(file, { mode: 'new' });
  assert.deepEqual(
    [first, second].map((r) => repos.worlds.get(r.worldId).name),
    ['Mundo de prueba (importado)', 'Mundo de prueba (importado 2)'],
  );
  const ids = [world.id, first.worldId, second.worldId].map((id) => repos.markers.list(id).map((m) => m.id));
  assert.equal(new Set(ids.flat()).size, 6);
  assert.equal(repos.markers.list(world.id).length, 2); // el original sigue igual
});

test('unir se queda con lo más reciente, agrega lo que falta y nunca borra', () => {
  const pc = database('pc'); // cambios de las 12:00
  const { world, base, chest } = fill(pc.repos);
  const village = { dim: 'overworld', type: 'village', predX: 96, predZ: -208 };
  const fortress = { dim: 'nether', type: 'fortress', predX: 0, predZ: 16 };

  // El teléfono recibe una copia a las 13:00 y cambia cosas.
  const phone = database('tel', '2026-12-22T13:00:00.000Z');
  const { worldId: phoneWorld } = phone.repos.transfer.importFile(roundTrip(pc.repos, world.id), { mode: 'new' });
  phone.repos.markers.update(base.id, { name: 'Casa grande' });
  phone.repos.markers.create(phoneWorld, { dim: 'nether', category: 'portal', name: 'Portal', x: 1, z: 1 });
  phone.repos.marks.set(phoneWorld, { dim: 'overworld', type: 'igloo', predX: 10, predZ: 10, status: 'found', genVersion: '1.21.60' });
  phone.repos.marks.set(phoneWorld, { ...village, status: 'missing', genVersion: '1.21.60' });
  phone.repos.marks.set(phoneWorld, { ...fortress, status: 'found', genVersion: '1.21.60' });
  phone.repos.markers.remove(chest.id); // en el teléfono se borró, pero unir no borra
  const fromPhone = roundTrip(phone.repos, phoneWorld);

  // A las 14:00, en la PC: la bodega y la fortaleza cambian después que en el teléfono.
  pc.setClock('2026-12-22T14:00:00.000Z');
  pc.repos.markers.update(chest.id, { contents: 'Diamantes y esmeraldas' });
  pc.repos.marks.set(world.id, { ...fortress, status: 'completed', genVersion: '1.21.60' });
  pc.repos.marks.set(world.id, { dim: 'end', type: 'end_city', predX: 100, predZ: 100, status: 'found', genVersion: '1.21.60' });

  const result = pc.repos.transfer.importFile(fromPhone, { mode: 'merge', targetWorldId: world.id });
  assert.equal(result.worldId, world.id);
  assert.deepEqual(result.added, { marks: 1, markers: 1, snapshots: 0 }); // el iglú y el portal
  assert.deepEqual(result.updated, { marks: 1, markers: 1 }); // la aldea y la casa

  const marks = pc.repos.marks.list(world.id);
  const status = (type) => marks.find((m) => m.type === type)?.status;
  assert.equal(status('igloo'), 'found'); // agregada
  assert.equal(status('village'), 'missing'); // la del teléfono es más nueva
  assert.equal(status('fortress'), 'completed'); // la de la PC es más nueva
  assert.equal(status('end_city'), 'found'); // solo en la PC: no se borra
  assert.equal(marks.length, 4);
  assert.deepEqual(pc.repos.markers.list(world.id).map((m) => m.name).sort(), ['Bodega', 'Casa grande', 'Portal']);
  assert.equal(pc.repos.markers.get(chest.id).contents, 'Diamantes y esmeraldas'); // borrado en el teléfono, aquí sigue
  assert.equal(pc.repos.snapshots.list(world.id).length, 1);

  // Y de vuelta: unir lo de la PC en el teléfono deja los dos iguales (menos lo borrado allá).
  const back = phone.repos.transfer.importFile(roundTrip(pc.repos, world.id), { mode: 'merge', targetWorldId: phoneWorld });
  assert.deepEqual(back.added, { marks: 1, markers: 1, snapshots: 0 }); // el End y la bodega vuelven
  assert.deepEqual(back.updated, { marks: 1, markers: 0 }); // la fortaleza
  const strip = (list) => list.map(({ worldId, ...rest }) => rest).sort((x, y) => x.id.localeCompare(y.id));
  assert.deepEqual(strip(phone.repos.markers.list(phoneWorld)), strip(pc.repos.markers.list(world.id)));
  assert.deepEqual(phone.repos.marks.list(phoneWorld), pc.repos.marks.list(world.id));
});

test('al unir gana el cambio del archivo si es más nuevo', () => {
  const pc = database('pc');
  const { world, base } = fill(pc.repos);
  const file = roundTrip(pc.repos, world.id);
  // Simula que en el otro dispositivo se cambió después: el archivo trae fechas más nuevas.
  const later = '2027-01-05T10:00:00.000Z';
  file.markers[0] = { ...file.markers[0], name: 'Casa del otro lado', updatedAt: later };
  file.marks[0] = { ...file.marks[0], status: 'missing', note: 'No estaba', updatedAt: later };

  const result = pc.repos.transfer.importFile(file, { mode: 'merge', targetWorldId: world.id });
  assert.deepEqual(result.updated, { marks: 1, markers: 1 });
  assert.deepEqual(result.added, { marks: 0, markers: 0, snapshots: 0 });
  const marker = pc.repos.markers.get(base.id);
  assert.equal(marker.name, 'Casa del otro lado');
  assert.equal(marker.updatedAt, later);
  assert.equal(marker.createdAt, base.createdAt);
  const mark = pc.repos.marks.get(world.id, file.marks[0]);
  assert.deepEqual([mark.status, mark.note, mark.updatedAt], ['missing', 'No estaba', later]);
});

test('importar dos veces el mismo archivo no agrega nada la segunda vez', () => {
  const a = database('a');
  const { world } = fill(a.repos);
  const file = roundTrip(a.repos, world.id);
  const b = database('b');
  const target = b.repos.worlds.add({ name: 'Mi copia', seed: '4242', platform: 'xbox', genVersion: '26.60' });

  const first = b.repos.transfer.importFile(file, { mode: 'merge', targetWorldId: target.id });
  assert.deepEqual(first.added, { marks: 2, markers: 2, snapshots: 1 });
  const before = ['structure_mark', 'marker', 'snapshot'].map((t) => count(b.db, t));
  const second = b.repos.transfer.importFile(file, { mode: 'merge', targetWorldId: target.id });
  assert.deepEqual(second.added, { marks: 0, markers: 0, snapshots: 0 });
  assert.deepEqual(second.updated, { marks: 0, markers: 0 });
  assert.deepEqual(['structure_mark', 'marker', 'snapshot'].map((t) => count(b.db, t)), before);
  // Unir no cambia el mundo destino: nombre y generación se quedan (regla 4).
  const after = b.repos.worlds.get(target.id);
  assert.deepEqual([after.name, after.genVersion, after.platform], ['Mi copia', '26.60', 'xbox']);
  // Las marcas conservan su propia generación.
  assert.ok(b.repos.marks.list(target.id).every((m) => m.genVersion === '1.21.60'));
});

test('unir con otro mundo de la misma base deriva los ids y no duplica al repetir', () => {
  const { repos } = database();
  const { world } = fill(repos);
  const other = repos.worlds.add({ name: 'Mismo mapa en Xbox', seed: '4242', platform: 'xbox', genVersion: '1.21.60' });
  const file = roundTrip(repos, world.id);
  const first = repos.transfer.importFile(file, { mode: 'merge', targetWorldId: other.id });
  assert.equal(first.added.markers, 2);
  const second = repos.transfer.importFile(file, { mode: 'merge', targetWorldId: other.id });
  assert.equal(second.added.markers, 0);
  assert.equal(repos.markers.list(other.id).length, 2);
  assert.equal(repos.markers.list(world.id).length, 2);
});

test('no une mundos con distinta seed', () => {
  const { repos, db } = database();
  const { world } = fill(repos);
  const file = roundTrip(repos, world.id);
  const other = repos.worlds.add({ name: 'Otro', seed: '777', platform: 'pc', genVersion: '1.21.60' });
  assert.throws(() => repos.transfer.importFile(file, { mode: 'merge', targetWorldId: other.id }), /otra semilla/);
  assert.throws(() => repos.transfer.importFile(file, { mode: 'merge', targetWorldId: 'no-existe' }), /No existe el mundo/);
  assert.throws(() => repos.transfer.importFile(file, { mode: 'reemplazar' }), /mundo nuevo o se une/);
  assert.equal(count(db, 'world'), 2);
});

test('si algo falla a la mitad, la base queda como estaba', () => {
  const a = database('a');
  const { world } = fill(a.repos);
  const file = roundTrip(a.repos, world.id);
  const b = database('b');
  fill(b.repos);
  const before = ['world', 'structure_mark', 'marker', 'snapshot'].map((t) => count(b.db, t));
  const seq = b.repos.meta.changeSeq();

  // La última foto es imposible de guardar: la base la rechaza después de haber escrito todo lo demás.
  const broken = { ...file, snapshots: [...file.snapshots, { ...file.snapshots[0], createdAt: '2026-01-01T00:00:00.000Z', dim: 'cielo' }] };
  assert.throws(() => b.repos.transfer.importFile(broken, { mode: 'new' }), /CHECK constraint/);
  assert.deepEqual(['world', 'structure_mark', 'marker', 'snapshot'].map((t) => count(b.db, t)), before);
  assert.equal(b.repos.meta.changeSeq(), seq);
  assert.equal(b.repos.worlds.list().length, 1);
});

test('importar un archivo recupera lo que se había borrado, y la sincronización ya no lo vuelve a borrar', () => {
  const { repos, setClock } = database();
  const { world, chest } = fill(repos);
  const village = { dim: 'overworld', type: 'village', predX: 96, predZ: -208 };
  const file = roundTrip(repos, world.id);
  setClock('2026-12-22T18:00:00.000Z');
  repos.markers.remove(chest.id);
  repos.marks.clear(world.id, village);
  // Otro dispositivo ya recibió los borrados.
  const other = { deviceId: 'otro', state: structuredClone(repos.sync.exportState()) };

  const result = repos.transfer.importFile(file, { mode: 'merge', targetWorldId: world.id });
  assert.deepEqual([result.added.marks, result.added.markers], [1, 1]);
  assert.deepEqual(repos.sync.exportState().deleted, { worlds: [], markers: [], marks: [] });
  const plan = planSync({ local: repos.sync.exportState(), remotes: [other], now: '2026-12-22T19:00:00.000Z' });
  assert.deepEqual([plan.markers.remove, plan.marks.remove], [[], []]);
  repos.sync.applyPlan(plan);
  assert.ok(repos.markers.get(chest.id));
  assert.equal(repos.marks.list(world.id, 'overworld').length, 1);

  // Lo que no se había borrado conserva su fecha, y repetir no agrega nada.
  const again = repos.transfer.importFile(file, { mode: 'merge', targetWorldId: world.id });
  assert.deepEqual([again.added, again.updated], [{ marks: 0, markers: 0, snapshots: 0 }, { marks: 0, markers: 0 }]);
});

test('volver a importar para unir no duplica los marcadores que la sincronización cambió de id', () => {
  const origin = database('o');
  const { world } = fill(origin.repos);
  const file = roundTrip(origin.repos, world.id);
  // El mismo archivo, agregado como mundo nuevo en dos dispositivos y con otro nombre en uno.
  const [pc, phone] = [database('pc', '2026-12-22T14:00:00.000Z'), database('tel', '2026-12-22T15:00:00.000Z')];
  const onPc = pc.repos.transfer.importFile(file, { mode: 'new' }).worldId;
  const onPhone = phone.repos.transfer.importFile(file, { mode: 'new' }).worldId;
  phone.repos.worlds.update(onPhone, { name: 'Copia del teléfono' });
  const pull = (to, from) =>
    to.repos.sync.applyPlan(
      planSync({ local: to.repos.sync.exportState(), remotes: [{ deviceId: 'x', state: from.repos.sync.exportState() }], now: '2026-12-22T16:00:00.000Z' }),
    );
  pull(pc, phone);
  pull(phone, pc);
  for (const { repos } of [pc, phone]) {
    for (const id of [onPc, onPhone]) {
      assert.equal(repos.markers.list(id).length, 2);
      const again = repos.transfer.importFile(file, { mode: 'merge', targetWorldId: id });
      assert.equal(again.added.markers, 0);
      assert.equal(repos.markers.list(id).length, 2);
    }
  }
});

test('las zonas van en el archivo; uno de antes no las quita, y uno más nuevo que dice que no hay, sí', () => {
  const a = database('a');
  const { world, base, chest } = fill(a.repos);
  const [circle, polygon] = [{ shape: 'circle', r: 64 }, { shape: 'polygon', points: [[0, 0], [30, 0], [0, 30]] }];
  a.repos.markers.update(base.id, { area: circle });
  a.repos.markers.update(chest.id, { area: polygon });
  const file = roundTrip(a.repos, world.id);
  const b = database('b');
  const copy = b.repos.transfer.importFile(file, { mode: 'new' }).worldId;
  const areas = () => b.repos.markers.list(copy).map((m) => m.area);
  assert.deepEqual(areas(), [circle, polygon]);

  const later = (change) => ({ ...file, markers: file.markers.map((m) => change({ ...m, updatedAt: '2027-01-01T00:00:00.000Z' })) });
  b.repos.transfer.importFile(later(({ area, ...m }) => ({ ...m, name: `${m.name} 2` })), { mode: 'merge', targetWorldId: copy });
  assert.deepEqual([areas(), b.repos.markers.list(copy)[0].name], [[circle, polygon], 'Casa 2']);
  const { updated } = b.repos.transfer.importFile(later((m) => ({ ...m, area: null, updatedAt: '2027-01-02T00:00:00.000Z' })), { mode: 'merge', targetWorldId: copy });
  assert.deepEqual([areas(), updated.markers], [[null, null], 2]);
});

test('un mundo que se importó con una versión que no conocía las zonas las recibe al importar otra vez', () => {
  const a = database('a');
  const { world, base } = fill(a.repos);
  const circle = { shape: 'circle', r: 64 };
  a.repos.markers.update(base.id, { area: circle });
  const file = roundTrip(a.repos, world.id);
  const b = database('b');
  const copy = b.repos.transfer.importFile(file, { mode: 'new' }).worldId;
  b.db.exec('UPDATE marker SET area = NULL'); // como las deja la migración 8
  const read = () => b.repos.markers.list(copy).map((m) => [m.area, m.updatedAt]);
  const dates = read().map(([, at]) => at);
  const again = () => b.repos.transfer.importFile(file, { mode: 'merge', targetWorldId: copy }).updated.markers;
  assert.equal(again(), 1);
  assert.deepEqual(read(), [[circle, dates[0]], [null, dates[1]]], 'con su misma fecha');
  assert.equal(again(), 0, 'la segunda vez ya no cambia nada');
});
