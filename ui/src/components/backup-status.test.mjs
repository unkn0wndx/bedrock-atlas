import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMockAtlas } from '../api/mock.js';
import { formatDateTime } from './format.js';
import { describeLastBackup, historyNote } from './backup-status.js';

async function read(options) {
  const atlas = createMockAtlas(options);
  const [status, list] = await Promise.all([atlas.backups.status(), atlas.backups.list()]);
  return { atlas, status, list, when: formatDateTime(status.lastBackupAt) };
}

test('el último respaldo dice cuándo fue y qué guardó', async () => {
  const { status, list, when } = await read();
  assert.deepEqual(describeLastBackup(status, list), { state: 'ok', headline: when, notes: ['Correcto · 3 mundos · 17 marcadores'] });
  assert.equal(describeLastBackup(status, null).state, 'ok', 'mientras se lee la lista');
  assert.equal(describeLastBackup(status, list, new Date(Date.parse(status.lastBackupAt) + 5_000)).headline, 'Hace un momento');
  assert.equal(describeLastBackup(null, null).state, 'none');
});

test('si el archivo del último ya no se puede leer, no dice que está correcto', async () => {
  const { status, list, when } = await read();
  const broken = list.map((b, i) => (i === 0 ? { ...b, summary: null, problem: 'El archivo está dañado.' } : b));
  assert.deepEqual(describeLastBackup(status, broken), { state: 'warn', headline: when, notes: ['El archivo está dañado.', 'Haz otro con «Respaldar ahora».'] });
  // El dañado de otro día no cambia lo que se dice del último.
  assert.ok(list.some((b) => b.problem));
});

test('sin la carpeta lo dice, y no se pierde de vista cuándo fue el último', async () => {
  const { status, list, when } = await read({ missingBackupFolder: true });
  assert.deepEqual(describeLastBackup(status, list), { state: 'error', headline: 'No está la carpeta', notes: [`El último que se guardó bien: ${when}.`] });
});

test('si falló, dice por qué y cuál fue el último bueno', async () => {
  const { status, when } = await read();
  const failed = { ...status, lastResult: 'error', lastError: 'Sin espacio.' };
  assert.deepEqual(describeLastBackup(failed, []).notes, ['Sin espacio.', `El último que se guardó bien: ${when}.`]);
  assert.deepEqual(describeLastBackup({ ...failed, lastBackupAt: null }, []).notes, ['Sin espacio.']);
  assert.equal(describeLastBackup({ ...status, lastBackupAt: null, lastResult: null }, []).headline, 'Todavía no hay');
});

test('el historial cuenta aparte los que no se pueden leer', async () => {
  const { list } = await read();
  assert.equal(historyNote(list, 30), '7 copias · 2 no se pueden leer · 2 de 30 automáticas de esta PC');
  const good = list.filter((b) => !b.problem);
  assert.equal(historyNote(good, 30), '5 copias · 1 de 30 automáticas de esta PC');
  assert.equal(historyNote([list.find((b) => b.problem)], 30), '1 copia · 1 no se puede leer · 0 de 30 automáticas de esta PC');
});
