import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createWebUpdates } from './updates.mjs';

/** Un service worker de mentira que contesta su versión. `mine`: ¿es la de esta página?; `complete`: ¿pudo descargar lo que faltaba? */
function worker(version, state = 'installed', { mine = false, complete = true } = {}) {
  const target = new EventTarget();
  return Object.assign(target, {
    state,
    received: [],
    postMessage(message, [port] = []) {
      this.received.push(message.type);
      if (message.type === 'version') port.postMessage({ version, mine });
      if (message.type === 'repair') port.postMessage({ ok: complete });
    },
    become(next) {
      this.state = next;
      target.dispatchEvent(new Event('statechange'));
    },
  });
}

function setup({ controller = {}, active = worker('1.0.0', 'activated'), first = null, waiting = null, visible = true, holdsData = true } = {}) {
  const container = new EventTarget();
  const registration = Object.assign(new EventTarget(), { active, installing: first, waiting, onUpdate: async () => {}, update: () => registration.onUpdate() });
  const calls = [];
  let time = Date.parse('2026-12-24T10:00:00.000Z');
  Object.assign(container, {
    controller,
    register: async () => (calls.push('registra'), registration),
    ready: Promise.resolve(registration),
  });
  const updates = createWebUpdates({
    serviceWorker: /** @type {any} */ (container),
    currentVersion: '1.0.0',
    entry: 'https://ejemplo.test/app/assets/index-1.js',
    settle: async () => void calls.push('guarda'),
    holdsData: async () => holdsData,
    reload: () => void calls.push('recarga'),
    visible: () => visible,
    now: () => new Date(time),
    setTimer: /** @type {any} */ ((fn, ms) => setTimeout(fn, ms / 20)),
  });
  return { updates, own: updates.own, registration, calls, container, later: (ms) => (time += ms) };
}

test('sin service worker dice que no hay actualizaciones, y no falla', async () => {
  const { own, start, foreground } = createWebUpdates({ serviceWorker: undefined, currentVersion: '1.0.0', entry: null, reload() {} });
  await start('./sw.js');
  await foreground();
  assert.equal((await own['updates.status']()).state, 'unsupported');
  assert.equal((await own['updates.check']()).state, 'unsupported');
});

test('una versión nueva queda lista y no se pone hasta que se pide', async () => {
  const { updates, own, registration, calls, container } = setup();
  await updates.start('./sw.js');
  assert.equal((await own['updates.check']()).state, 'none');
  const next = worker('1.1.0', 'installing');
  registration.onUpdate = async () => {
    registration.installing = next;
    setTimeout(() => {
      Object.assign(registration, { installing: null, waiting: next });
      next.become('installed');
    }, 5);
  };
  const status = await own['updates.check']();
  assert.deepEqual([status.state, status.version, status.currentVersion], ['ready', '1.1.0', '1.0.0']);
  assert.deepEqual(calls, ['registra'], 'nada se recarga solo');
  assert.ok(!next.received.includes('activate'));

  own['updates.install']().catch(() => {});
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(next.received.includes('activate'));
  assert.deepEqual(calls, ['registra', 'guarda'], 'primero termina de guardar');
  container.dispatchEvent(new Event('controllerchange'));
  assert.deepEqual(calls, ['registra', 'guarda', 'recarga']);
});

test('una descarga incompleta deja la versión que hay y lo dice', async () => {
  const { updates, own, registration } = setup();
  await updates.start('./sw.js');
  const next = worker('1.1.0', 'installing');
  registration.onUpdate = async () => {
    registration.installing = next;
    setTimeout(() => {
      registration.installing = null;
      next.become('redundant');
    }, 5);
  };
  const status = await own['updates.check']();
  assert.equal(status.state, 'error');
  assert.match(status.error, /sigues con la que tienes/);
  registration.onUpdate = async () => {
    throw new TypeError('sin conexión');
  };
  assert.match((await own['updates.check']()).error, /conexión/);
});

test('si la primera descarga falla lo dice, y al buscar se intenta otra vez', async () => {
  const first = worker('1.0.0', 'redundant');
  const { updates, own, registration, calls } = setup({ controller: null, active: null, first });
  const warn = console.warn;
  console.warn = () => {};
  await updates.start('./sw.js');
  console.warn = warn;
  assert.match((await own['updates.status']()).error, /sin internet/);
  Object.assign(registration, { installing: null, active: worker('1.0.0', 'activated') });
  registration.active.state = 'activated';
  const saved = registration.active;
  registration.active = null;
  registration.installing = worker('1.0.0', 'installed');
  const check = own['updates.check']();
  Object.assign(registration, { installing: null, active: saved });
  assert.equal((await check).state, 'none');
  assert.deepEqual(calls, ['registra', 'registra']);
});

test('al volver a la app busca como mucho una vez por hora, y sin conexión no molesta', async () => {
  const { updates, own, registration, later } = setup();
  await updates.start('./sw.js');
  let searches = 0;
  registration.onUpdate = async () => {
    searches++;
    throw new TypeError('sin conexión');
  };
  await updates.foreground();
  assert.equal(searches, 0);
  later(61 * 60_000);
  await updates.foreground();
  await updates.foreground();
  assert.equal(searches, 1);
  assert.equal((await own['updates.status']()).state, 'idle');
});

test('si se actualizó desde otra pestaña, esta espera a que se vuelva a ver', async () => {
  const { updates, calls, container } = setup({ visible: false });
  await updates.start('./sw.js');
  container.dispatchEvent(new Event('controllerchange'));
  assert.ok(!calls.includes('recarga'));
  await updates.foreground();
  assert.ok(calls.includes('recarga'));
});

test('al abrir y al buscar se descarga lo que falte, y si no se puede lo dice', async () => {
  const active = worker('1.0.0', 'activated');
  const { updates, own } = setup({ active });
  await updates.start('./sw.js');
  assert.deepEqual(active.received, ['repair']);
  assert.equal((await own['updates.check']()).state, 'none');
  assert.deepEqual(active.received, ['repair', 'repair']);

  const broken = setup({ active: worker('1.0.0', 'activated', { complete: false }) });
  await broken.updates.start('./sw.js');
  assert.match((await broken.own['updates.status']()).error, /sin internet/);
  assert.equal((await broken.own['updates.check']()).state, 'error', 'no dice que está al día');
});

test('si la página ya es de la versión que espera, esta toma su lugar sin recargar', async () => {
  const next = worker('1.0.0', 'installed', { mine: true });
  const { updates, own, registration, calls, container } = setup({ controller: null, active: worker('0.9.0', 'activated') });
  registration.onUpdate = async () => void (registration.waiting = next);
  const starting = updates.start('./sw.js');
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.ok(next.received.includes('activate'));
  assert.ok(!next.received.includes('claim'), 'todavía no');
  assert.notEqual((await own['updates.status']()).state, 'ready', 'no hay nada que instalar');
  Object.assign(registration, { active: next, waiting: null });
  next.become('activated');
  await starting;
  assert.ok(next.received.includes('claim'));
  container.dispatchEvent(new Event('controllerchange'));
  assert.deepEqual(calls, ['registra'], 'no recarga');
});

test('una página sin los datos no le quita el lugar a la que los tiene', async () => {
  const next = worker('1.0.0', 'installed', { mine: true });
  const { updates } = setup({ controller: null, waiting: next, holdsData: false });
  await updates.start('./sw.js');
  assert.ok(!next.received.includes('activate'));
});

test('una versión anterior a la que se usa no es una actualización ni un error', async () => {
  const { updates, own, registration, container } = setup();
  await updates.start('./sw.js');
  const say = () => container.dispatchEvent(Object.assign(new Event('message'), { data: { type: 'older' } }));
  const reject = (notice) => async () => {
    const past = worker('0.9.0', 'installing');
    registration.installing = past;
    setTimeout(() => {
      notice();
      registration.installing = null;
      past.become('redundant');
    }, 5);
  };
  registration.onUpdate = reject(say);
  const status = await own['updates.check']();
  assert.deepEqual([status.state, status.error], ['none', null]);

  // El navegador ya la estaba revisando cuando se buscó: el aviso llegó antes.
  registration.onUpdate = reject(() => {});
  say();
  assert.equal((await own['updates.check']()).state, 'none');
  assert.equal((await own['updates.check']()).state, 'error', 'solo vale para esa búsqueda');
});
