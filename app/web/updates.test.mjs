import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createWebUpdates } from './updates.mjs';

/** Un service worker de mentira que contesta su versión. */
function worker(version, state = 'installed') {
  const target = new EventTarget();
  return Object.assign(target, {
    state,
    received: [],
    postMessage(message, [port] = []) {
      this.received.push(message.type);
      if (message.type === 'version') port.postMessage({ version });
    },
    become(next) {
      this.state = next;
      target.dispatchEvent(new Event('statechange'));
    },
  });
}

function setup({ controller = {}, active = worker('1.0.0', 'activated'), first = null, visible = true } = {}) {
  const container = new EventTarget();
  const registration = { active, installing: first, waiting: null, onUpdate: async () => {}, update: () => registration.onUpdate() };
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
    reload: () => void calls.push('recarga'),
    visible: () => visible,
    now: () => new Date(time),
    setTimer: /** @type {any} */ ((fn, ms) => setTimeout(fn, ms / 1000)),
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
