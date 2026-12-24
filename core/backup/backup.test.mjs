import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createRepositories, migrate } from '../db/index.mjs';
import {
  backupsToRotate,
  compareNewestFirst,
  formatBackupName,
  isEmptySummary,
  isOwnBackup,
  lastAutoBackupAt,
  parseBackupName,
  readBackupSummary,
  shouldAutoBackup,
  shouldAutoBackupWhileOpen,
} from './index.mjs';

const HOUR = 3600 * 1000;
const PC = { id: '0b7f6c1e-3d2a-4c5b-9e8f-7a6b5c4d3e2f', name: 'PC de la sala' };
const LAPTOP = { id: 'a1b2c3d4-0000-4000-8000-000000000000', name: 'Laptop' };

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

test('el nombre dice de qué dispositivo es, y los nombres viejos se siguen leyendo', () => {
  const at = new Date(2026, 11, 22, 21, 5, 0);
  const id = formatBackupName(at, 'pre-delete', 2, PC);
  assert.equal(id, 'atlas-2026-12-22T21-05-00-pre-delete-2_PC de la sala_0b7f6c1e.db');
  const parsed = parseBackupName(id);
  assert.deepEqual([parsed.kind, parsed.seq, parsed.device], ['pre-delete', 2, { tag: '0b7f6c1e', name: 'PC de la sala' }]);
  assert.equal(isOwnBackup(parsed, PC.id), true);
  assert.equal(isOwnBackup(parsed, LAPTOP.id), false);

  const old = parseBackupName('atlas-2026-12-22T21-05-00-auto.db');
  assert.equal(old.device, null);
  assert.equal(isOwnBackup(old, PC.id), false, 'un nombre viejo puede ser de cualquiera');
  assert.throws(() => formatBackupName(at, 'auto', 1, { id: 'otro', name: 'x' }), /Id de dispositivo/);
});

test('el nombre del dispositivo siempre sirve como nombre de archivo', () => {
  const at = new Date(2026, 11, 22, 21, 5, 0);
  const nameOf = (name) => {
    const id = formatBackupName(at, 'auto', 1, { ...PC, name });
    assert.doesNotMatch(id, /[\\/:*?"<>|\u0000-\u001f]/, id);
    const parsed = parseBackupName(id);
    assert.equal(parsed?.device.tag, '0b7f6c1e', id);
    return parsed.device.name;
  };
  assert.equal(nameOf('PC_de_Ana_a1b2c3d4'), 'PC_de_Ana_a1b2c3d4');
  assert.equal(nameOf('..\\..\\casa: "cuarto"/1'), '..-..-casa- -cuarto--1');
  assert.equal(nameOf('Computación 🎮'), 'Computación 🎮');
  assert.equal(nameOf('x'.repeat(39) + '🎮🎮').length, 41, 'no parte un emoji a la mitad');
  assert.equal(nameOf(' \n '), 'PC');
  // Copias que hacen OneDrive o el Explorador, y rutas: no son respaldos.
  for (const name of [
    'atlas-2026-12-22T21-05-00-auto-LAPTOP.db',
    'atlas-2026-12-22T21-05-00-auto_PC_0b7f6c1e-LAPTOP.db',
    'atlas-2026-12-22T21-05-00-auto_PC_0b7f6c1e (1).db',
    'atlas-2026-12-22T21-05-00-auto_PC_0B7F6C1.db',
    'atlas-2026-12-22T21-05-00-auto_..\\x_0b7f6c1e.db',
    'atlas-2026-12-22T21-05-00-auto_../x_0b7f6c1e.db',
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

test('la rotación solo borra automáticos de este dispositivo, los más viejos', () => {
  const day = (d, kind, device = PC) => parseBackupName(formatBackupName(new Date(2026, 11, d, 20, 0, 0), kind, 1, device));
  const backups = [day(1, 'auto'), day(2, 'manual'), day(3, 'auto'), day(4, 'pre-gen-change'), day(5, 'auto'), day(6, 'pre-restore'), day(7, 'auto')];
  const made = day(7, 'auto').id;
  assert.deepEqual(backupsToRotate(backups, 2, PC.id, made), [day(3, 'auto').id, day(1, 'auto').id]);
  assert.deepEqual(backupsToRotate(backups, 30, PC.id, made), []);
  // Nunca se queda sin el último automático.
  assert.deepEqual(backupsToRotate(backups, 0, PC.id, made), [day(5, 'auto').id, day(3, 'auto').id, day(1, 'auto').id]);
  // Los de otro dispositivo y los de nombre viejo (de no se sabe quién) ni se borran ni ocupan lugar.
  const shared = [...backups, day(8, 'auto', LAPTOP), day(9, 'auto', LAPTOP), day(10, 'auto', null), day(11, 'auto', null)];
  assert.deepEqual(backupsToRotate(shared, 2, PC.id, made), [day(3, 'auto').id, day(1, 'auto').id]);
  assert.deepEqual(backupsToRotate(shared, 1, LAPTOP.id, day(9, 'auto', LAPTOP).id), [day(8, 'auto', LAPTOP).id]);
});

test('con el reloj mal, la rotación no borra el respaldo recién hecho', () => {
  const day = (d) => parseBackupName(formatBackupName(new Date(2026, 11, d, 20, 0, 0), 'auto', 1, PC));
  const backups = [day(10), day(11), day(12), day(13)];
  // Reloj atrasado: el nuevo parece el más viejo. Ni él ni los que parecen del futuro se borran.
  assert.deepEqual(backupsToRotate([...backups, day(1)], 2, PC.id, day(1).id), []);
  // Los que siguen se van turnando entre ellos.
  assert.deepEqual(backupsToRotate([...backups, day(1), day(2), day(3)], 2, PC.id, day(3).id), [day(1).id]);
  // Si el recién hecho no se ve en la carpeta, no se sabe qué sobra.
  assert.deepEqual(backupsToRotate(backups, 1, PC.id, day(20).id), []);
});

test('el último automático es el de este dispositivo y nunca uno del futuro', () => {
  const now = new Date(2026, 11, 22, 21, 0, 0);
  const auto = (d, device, kind = 'auto') => parseBackupName(formatBackupName(new Date(2026, 11, d, 20, 0, 0), kind, 1, device));
  const last = (list) => lastAutoBackupAt(list, { deviceId: PC.id, now });
  assert.equal(last([]), null);
  assert.equal(last([auto(22, LAPTOP), auto(21, null), auto(22, PC, 'manual')]), null);
  const list = [auto(18, PC), auto(22, LAPTOP), auto(20, PC), auto(19, PC)];
  assert.equal(last(list).getTime(), new Date(2026, 11, 20, 20, 0, 0).getTime());
  assert.equal(last([...list, auto(30, PC)]).getTime(), new Date(2026, 11, 20, 20, 0, 0).getTime(), 'el reloj estuvo adelantado');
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

test('con la app abierta solo toca si hay algo sin respaldar', () => {
  const now = new Date(2026, 11, 22, 21, 0, 0);
  const ago = (h) => new Date(now.getTime() - h * HOUR);
  const check = (schedule, lastAutoAt, changed) =>
    shouldAutoBackupWhileOpen({ schedule, now, lastAutoAt, changedSinceLastBackup: changed });

  assert.equal(check('daily-on-close', ago(30), true), true, 'el cierre anterior no respaldó');
  assert.equal(check('daily-on-close', ago(30), false), false, 'el último respaldo ya tiene todo');
  assert.equal(check('daily-on-close', ago(5), true), false);
  assert.equal(check('weekly', ago(24 * 8), true), true);
  assert.equal(check('on-change', ago(1), true), false, 'sin llenar la carpeta de copias');
  assert.equal(check('on-change', ago(4), true), true);
  assert.equal(check('on-change', null, true), true);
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
