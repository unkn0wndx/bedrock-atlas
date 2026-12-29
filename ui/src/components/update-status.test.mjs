import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createUpdateStore, describeUpdate, pollDelay } from './update-status.js';

const base = { currentVersion: '0.1.0', version: null, progress: null, checkedAt: null, error: null };
const flush = () => new Promise((done) => setImmediate(done));

/** Temporizadores a mano: la prueba decide cuándo corren. */
function fakeTimers() {
  const pending = new Map();
  let next = 1;
  return {
    pending,
    setTimer: (fn, ms) => {
      const id = next++;
      pending.set(id, { fn, ms });
      return id;
    },
    clearTimer: (id) => pending.delete(id),
    async runAll() {
      const due = [...pending.entries()];
      pending.clear();
      for (const [, { fn }] of due) fn();
      await flush();
    },
  };
}

test('pollDelay pregunta seguido solo mientras busca o descarga', () => {
  assert.equal(pollDelay(undefined), 0);
  for (const state of ['checking', 'available', 'downloading']) assert.ok(pollDelay(state) <= 2000, state);
  assert.ok(pollDelay('idle') >= 10_000);
  for (const state of ['unsupported', 'disabled', 'none', 'ready', 'published', 'error']) assert.equal(pollDelay(state), null, state);
});

test('describeUpdate da el texto de cada estado', () => {
  assert.equal(describeUpdate({ ...base, state: 'unsupported' }).text, 'Las actualizaciones funcionan en la app instalada.');
  assert.equal(describeUpdate({ ...base, state: 'none' }).text, 'Tienes la versión más nueva.');
  assert.equal(describeUpdate({ ...base, state: 'downloading', version: '1.2.0', progress: 40 }).text, 'Descargando 1.2.0… 40\u00a0%');
  assert.equal(describeUpdate({ ...base, state: 'available', version: '1.2.0', progress: 0 }).text, 'Descargando 1.2.0…');
  assert.equal(describeUpdate({ ...base, state: 'downloading', progress: 40 }).text, 'Descargando… 40\u00a0%');
  assert.equal(describeUpdate({ ...base, state: 'available' }).text, 'Descargando…');
  assert.deepEqual(describeUpdate({ ...base, state: 'ready', version: '1.2.0' }), { tone: 'ok', text: 'Lista para instalar: 1.2.0' });
  assert.deepEqual(describeUpdate({ ...base, state: 'published', version: '1.2.0' }), { tone: 'ok', text: 'Hay una versión nueva: 1.2.0' });
  assert.deepEqual(describeUpdate({ ...base, state: 'error', error: 'Sin internet' }), { tone: 'error', text: 'Sin internet' });
  assert.match(describeUpdate({ ...base, state: 'ready', version: '1.2.0', installing: true }).text, /cerrando para instalar/);
  assert.equal(describeUpdate({ ...base, state: 'idle' }).text, '');
  assert.equal(describeUpdate(null).text, '');
});

test('el store pide el estado al primer suscriptor y deja de preguntar cuando no hace falta', async () => {
  const timers = fakeTimers();
  const answers = [
    { ...base, state: 'idle' },
    { ...base, state: 'downloading', version: '1.2.0', progress: 10 },
    { ...base, state: 'ready', version: '1.2.0', progress: 100 },
  ];
  let calls = 0;
  const store = createUpdateStore(
    {
      status: async () => answers[Math.min(calls++, answers.length - 1)],
      check: async () => ({}),
      install: async () => {},
    },
    timers,
  );
  let notified = 0;
  const unsubscribe = store.subscribe(() => notified++);
  await flush();
  assert.equal(store.getSnapshot().state, 'idle');
  assert.equal([...timers.pending.values()][0].ms, pollDelay('idle'));

  await timers.runAll();
  assert.equal(store.getSnapshot().state, 'downloading');
  assert.equal([...timers.pending.values()][0].ms, pollDelay('downloading'));

  await timers.runAll();
  assert.equal(store.getSnapshot().state, 'ready');
  assert.equal(timers.pending.size, 0, 'lista para instalar: ya no pregunta');
  assert.equal(notified, 3);
  unsubscribe();
});

test('sin suscriptores no quedan consultas pendientes', async () => {
  const timers = fakeTimers();
  const store = createUpdateStore({ status: async () => ({ ...base, state: 'idle' }), check: async () => ({}), install: async () => {} }, timers);
  const unsubscribe = store.subscribe(() => {});
  await flush();
  assert.equal(timers.pending.size, 1);
  unsubscribe();
  assert.equal(timers.pending.size, 0);
});

test('"Buscar ahora" muestra que está buscando y luego el resultado', async () => {
  const timers = fakeTimers();
  const seen = [];
  const store = createUpdateStore(
    {
      status: async () => ({ ...base, state: 'disabled' }),
      check: async () => ({ ...base, state: 'none', checkedAt: '2026-12-22T12:00:00.000Z' }),
      install: async () => {},
    },
    timers,
  );
  store.subscribe(() => seen.push(store.getSnapshot().state));
  await flush();
  await store.check();
  assert.deepEqual(seen, ['disabled', 'checking', 'none']);
  assert.equal(timers.pending.size, 0);
});

test('si ya hay una versión para descargar, el aviso sigue mientras se busca otra', async () => {
  const timers = fakeTimers();
  const old = { ...base, state: 'published', version: '1.2.0' };
  let answer = { ...old, searching: true };
  const seen = [];
  const store = createUpdateStore({ status: async () => answer, check: async () => answer, install: async () => {} }, timers);
  store.subscribe(() => seen.push([store.getSnapshot().state, store.getSnapshot().version, !!store.getSnapshot().searching]));
  await flush();
  assert.equal([...timers.pending.values()][0].ms, pollDelay('checking'), 'vuelve a preguntar hasta que termine');

  answer = { ...old, version: '1.3.0' };
  await timers.runAll();
  assert.equal(timers.pending.size, 0);

  answer = { ...old, version: '1.4.0' };
  await store.check();
  assert.deepEqual(seen, [
    ['published', '1.2.0', true],
    ['published', '1.3.0', false],
    ['published', '1.3.0', true],
    ['published', '1.4.0', false],
  ]);
});

test('los errores quedan como estado, sin lanzar', async () => {
  const timers = fakeTimers();
  const store = createUpdateStore(
    {
      status: async () => ({ ...base, state: 'ready', version: '1.2.0' }),
      check: async () => {
        throw new Error('Sin conexión');
      },
      install: async () => {
        throw new Error('No se pudo abrir el instalador');
      },
    },
    timers,
  );
  store.subscribe(() => {});
  await flush();
  await store.install();
  assert.equal(store.getSnapshot().state, 'error');
  assert.equal(store.getSnapshot().error, 'No se pudo abrir el instalador');
  assert.equal(store.getSnapshot().installing, false);
  await store.check();
  assert.equal(store.getSnapshot().error, 'Sin conexión');
});

test('al volver a la app se pregunta otra vez, si alguien lo está mostrando y no se está instalando', async () => {
  const timers = fakeTimers();
  let state = 'none';
  let calls = 0;
  const store = createUpdateStore({ status: async () => (calls++, { ...base, state }), check: async () => ({}), install: () => new Promise(() => {}) }, timers);
  await store.wake();
  assert.equal(calls, 0, 'nadie lo muestra');
  const unsubscribe = store.subscribe(() => {});
  await flush();
  assert.equal(timers.pending.size, 0);

  state = 'published';
  await store.wake();
  assert.equal(store.getSnapshot().state, 'published');

  store.install();
  await store.wake();
  assert.equal(calls, 2);
  assert.equal(store.getSnapshot().installing, true);
  unsubscribe();
});
