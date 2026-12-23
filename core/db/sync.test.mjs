// Lápidas y sincronización sobre SQLite real (en memoria): lo que se borra deja lápida,
// y aplicar un plan conserva las fechas de los otros dispositivos.

import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { buildSyncFile, parseSyncFile, planSync, serializeSyncFile } from '../sync/index.mjs';
import { createRepositories, migrate } from './index.mjs';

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
  assert.deepEqual(phone.repos.sync.exportState().deleted.markers, [{ id: m.id, deletedAt }]);
  assert.equal(syncInto(phone, pc).hasWork, false);
});
