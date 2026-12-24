import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStorageCare } from './storage-care.mjs';

/** Un sistema que contesta lo que diga `answers`, en orden (se queda con la última). */
function fakeStorage(answers, { already = false } = {}) {
  const asked = [];
  return {
    asked,
    persisted: async () => already,
    persist: async () => {
      asked.push(1);
      return answers.length > 1 ? answers.shift() : answers[0];
    },
  };
}

test('recuerda lo que contestó el sistema y lo anota en el registro', async () => {
  const log = [];
  const granted = createStorageCare(fakeStorage([true]), { log: (m) => log.push(m) });
  granted.ask();
  assert.equal(await granted.status(), true);
  const denied = createStorageCare(fakeStorage([false]), { log: (m) => log.push(m) });
  denied.ask();
  assert.equal(await denied.status(), false);
  assert.deepEqual(log.map((m) => m.split(': ')[1]), ['concedida', 'no concedida']);
});

test('si ya lo había concedido, no lo vuelve a pedir', async () => {
  const storage = fakeStorage([false], { already: true });
  const care = createStorageCare(storage, { log: () => {} });
  care.ask();
  care.onSaved();
  assert.equal(await care.status(), true);
  assert.equal(storage.asked.length, 0);
});

test('si dijo que no, se pide otra vez cuando ya hay datos, una sola vez', async () => {
  const storage = fakeStorage([false, true]);
  const care = createStorageCare(storage, { log: () => {} });
  care.ask();
  assert.equal(await care.status(), false);
  care.onSaved();
  care.onSaved();
  assert.equal(await care.status(), true);
  care.onSaved();
  await care.status();
  assert.equal(storage.asked.length, 2);
});

test('sin respuesta, con un error o sin esa función no se sabe, y nadie se queda esperando', async () => {
  const options = { log: () => {}, answerMs: 5 };
  const cases = [
    undefined,
    {},
    { persist: () => new Promise(() => {}) },
    { persist: async () => { throw new Error('no se puede'); } },
  ];
  for (const storage of cases) {
    const care = createStorageCare(/** @type {any} */ (storage), options);
    care.ask();
    assert.equal(await care.status(), null);
  }
});
