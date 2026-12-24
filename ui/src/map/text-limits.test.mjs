import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createRepositories, migrate } from '../../../core/db/index.mjs';
import { NAME_MAX, NOTE_MAX, limitHint } from './text-limits.mjs';

test('los topes de los campos son los de la base de datos', () => {
  const db = new DatabaseSync(':memory:');
  migrate(db);
  let n = 0;
  const repos = createRepositories(db, { now: () => new Date('2026-12-23T12:00:00.000Z'), newId: () => `id-${++n}` });
  const world = repos.worlds.add({ name: 'Mundo de prueba', seed: '4242', platform: 'pc', genVersion: '1.21.60' });

  const mark = { dim: 'overworld', type: 'village', predX: 8, predZ: 8, status: 'found', genVersion: '1.21.60' };
  assert.equal(repos.marks.set(world.id, { ...mark, note: 'x'.repeat(NOTE_MAX) }).note.length, NOTE_MAX);
  assert.throws(() => repos.marks.set(world.id, { ...mark, note: 'x'.repeat(NOTE_MAX + 1) }), /demasiado texto/);

  const marker = { dim: 'overworld', category: 'base', name: 'Base', x: 0, z: 0 };
  const full = { ...marker, name: 'n'.repeat(NAME_MAX), note: 'x'.repeat(NOTE_MAX), contents: 'x'.repeat(NOTE_MAX) };
  assert.equal(repos.markers.create(world.id, full).name.length, NAME_MAX);
  assert.throws(() => repos.markers.create(world.id, { ...marker, name: 'n'.repeat(NAME_MAX + 1) }), /demasiado texto/);
  assert.throws(() => repos.markers.create(world.id, { ...marker, note: 'x'.repeat(NOTE_MAX + 1) }), /demasiado texto/);
  assert.throws(() => repos.markers.create(world.id, { ...marker, contents: 'x'.repeat(NOTE_MAX + 1) }), /demasiado texto/);
  db.close();
});

test('avisa cuando queda poco espacio', () => {
  assert.equal(limitHint(100), null);
  assert.equal(limitHint(4900), 'Te quedan 100 letras.');
  assert.equal(limitHint(4999), 'Te queda 1 letra.');
  assert.equal(limitHint(5000),'Llegaste al máximo de 5,000 letras.');
});
