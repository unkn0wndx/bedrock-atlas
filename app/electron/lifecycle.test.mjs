import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mock, test } from 'node:test';
import { createLifecycle } from './lifecycle.mjs';

const quiet = { log() {}, warn() {}, error() {} };
const settle = () => new Promise((done) => setTimeout(done, 5));

function setup({ smoke = false, isPackaged = true, checkUpdates = true } = {}) {
  const calls = [];
  const app = Object.assign(new EventEmitter(), {
    isPackaged,
    exited: false,
    getVersion: () => '0.1.0',
    /** Como Electron: before-quit puede detener la salida. */
    quit() {
      let stopped = false;
      app.emit('before-quit', { preventDefault: () => (stopped = true) });
      if (!stopped) app.exited = true;
    },
  });
  const services = {
    onQuit: async () => void calls.push('respaldo al cerrar'),
    startBackgroundSync: () => calls.push('sincronización'),
    startBackgroundBackups: () => calls.push('respaldos'),
    settings: { get: async () => ({ checkUpdates }) },
  };
  const autoUpdater = Object.assign(new EventEmitter(), {
    async checkForUpdates() {
      calls.push('busca versión');
      autoUpdater.emit('update-available', { version: '0.2.0' });
      autoUpdater.emit('update-downloaded', { version: '0.2.0' });
      return {};
    },
    quitAndInstall: () => calls.push('instala'),
  });
  const lifecycle = createLifecycle({ app, smoke, getServices: () => services, loadAutoUpdater: async () => autoUpdater, log: quiet });
  return { app, calls, lifecycle, window: new EventEmitter() };
}

test('al cerrar la ventana se hace el respaldo y luego sale la app', async () => {
  const { app, calls, lifecycle } = setup();
  lifecycle.wireQuit();
  app.emit('window-all-closed');
  assert.equal(app.exited, false, 'espera el respaldo');
  await settle();
  assert.deepEqual(calls, ['respaldo al cerrar']);
  assert.equal(app.exited, true);
});

test('con la app abierta arrancan la sincronización, los respaldos y, cuando se ve la ventana, la búsqueda de versiones', async () => {
  const { calls, lifecycle, window } = setup();
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    lifecycle.startBackground(window);
    assert.deepEqual(calls, ['sincronización', 'respaldos']);
    window.emit('ready-to-show');
    mock.timers.tick(60_000);
  } finally {
    mock.timers.reset();
  }
  await settle();
  assert.deepEqual(calls.slice(2), ['busca versión']);
  // Instalar corre antes el cierre normal, con su respaldo.
  await lifecycle.updater.install();
  assert.deepEqual(calls.slice(3), ['respaldo al cerrar', 'instala']);
});

test('con «Buscar al abrir» apagado no se busca sola', async () => {
  const { calls, lifecycle, window } = setup({ checkUpdates: false });
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    lifecycle.startBackground(window);
    window.emit('ready-to-show');
    mock.timers.tick(60_000);
  } finally {
    mock.timers.reset();
  }
  await settle();
  assert.equal(calls.includes('busca versión'), false);
  assert.equal((await lifecycle.updater.status()).state, 'disabled');
});

test('sin instalar no hay actualizaciones', async () => {
  const { lifecycle } = setup({ isPackaged: false });
  assert.equal((await lifecycle.updater.status()).state, 'unsupported');
});

test('la prueba de humo no respalda, no sincroniza ni busca versiones', async () => {
  const { app, calls, lifecycle, window } = setup({ smoke: true });
  lifecycle.wireQuit();
  lifecycle.startBackground(window);
  window.emit('ready-to-show');
  app.emit('window-all-closed');
  app.quit();
  await settle();
  assert.deepEqual(calls, []);
  assert.equal((await lifecycle.updater.status()).state, 'unsupported');
});
