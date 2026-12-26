// Lo que se decide en cada vuelta de sincronización sin tocar la carpeta (core/sync/round.mjs).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { oldInstalls, onePerDevice, parseInstallRecord, safetyKindFor, withConflicts } from './round.mjs';

const at = (hour) => ({ writtenAt: `2026-12-22T${hour}:00:00.000Z` });
const entry = (deviceId, extra) => ({ deviceId, copy: false, file: null, problem: null, ...extra });

test('las copias de un dispositivo se juntan: manda el nombre de la que se escribió al último, y ninguna se descarta', () => {
  const old = at('08');
  const recent = at('09');
  assert.deepEqual(onePerDevice([entry('a', { file: old }), entry('a', { copy: true, file: recent }), entry('b', { file: old })]), [
    { deviceId: 'a', file: recent, files: [recent, old], problem: null },
    { deviceId: 'b', file: old, files: [old], problem: null },
  ]);
  assert.equal(onePerDevice([entry('a', { copy: true, file: old }), entry('a', { file: recent })])[0].file, recent);
});

test('una copia dañada no estorba; si el que no se puede leer es el principal, se dice', () => {
  const file = at('08');
  assert.deepEqual(onePerDevice([entry('a', { copy: true, problem: 'dañado' }), entry('a', { file })]), [{ deviceId: 'a', file, files: [file], problem: null }]);
  assert.deepEqual(onePerDevice([entry('a', { copy: true, file }), entry('a', { problem: 'a medias' })]), [{ deviceId: 'a', file, files: [file], problem: 'a medias' }]);
  assert.deepEqual(onePerDevice([entry('a', { copy: true, file })]), [{ deviceId: 'a', file, files: [file], problem: null }]);
  assert.deepEqual(onePerDevice([entry('a', { copy: true, problem: 'dañado' })]), [{ deviceId: 'a', file: null, files: [], problem: 'dañado' }]);
});

test('antes de juntar dos mundos en uno se hace la misma copia que antes de borrar', () => {
  const plan = (extra) => /** @type {any} */ ({ hasWork: true, genChanges: [], worlds: { remove: [], join: [], ...extra } });
  assert.equal(safetyKindFor(plan({})), null);
  assert.equal(safetyKindFor(plan({ join: [{}] })), 'pre-sync');
  assert.equal(safetyKindFor(plan({ remove: [{}] })), 'pre-sync');
});

test('los mundos que no se pudieron unir se dicen en el dispositivo que los trae', () => {
  const device = (deviceId, problem = null) => ({ deviceId, name: deviceId, updatedAt: null, problem });
  const conflict = (deviceId, name) => ({ deviceId, worldId: 'w', name });
  const devices = [device('a'), device('b'), device('c', 'a medias')];
  assert.equal(withConflicts(devices, []), devices);
  const [a, b, c] = withConflicts(devices, [conflict('a', 'Isla'), conflict('a', 'Isla'), conflict('c', 'Cueva'), conflict(null, 'Local')]);
  assert.match(a.problem, /^El mundo «Isla» no se unió/);
  assert.equal(b.problem, null);
  assert.equal(c.problem, 'a medias');
  assert.match(withConflicts(devices, [conflict('b', 'Isla'), conflict('b', 'Cueva')])[1].problem, /^Los mundos «Isla» y «Cueva» no se unieron/);
});

test('una instalación anterior: el mismo nombre, de antes de esta y con más de un día sin cambios', () => {
  const now = new Date('2026-12-26T12:00:00.000Z');
  const record = { since: '2026-12-26T11:00:00.000Z', gone: [] };
  const file = (writtenAt, name = 'Teléfono', worlds = []) => /** @type {any} */ ({ writtenAt, device: { name }, state: { worlds } });
  const read = (deviceId, ...files) => ({ deviceId, file: files[0] ?? null, files, problem: null });
  const found = (entries, { devices = [], ...more } = {}) => oldInstalls(entries, devices, { deviceName: 'Teléfono', now, record, ...more }).map((e) => e.deviceId);
  const old = '2026-12-24T12:00:00.000Z';

  assert.deepEqual(found([read('a', file(old)), read('b', file(old, 'PC-SALA'))]), ['a']);
  assert.deepEqual(found([read('a', file('2026-12-26T10:00:00.000Z'))]), [], 'dejó cambios hace poco: puede ser otro teléfono en uso');
  assert.deepEqual(found([read('a', file(old))], { record: { since: '2026-12-23T00:00:00.000Z', gone: [] } }), [], 'es más nuevo que esta instalación');
  assert.deepEqual(found([read('a', file(old))], { record: { ...record, gone: ['a'] } }), [], 'ya se quitó y volvió: está en uso');
  // Lo que no se entendió no se quita.
  assert.deepEqual(found([read('a')]), []);
  assert.deepEqual(found([read('a', file(old))], { devices: [{ deviceId: 'a', name: 'Teléfono', updatedAt: old, problem: 'a medias' }] }), []);
  assert.deepEqual(found([read('a', file(old, 'Teléfono', [{ realMapUnread: true }]))]), []);
});

test('lo guardado de las instalaciones: si no se entiende, es como si no hubiera', () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const since = '2026-12-26T11:00:00.000Z';
  assert.deepEqual(parseInstallRecord(JSON.stringify({ since, gone: [id, 'x', 3] })), { since, gone: [id] });
  for (const bad of [null, '', '{', 'null', '[]', '{"since":"ayer","gone":[]}', JSON.stringify({ since })]) assert.equal(parseInstallRecord(bad), null, String(bad));
});
