// Con la base de datos y la sincronización de verdad: un marcador recuperado tiene que quedar una
// sola vez y completo en todos los dispositivos.

import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createRepositories, migrate } from '../../../core/db/index.mjs';
import { buildSyncFile, parseSyncFile, planSync, serializeSyncFile } from '../../../core/sync/index.mjs';
import { markerCopy, withMarkerId } from './marker-undo.mjs';

const PC = 'aaaaaaaa-0000-4000-8000-000000000001';
const PHONE = 'bbbbbbbb-0000-4000-8000-000000000002';

function open(id, start) {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: true });
  migrate(db);
  let t = Date.parse(start);
  const repos = createRepositories(db, { now: () => new Date((t += 1000)) });
  return { id, repos, at: () => new Date(t).toISOString() };
}

function sync(target, source) {
  const file = buildSyncFile({ appVersion: '0.1.0', device: { id: source.id, name: 'X' }, writtenAt: source.at(), state: source.repos.sync.exportState() });
  const remote = { deviceId: source.id, state: parseSyncFile(serializeSyncFile(file)).state };
  target.repos.sync.applyPlan(planSync({ local: target.repos.sync.exportState(), remotes: [remote], now: target.at() }));
}

const CHEST = { dim: 'nether', category: 'storage', name: 'Bodega', x: 10, y: 70, z: -20, color: 'red', icon: 'chest', note: 'Junto al portal', contents: 'Diamantes', photos: [{ id: '0123456789abcdef0123456789abcdef', width: 2560, height: 1440, sizeBytes: 400_000 }], hidden: true, area: { shape: 'polygon', points: [[-8, -8], [8, -8], [0, 9]] } };
const data = (m) => markerCopy(m);

function start() {
  const pc = open(PC, '2026-12-22T12:00:00.000Z');
  const phone = open(PHONE, '2026-12-22T12:30:00.000Z');
  const world = pc.repos.worlds.add({ name: 'Mundo de prueba', seed: '4242', platform: 'pc', genVersion: '1.21.60' });
  const marker = pc.repos.markers.create(world.id, CHEST);
  sync(phone, pc);
  assert.equal(phone.repos.markers.list(world.id).length, 1);
  return { pc, phone, world, marker };
}

test('un marcador recuperado vuelve completo y uno solo en los dos dispositivos', () => {
  const { pc, phone, world, marker } = start();
  pc.repos.markers.remove(marker.id);
  const back = pc.repos.markers.create(world.id, markerCopy(marker));
  sync(phone, pc);
  sync(pc, phone);
  for (const { repos } of [pc, phone]) {
    const list = repos.markers.list(world.id);
    assert.deepEqual(list.map((m) => m.id), [back.id]);
    assert.deepEqual(data(list[0]), CHEST);
  }
});

test('también si el otro dispositivo ya se había enterado del borrado', () => {
  const { pc, phone, world, marker } = start();
  pc.repos.markers.remove(marker.id);
  sync(phone, pc);
  assert.deepEqual(phone.repos.markers.list(world.id), []);
  pc.repos.markers.create(world.id, markerCopy(marker));
  sync(phone, pc);
  sync(pc, phone);
  for (const { repos } of [pc, phone]) assert.deepEqual(repos.markers.list(world.id).map(data), [CHEST]);
});

test('lo que usaba el marcador borrado pasa a usar el recuperado', () => {
  const nether = { id: 'nether', fromId: 'viejo', toId: 'otro' };
  assert.deepEqual(withMarkerId(nether, 'viejo', 'nuevo'), { id: 'nether', fromId: 'nuevo', toId: 'otro' });
  const here = { me: null, dest: { dim: 'nether', x: 1, z: 2, markerId: 'viejo' } };
  assert.equal(withMarkerId(here, 'viejo', 'nuevo').dest.markerId, 'nuevo');
  assert.equal(withMarkerId(here, 'x', 'nuevo'), here);
  assert.equal(withMarkerId(null, 'x', 'nuevo'), null);
});
