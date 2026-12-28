// Lápidas y sincronización sobre SQLite real (en memoria): lo que se borra deja lápida,
// y aplicar un plan conserva las fechas de los otros dispositivos.

import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { buildSyncFile, parseSyncFile, planSync, serializeSyncFile } from '../sync/index.mjs';
import { referenceOf } from '../real-map/format.mjs';
import { createRepositories, migrate } from './index.mjs';
import { SIZE, smallIndex } from './real-map.test-helper.mjs';

const DEVICES = ['aaaaaaaa-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000002'];

function open(start = '2026-12-22T12:00:00.000Z') {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: true });
  migrate(db);
  let t = Date.parse(start);
  const repos = createRepositories(db, { now: () => new Date((t += 1000)) });
  return { db, repos, at: () => new Date(t).toISOString() };
}

const published = (repos, deviceId) =>
  parseSyncFile(
    serializeSyncFile(buildSyncFile({ appVersion: '0.1.0', device: { id: deviceId, name: 'X' }, writtenAt: '2026-12-22T12:00:00.000Z', state: repos.sync.exportState() })),
  ).state;

function syncInto(target, ...sources) {
  const plan = planSync({
    local: target.repos.sync.exportState(),
    remotes: sources.map((s, i) => ({ deviceId: DEVICES[i + 1] ?? DEVICES[0], state: published(s.repos, DEVICES[0]) })),
    now: target.at(),
  });
  target.repos.sync.applyPlan(plan);
  return plan;
}

test('borrar un marcador, quitar una marca o borrar un mundo deja su lápida', () => {
  const { repos, db } = open();
  const w = repos.worlds.add({ name: 'Mundo de prueba', seed: '4242', platform: 'pc', genVersion: '1.21.60' });
  const m = repos.markers.create(w.id, { dim: 'overworld', category: 'base', name: 'Casa', x: 0, z: 0 });
  repos.marks.set(w.id, { dim: 'overworld', type: 'village', predX: 1, predZ: 2, status: 'found', genVersion: '1.21.60' });

  repos.markers.remove(m.id);
  repos.markers.remove('no-existe'); // no deja lápida de algo que no estaba
  repos.marks.clear(w.id, { dim: 'overworld', type: 'village', predX: 1, predZ: 2 });
  repos.marks.clear(w.id, { dim: 'overworld', type: 'igloo', predX: 1, predZ: 2 });
  let dead = repos.sync.exportState().deleted;
  assert.deepEqual(dead.markers.map((t) => t.id), [m.id]);
  assert.deepEqual(dead.marks.map((t) => [t.worldId, t.type, t.predX, t.predZ]), [[w.id, 'village', 1, 2]]);

  // Volver a marcar la estructura después la deja sin lápida.
  repos.marks.set(w.id, { dim: 'overworld', type: 'village', predX: 1, predZ: 2, status: 'completed', genVersion: '1.21.60' });
  assert.deepEqual(repos.sync.exportState().deleted.marks, []);

  db.prepare('INSERT INTO world_alias (alias, world_id) VALUES (?, ?)').run('alias-del-telefono', w.id);
  repos.worlds.remove(w.id);
  dead = repos.sync.exportState().deleted;
  assert.deepEqual(dead.worlds.map((t) => t.id).sort(), ['alias-del-telefono', w.id].sort());
  assert.equal(db.prepare('SELECT count(*) AS n FROM world_alias').get().n, 0);
});

test('aplicar un plan conserva las fechas de origen y repetirlo no cambia nada (ni change_seq)', () => {
  const pc = open('2026-12-22T12:00:00.000Z');
  const phone = open('2026-12-23T08:00:00.000Z');
  const w = pc.repos.worlds.add({ name: 'Mundo de prueba', seed: '-899768065723880815', platform: 'pc', gameVersion: '1.21.132', genVersion: '1.21.60' });
  pc.repos.marks.set(w.id, { dim: 'overworld', type: 'village', predX: 96, predZ: -208, status: 'moved', realX: 120, realY: 70, realZ: -190, note: 'Aldea con herrería', genVersion: '1.21.60' });
  const chest = pc.repos.markers.create(w.id, { dim: 'overworld', category: 'storage', name: 'Bodega', x: 10, z: 20, contents: 'Diamantes y hierro' });

  const plan = syncInto(phone, pc);
  assert.deepEqual(plan.summary, { worlds: 1, marks: 1, markers: 1, removed: 0 });
  const copy = phone.repos.worlds.get(w.id);
  assert.equal(copy.updatedAt, pc.repos.worlds.get(w.id).updatedAt);
  assert.equal(copy.sourceFolder, null);
  assert.deepEqual(phone.repos.markers.get(chest.id), { ...chest });
  assert.equal(phone.repos.search.query(w.id, 'hierro').length, 1); // la búsqueda también se entera

  const seq = phone.repos.meta.changeSeq();
  const again = syncInto(phone, pc);
  assert.equal(again.hasWork, false);
  phone.repos.sync.applyPlan(again);
  assert.equal(phone.repos.meta.changeSeq(), seq);
});

test('un borrado de otro dispositivo se aplica con la fecha del borrado', () => {
  const pc = open();
  const phone = open();
  const w = pc.repos.worlds.add({ name: 'Mundo de prueba', seed: '4242', platform: 'pc', genVersion: '1.21.60' });
  const m = pc.repos.markers.create(w.id, { dim: 'overworld', category: 'base', name: 'Casa', x: 0, z: 0 });
  syncInto(phone, pc);
  pc.repos.markers.remove(m.id);
  const deletedAt = pc.repos.sync.exportState().deleted.markers[0].deletedAt;

  const plan = syncInto(phone, pc);
  assert.deepEqual(plan.markers.remove.map((x) => x.id), [m.id]);
  assert.equal(phone.repos.markers.get(m.id), null);
  assert.deepEqual(phone.repos.sync.exportState().deleted.markers, [{ id: m.id, worldId: w.id, deletedAt }]);
  assert.equal(syncInto(phone, pc).hasWork, false);
});

test('la plataforma del mundo viaja, y otro cambio más nuevo de un archivo viejo no la regresa', () => {
  const pc = open('2026-12-22T12:00:00.000Z');
  const phone = open('2026-12-22T13:00:00.000Z');
  const w = pc.repos.worlds.add({ name: 'Mundo de prueba', seed: '4242', platform: 'xbox', genVersion: '1.21.60' });
  syncInto(phone, pc);
  phone.repos.worlds.update(w.id, { platform: 'playstation' });
  syncInto(pc, phone);
  assert.equal(pc.repos.worlds.get(w.id).platform, 'playstation');
  assert.equal(syncInto(phone, pc).hasWork, false);

  // Así publica el mundo la 0.5.0: con su plataforma de antes, sin `platformAt`, y más nuevo.
  const old = pc.repos.sync.exportState();
  old.worlds = old.worlds.map(({ platformAt, ...rest }) => ({ ...rest, platform: 'xbox', name: 'Renombrado', updatedAt: '2026-12-22T20:00:00.000Z' }));
  const plan = planSync({ local: pc.repos.sync.exportState(), remotes: [{ deviceId: DEVICES[1], state: old }], now: pc.at() });
  pc.repos.sync.applyPlan(plan);
  const got = pc.repos.worlds.get(w.id);
  assert.deepEqual([got.name, got.platform], ['Renombrado', 'playstation']);
});

test('el mapa real de un mundo viaja solo como referencia; quitarlo también, y una versión vieja no lo borra', () => {
  const pc = open('2026-12-22T12:00:00.000Z');
  const phone = open('2026-12-22T13:00:00.000Z');
  const reference = referenceOf(smallIndex(), SIZE);
  const w = pc.repos.worlds.add({ name: 'Mundo de prueba', seed: '4242', platform: 'xbox', genVersion: '1.21.60' });
  syncInto(phone, pc);
  pc.repos.worlds.setRealMap(w.id, reference);
  const plan = syncInto(phone, pc);
  assert.deepEqual([plan.changed, plan.summary.worlds], [true, 1], 'la interfaz tiene que volver a leer el mundo');
  assert.deepEqual(phone.repos.worlds.get(w.id), pc.repos.worlds.get(w.id));
  assert.deepEqual([syncInto(phone, pc).hasWork, syncInto(pc, phone).hasWork], [false, false]);

  // Así publica el mundo la 0.10.0: sin el mapa real, y más nuevo.
  const old = pc.repos.sync.exportState();
  old.worlds = old.worlds.map(({ realMap, realMapAt, ...rest }) => ({ ...rest, name: 'Renombrado', updatedAt: '2026-12-22T20:00:00.000Z' }));
  pc.repos.sync.applyPlan(planSync({ local: pc.repos.sync.exportState(), remotes: [{ deviceId: DEVICES[1], state: old }], now: pc.at() }));
  const got = pc.repos.worlds.get(w.id);
  assert.deepEqual([got.name, got.realMap], ['Renombrado', reference]);

  phone.repos.worlds.setRealMap(w.id, null);
  syncInto(pc, phone);
  assert.equal(pc.repos.worlds.get(w.id).realMap, null);
  assert.equal(syncInto(phone, pc).worlds.update[0]?.realMap ?? null, null);
  assert.equal(phone.repos.worlds.get(w.id).realMap, null);
});

test('ligar un mapa real después de que otro dispositivo borró el mundo lo trae de vuelta', () => {
  const pc = open('2026-12-22T12:00:00.000Z');
  const phone = open('2026-12-22T13:00:00.000Z');
  const w = pc.repos.worlds.add({ name: 'Mundo de prueba', seed: '4242', platform: 'xbox', genVersion: '1.21.60' });
  syncInto(phone, pc);
  phone.repos.worlds.remove(w.id);
  const late = createRepositories(pc.db, { now: () => new Date('2026-12-22T18:00:00.000Z') });
  late.worlds.setRealMap(w.id, referenceOf(smallIndex(), SIZE));
  syncInto(pc, phone);
  syncInto(phone, pc);
  for (const { repos } of [pc, phone]) assert.equal(repos.worlds.get(w.id).realMap.name, 'Copia de prueba');
  // Y borrarlo después gana, aunque lo último haya sido ligar el mapa.
  phone.repos.worlds.remove(w.id);
  syncInto(pc, phone);
  assert.equal(pc.repos.worlds.get(w.id), null);
});

test('juntar dos mundos que eran el mismo pasa sus marcas, marcadores, fotos y carpeta al que queda', () => {
  const pc = open();
  const add = (name, extra) => pc.repos.worlds.add({ name, seed: '4242', platform: 'pc', genVersion: '1.21.60', ...extra });
  const village = { dim: 'overworld', type: 'village', predX: 1, predZ: 2, genVersion: '1.21.60' };
  const into = add('Isla');
  const from = add('Isla vieja', { sourceFolder: 'C:\\Mundos\\isla' });
  pc.repos.worlds.setRealMap(into.id, referenceOf(smallIndex({ name: 'La de antes' }), SIZE));
  pc.repos.worlds.setRealMap(from.id, referenceOf(smallIndex({ name: 'La última' }), SIZE));
  pc.repos.marks.set(into.id, { ...village, status: 'found' });
  pc.repos.marks.set(from.id, { ...village, status: 'completed' });
  pc.repos.marks.set(from.id, { ...village, type: 'igloo', status: 'missing' });
  const kept = pc.repos.markers.create(from.id, { dim: 'overworld', category: 'base', name: 'Casa', x: 0, z: 0 });
  const gone = pc.repos.markers.create(from.id, { dim: 'overworld', category: 'base', name: 'Pozo', x: 5, z: 5 });
  pc.repos.markers.remove(gone.id);
  const png = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82, 7);
  pc.repos.snapshots.save(from.id, { dim: 'overworld', genVersion: '1.21.60', x0: 0, z0: 0, x1: 8, z1: 8, scale: 1, png });

  // Otro dispositivo sabe que los dos son el mismo.
  const linked = pc.repos.sync.exportState();
  linked.worlds = [{ ...linked.worlds.find((w) => w.id === into.id), aliases: [from.id] }];
  linked.marks = [];
  linked.markers = [];
  linked.deleted = { worlds: [], markers: [], marks: [] };
  const plan = planSync({ local: pc.repos.sync.exportState(), remotes: [{ deviceId: DEVICES[1], state: linked }], now: pc.at() });
  assert.equal(plan.worlds.join.length, 1);
  pc.repos.sync.applyPlan(plan);

  assert.deepEqual(pc.repos.worlds.list().map((w) => [w.id, w.sourceFolder]), [[into.id, 'C:\\Mundos\\isla']]);
  assert.deepEqual(pc.repos.worlds.aliases(into.id), [from.id]);
  assert.equal(pc.repos.worlds.get(into.id).realMap.name, 'La última');
  assert.deepEqual(pc.repos.marks.list(into.id, 'overworld').map((m) => [m.type, m.status]).sort(), [['igloo', 'missing'], ['village', 'completed']]);
  assert.deepEqual(pc.repos.markers.list(into.id).map((m) => m.id), [kept.id]);
  assert.equal(pc.repos.snapshots.list(into.id).length, 1);
  const dead = pc.repos.sync.exportState().deleted;
  assert.deepEqual([dead.worlds, dead.markers.map((t) => [t.id, t.worldId])], [[], [[gone.id, into.id]]]);
  assert.deepEqual(pc.db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('un marcador con el id repetido en otro mundo cambia de id en la base y nada se pisa', () => {
  const pc = open();
  const phone = open('2026-12-22T12:30:00.000Z');
  const w1 = pc.repos.worlds.add({ name: 'Isla', seed: '4242', platform: 'pc', genVersion: '1.21.60' });
  const w2 = phone.repos.worlds.add({ name: 'Isla (importado)', seed: '4242', platform: 'pc', genVersion: '1.21.60' });
  const insert = 'INSERT INTO marker (id, world_id, dim, category, name, x, z, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?)';
  pc.db.prepare(insert).run('m1', w1.id, 'overworld', 'base', 'Casa', w1.createdAt, w1.createdAt);
  phone.db.prepare(insert).run('m1', w2.id, 'overworld', 'base', 'Casa', w1.createdAt, w1.createdAt);
  syncInto(pc, phone);
  syncInto(phone, pc);
  for (const { repos } of [pc, phone]) {
    const ids = [w1, w2].map((w) => repos.markers.list(w.id).map((m) => m.id));
    assert.deepEqual([ids[0], ids[1].length, ids[1][0] !== 'm1'], [['m1'], 1, true]);
    assert.equal(repos.search.query(w2.id, 'casa').length, 1); // la búsqueda sigue al id nuevo
  }
  assert.equal(syncInto(pc, phone).hasWork, false);
});

test('un cambio hecho después de recibir datos de un reloj adelantado queda más nuevo que ellos', () => {
  const ahead = open('2026-12-22T18:00:00.000Z'); // esta PC va 6 horas adelantada
  const here = open('2026-12-22T12:00:00.000Z');
  const village = { dim: 'overworld', type: 'village', predX: 1, predZ: 2, genVersion: '1.21.60' };
  const w = ahead.repos.worlds.add({ name: 'Mundo de prueba', seed: '4242', platform: 'pc', genVersion: '1.21.60' });
  const a = ahead.repos.markers.create(w.id, { dim: 'overworld', category: 'base', name: 'Casa', x: 0, z: 0 });
  const b = ahead.repos.markers.create(w.id, { dim: 'overworld', category: 'base', name: 'Pozo', x: 5, z: 5 });
  ahead.repos.marks.set(w.id, { ...village, status: 'found' });
  ahead.repos.marks.set(w.id, { ...village, type: 'igloo', status: 'found' });
  syncInto(here, ahead);

  // Aquí se cambia todo después de recibirlo, con un reloj que dice una hora anterior.
  here.repos.worlds.update(w.id, { name: 'Renombrado', platform: 'switch' });
  here.repos.markers.update(a.id, { name: 'Casa nueva' });
  here.repos.markers.remove(b.id);
  here.repos.marks.set(w.id, { ...village, status: 'completed' });
  here.repos.marks.clear(w.id, { ...village, type: 'igloo' });
  for (const [target, source] of [[ahead, here], [here, ahead]]) {
    syncInto(target, source);
    const got = target.repos.worlds.get(w.id);
    assert.deepEqual([got.name, got.platform], ['Renombrado', 'switch']);
    assert.deepEqual(target.repos.markers.list(w.id).map((m) => m.name), ['Casa nueva']);
    assert.deepEqual(target.repos.marks.list(w.id, 'overworld').map((m) => [m.type, m.status]), [['village', 'completed']]);
  }

  // Volver a marcar lo que se quitó allá, y borrar el mundo entero, también ganan.
  here.repos.marks.set(w.id, { ...village, type: 'igloo', status: 'found' });
  syncInto(ahead, here);
  assert.equal(ahead.repos.marks.list(w.id, 'overworld').length, 2);
  ahead.repos.markers.create(w.id, { dim: 'overworld', category: 'base', name: 'Torre', x: 9, z: 9 });
  syncInto(here, ahead);
  here.repos.worlds.remove(w.id);
  syncInto(ahead, here);
  assert.deepEqual([here, ahead].map((d) => d.repos.worlds.list().length), [0, 0]);
});

test('las zonas viajan entre dos bases; una versión anterior la mueve sin borrarla, y una forma rara no se pierde', () => {
  const pc = open('2026-12-22T12:00:00.000Z');
  const phone = open('2026-12-22T13:00:00.000Z');
  const area = { shape: 'polygon', points: [[-8, -8], [8, -8], [0, 9]] };
  const w = pc.repos.worlds.add({ name: 'Mundo de prueba', seed: '4242', platform: 'pc', genVersion: '1.21.60' });
  const zone = pc.repos.markers.create(w.id, { dim: 'overworld', category: 'farm', name: 'Granja', x: 100, z: 100, area });
  const plain = pc.repos.markers.create(w.id, { dim: 'overworld', category: 'base', name: 'Casa', x: 0, z: 0 });
  syncInto(phone, pc);
  assert.deepEqual(phone.repos.markers.list(w.id), pc.repos.markers.list(w.id));
  assert.deepEqual([syncInto(phone, pc).hasWork, syncInto(pc, phone).hasWork], [false, false]);

  // Así publica una versión anterior: mueve el marcador y no dice nada del área.
  const old = pc.repos.sync.exportState();
  old.markers = old.markers.map(({ area: _, ...m }) => (m.id === zone.id ? { ...m, x: 500, updatedAt: '2026-12-22T20:00:00.000Z' } : m));
  const from = (state) => phone.repos.sync.applyPlan(planSync({ local: phone.repos.sync.exportState(), remotes: [{ deviceId: DEVICES[1], state }], now: phone.at() }));
  from(old);
  assert.deepEqual([phone.repos.markers.get(zone.id).x, phone.repos.markers.get(zone.id).area], [500, area]);

  // Quitarla sí llega.
  phone.repos.markers.update(zone.id, { area: null });
  syncInto(pc, phone);
  assert.deepEqual([pc.repos.markers.get(zone.id).area, pc.repos.markers.get(zone.id).x], [null, 500]);

  // Una forma que esta versión no conoce, en un marcador que aquí no estaba: se guarda sin decir que no tiene área.
  const newer = JSON.parse(serializeSyncFile(buildSyncFile({ appVersion: '9.0.0', device: { id: DEVICES[1], name: 'X' }, writtenAt: '2026-12-22T21:00:00.000Z', state: pc.repos.sync.exportState() })));
  Object.assign(newer.markers.find((m) => m.id === plain.id), { id: 'estrella', name: 'Estrella', area: { shape: 'star', arms: 5 } });
  from(parseSyncFile(JSON.stringify(newer)).state);
  assert.equal(phone.repos.markers.get('estrella').area, null);
  phone.repos.markers.update('estrella', { name: 'Con otro nombre' });
  const sent = published(phone.repos, DEVICES[0]).markers.find((m) => m.id === 'estrella');
  assert.deepEqual([sent.name, 'area' in sent], ['Con otro nombre', false], 'el dispositivo que la dibujó se la queda');
});
