import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSyncStore, describeSync, syncFailure, syncPollDelay } from './sync-status.js';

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
  joined: [],
};
const texts = (devices, now = NOW) => describeSync({ ...base, devices }, now).devices.map((d) => [d.text, d.warn]);
const flush = () => new Promise((done) => setImmediate(done));

test('describeSync dice el estado en palabras simples', () => {
  assert.deepEqual(describeSync(base, NOW), {
    tone: 'ok',
    text: 'Sincronizado hace 2 min',
    devices: [{ id: base.devices[0].deviceId, warn: false, text: 'Teléfono: actualizado hace 5 min' }],
    joined: [],
  });
  assert.equal(describeSync({ ...base, lastSyncAt: null }, NOW).text, 'Todavía no se sincroniza');
  assert.equal(describeSync({ ...base, state: 'off', folder: null }, NOW).tone, 'muted');
  assert.equal(describeSync({ ...base, state: 'syncing' }, NOW).text, 'Sincronizando…');
  assert.deepEqual(describeSync({ ...base, state: 'error', lastError: 'No se encontró la carpeta.' }, NOW).text, 'No se encontró la carpeta.');
  assert.deepEqual(describeSync(null), { tone: 'muted', text: '', devices: [], joined: [] });
});

test('sin otros dispositivos no dice que todo está bien: pregunta si se eligió la misma carpeta', () => {
  const alone = describeSync({ ...base, devices: [] }, NOW);
  assert.equal(alone.tone, 'muted');
  assert.equal(alone.text, 'Sincronizado hace 2 min. Solo está este dispositivo. ¿Elegiste la misma carpeta en el otro?');
});

test('un dispositivo que no se pudo usar se dice con su nombre, y el estado deja de verse bien', () => {
  const broken = { deviceId: 'x', name: 'Tableta', updatedAt: null, problem: 'El archivo está incompleto.' };
  const result = describeSync({ ...base, devices: [...base.devices, broken] }, NOW);
  assert.equal(result.tone, 'warn');
  assert.deepEqual(result.devices.map((d) => [d.text, d.warn]), [['Teléfono: actualizado hace 5 min', false], ['Tableta: El archivo está incompleto.', true]]);
  assert.deepEqual(texts([{ ...broken, name: null }]), [['Otro dispositivo: El archivo está incompleto.', true]]);
});

test('avisa si un dispositivo lleva días sin cambios, y deja de avisar si parece que ya no se usa', () => {
  const at = (days) => [{ ...base.devices[0], updatedAt: new Date(NOW.getTime() - days * 86_400_000).toISOString() }];
  assert.deepEqual(texts(at(2)), [['Teléfono: actualizado hace 2 días', false]]);
  assert.deepEqual(texts(at(5)), [['Teléfono: sin cambios desde hace 5 días. Si lo usaste después, abre ahí la app y revisa su sincronización.', true]]);
  assert.deepEqual(texts(at(90)), [['Teléfono: sin cambios desde hace 3 meses', false]]);
  // Un reloj adelantado no da textos raros.
  assert.deepEqual(texts(at(-1)), [['Teléfono: actualizado hace un momento', false]]);
});

test('dice qué mundos se juntaron', () => {
  assert.deepEqual(describeSync({ ...base, joined: [{ name: 'Isla vieja', into: 'Isla' }, { name: 'Cueva', into: 'Cueva' }] }, NOW).joined, [
    'Los mundos «Isla vieja» y «Isla» eran el mismo en tus otros dispositivos: quedaron juntos en «Isla».',
    'Tenías dos veces el mundo «Cueva» y en tus otros dispositivos era uno solo: quedaron juntos.',
  ]);
});

test('el aviso fuera de Ajustes sale solo si falló, y no parpadea mientras se reintenta', () => {
  const failed = { ...base, state: 'error', lastError: 'No se encuentra la carpeta.' };
  assert.equal(syncFailure(failed), 'No se encuentra la carpeta.');
  assert.equal(syncFailure({ ...failed, state: 'syncing' }), 'No se encuentra la carpeta.');
  assert.equal(syncFailure({ ...failed, state: 'off', folder: null }), null);
  assert.equal(syncFailure(base), null);
  assert.equal(syncFailure(null), null);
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
