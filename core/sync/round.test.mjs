// Lo que se decide en cada vuelta de sincronización sin tocar la carpeta (core/sync/round.mjs).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { onePerDevice, safetyKindFor, withConflicts } from './round.mjs';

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
