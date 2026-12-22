import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createRepositories, migrate } from '../db/index.mjs';
import {
  backupsToRotate,
  compareNewestFirst,
  formatBackupName,
  isEmptySummary,
  parseBackupName,
  readBackupSummary,
  shouldAutoBackup,
} from './index.mjs';

const HOUR = 3600 * 1000;

test('el nombre del respaldo dice la fecha local y el tipo', () => {
  const at = new Date(2026, 11, 22, 21, 5, 0);
  assert.equal(formatBackupName(at, 'auto'), 'atlas-2026-12-22T21-05-00-auto.db');
  assert.equal(formatBackupName(at, 'pre-gen-change', 2), 'atlas-2026-12-22T21-05-00-pre-gen-change-2.db');
  assert.equal(formatBackupName(new Date(2027, 0, 3, 7, 8, 9), 'manual'), 'atlas-2027-01-03T07-08-09-manual.db');
  assert.throws(() => formatBackupName(at, 'semanal'), /Tipo de respaldo no válido/);
});

test('lee el nombre de vuelta y rechaza archivos que no son respaldos', () => {
  for (const kind of ['auto', 'manual', 'pre-restore', 'pre-migration', 'pre-gen-change']) {
    const at = new Date(2026, 11, 22, 21, 5, 7);
    const parsed = parseBackupName(formatBackupName(at, kind, 3));
    assert.equal(parsed.kind, kind);
    assert.equal(parsed.seq, 3);
    assert.equal(parsed.createdAt.getTime(), at.getTime());
  }
  assert.equal(parseBackupName('atlas-2026-12-22T21-05-00-auto.db').seq, 1);
  for (const name of [
    'atlas.db',
    'atlas-2026-12-22T21-05-00-auto.db.tmp',
    'atlas-2026-12-22T21-05-00-semanal.db',
    'atlas-2026-02-31T21-05-00-auto.db',
    'atlas-2026-12-22T25-05-00-auto.db',
    '../atlas-2026-12-22T21-05-00-auto.db',
    'notas.txt',
  ]) {
    assert.equal(parseBackupName(name), null, name);
  }
});

test('ordena del más nuevo al más viejo, también dentro del mismo segundo', () => {
  const at = new Date(2026, 11, 22, 21, 5, 0);
  const items = [
    parseBackupName(formatBackupName(at, 'auto')),
    parseBackupName(formatBackupName(new Date(at.getTime() + 60_000), 'auto')),
    parseBackupName(formatBackupName(at, 'auto', 2)),
  ];
  assert.deepEqual(items.sort(compareNewestFirst).map((b) => b.id), [
    'atlas-2026-12-22T21-06-00-auto.db',
    'atlas-2026-12-22T21-05-00-auto-2.db',
    'atlas-2026-12-22T21-05-00-auto.db',
  ]);
});

test('la rotación solo borra automáticos, los más viejos', () => {
  const day = (d, kind) => parseBackupName(formatBackupName(new Date(2026, 11, d, 20, 0, 0), kind));
  const backups = [day(1, 'auto'), day(2, 'manual'), day(3, 'auto'), day(4, 'pre-gen-change'), day(5, 'auto'), day(6, 'pre-restore'), day(7, 'auto')];
  assert.deepEqual(backupsToRotate(backups, 2), [day(3, 'auto').id, day(1, 'auto').id]);
  assert.deepEqual(backupsToRotate(backups, 30), []);
  // Nunca se queda sin el último automático.
  assert.deepEqual(backupsToRotate(backups, 0), [day(5, 'auto').id, day(3, 'auto').id, day(1, 'auto').id]);
});

test('cuándo toca un respaldo automático', () => {
  const now = new Date(2026, 11, 22, 21, 0, 0);
  const ago = (h) => new Date(now.getTime() - h * HOUR);
  const check = (schedule, lastAutoAt, changed = false) =>
    shouldAutoBackup({ schedule, now, lastAutoAt, changedSinceLastBackup: changed });

  assert.equal(check('daily-on-close', null), true);
  assert.equal(check('daily-on-close', ago(19)), false);
  assert.equal(check('daily-on-close', ago(20)), true);
  assert.equal(check('daily-on-close', ago(30).toISOString()), true);
  assert.equal(check('weekly', ago(24 * 6)), false);
  assert.equal(check('weekly', ago(24 * 7)), true);
  assert.equal(check('on-change', ago(1), true), true);
  assert.equal(check('on-change', null, false), false);
  assert.equal(check('manual', null, true), false);
});

test('el resumen cuenta mundos, marcadores, marcas y fotos', () => {
  const db = new DatabaseSync(':memory:');
  assert.deepEqual(readBackupSummary(db), { worlds: 0, markers: 0, marks: 0, snapshots: 0 });
  migrate(db);
  assert.ok(isEmptySummary(readBackupSummary(db)));
  const repos = createRepositories(db);
  const w = repos.worlds.add({ name: 'Mundo de prueba', seed: '1', platform: 'pc', genVersion: '1.21.60' });
  repos.markers.create(w.id, { dim: 'overworld', category: 'base', name: 'Casa', x: 0, z: 0 });
  repos.markers.create(w.id, { dim: 'overworld', category: 'farm', name: 'Granja', x: 5, z: 0 });
  repos.marks.set(w.id, { dim: 'overworld', type: 'village', predX: 0, predZ: 0, status: 'found', genVersion: '1.21.60' });
  const summary = readBackupSummary(db);
  assert.deepEqual(summary, { worlds: 1, markers: 2, marks: 1, snapshots: 0 });
  assert.equal(isEmptySummary(summary), false);
});
