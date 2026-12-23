import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSyncStore, describeSync, syncPollDelay } from './sync-status.js';

const NOW = new Date('2026-12-22T21:05:00.000Z');
const base = {
  state: 'idle',
  folder: 'C:\\Users\\Usuario\\OneDrive\\Bedrock Atlas\\Sincronización',
  suggestedFolder: null,
  deviceId: '11111111-1111-4111-8111-111111111111',
  deviceName: 'PC de la sala',
  lastSyncAt: '2026-12-22T21:03:00.000Z',
  lastError: null,
  revision: 0,
  lastChanges: null,
  devices: [{ deviceId: '22222222-2222-4222-8222-222222222222', name: 'Teléfono', updatedAt: '2026-12-22T21:00:00.000Z', problem: null }],
};
const flush = () => new Promise((done) => setImmediate(done));

test('describeSync dice el estado en palabras simples', () => {
  assert.deepEqual(describeSync(base, NOW), { tone: 'ok', text: 'Sincronizado hace 2 min · Otros dispositivos: Teléfono', problems: [] });
  assert.equal(describeSync({ ...base, devices: [] }, NOW).text, 'Sincronizado hace 2 min · Todavía no hay otros dispositivos en la carpeta');
  assert.equal(describeSync({ ...base, lastSyncAt: null }, NOW).text.startsWith('Todavía no se sincroniza'), true);
  assert.equal(describeSync({ ...base, state: 'off', folder: null }, NOW).tone, 'muted');
  assert.equal(describeSync({ ...base, state: 'syncing' }, NOW).text, 'Sincronizando…');
  assert.deepEqual(describeSync({ ...base, state: 'error', lastError: 'No se encontró la carpeta.' }, NOW).text, 'No se encontró la carpeta.');
  const withProblem = describeSync(
    { ...base, devices: [...base.devices, { deviceId: 'x', name: 'Tableta', updatedAt: null, problem: 'El archivo está incompleto.' }] },
    NOW,
  );
  assert.equal(withProblem.text, 'Sincronizado hace 2 min · Otros dispositivos: Teléfono');
  assert.deepEqual(withProblem.problems, ['No se pudo leer lo de «Tableta»: El archivo está incompleto.']);
  assert.deepEqual(describeSync({ ...base, devices: [{ deviceId: 'y', name: null, updatedAt: null, problem: 'El archivo está dañado.' }] }, NOW).problems, [
    'No se pudo leer el archivo de otro dispositivo: El archivo está dañado.',
  ]);
  assert.deepEqual(describeSync(null), { tone: 'muted', text: '', problems: [] });
});

test('el store pregunta seguido solo mientras sincroniza, y "Sincronizar ahora" muestra el resultado', async () => {
  const timers = [];
  let current = { ...base };
  const api = {
    status: async () => current,
    now: async () => {
      current = { ...current, revision: current.revision + 1, lastChanges: { worlds: 1, marks: 0, markers: 0, removed: 0 } };
      return current;
    },
  };
  const store = createSyncStore(api, { setTimer: (fn, ms) => timers.push(ms), clearTimer: () => {} });
  assert.equal(store.available, true);
  const off = store.subscribe(() => {});
  await flush();
  assert.equal(store.getSnapshot().revision, 0);
  assert.equal(timers.at(-1), syncPollDelay('idle'));

  const pending = store.syncNow();
  assert.equal(store.getSnapshot().state, 'syncing');
  assert.equal(timers.at(-1), syncPollDelay('syncing'));
  await pending;
  assert.equal(store.getSnapshot().revision, 1);
  off();

  const failing = createSyncStore({ status: async () => base, now: async () => Promise.reject(new Error('La sincronización está apagada')) }, { setTimer: () => 0, clearTimer: () => {} });
  await failing.syncNow();
  assert.equal(failing.getSnapshot().state, 'error');
  assert.equal(failing.getSnapshot().lastError, 'La sincronización está apagada');

  // Sin sync en la API (una plataforma que todavía no la tiene) no pregunta nada.
  const none = createSyncStore(undefined, { setTimer: () => assert.fail('no debe programar'), clearTimer: () => {} });
  none.subscribe(() => {});
  assert.equal(none.available, false);
  assert.equal(none.getSnapshot(), null);
});
