import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createQuitFlow } from './quit.mjs';

/** Electron de mentira: `app.quit()` emite before-quit y, si nadie lo detiene, la app sale. */
function fakeApp({ timeoutMs = 10_000 } = {}) {
  const app = { exited: false, backups: 0, warnings: [], finishBackup: () => {} };
  const flow = createQuitFlow({
    onQuit: () => {
      app.backups++;
      return new Promise((resolve, reject) => {
        app.finishBackup = (error) => (error ? reject(error) : resolve());
      });
    },
    quit: () => app.quit(),
    timeoutMs,
    log: { warn: (m) => app.warnings.push(m), error: (m) => app.warnings.push(m) },
  });
  app.quit = () => {
    let stopped = false;
    flow.beforeQuit({ preventDefault: () => (stopped = true) });
    if (!stopped) app.exited = true;
  };
  return { app, flow };
}
const settle = () => new Promise((done) => setTimeout(done, 5));

test('cerrar espera el respaldo y luego sale, una sola vez', async () => {
  const { app } = fakeApp();
  app.quit();
  app.quit(); // la ventana y el menú pueden pedirlo a la vez
  await settle();
  assert.equal(app.exited, false);
  assert.equal(app.backups, 1);
  app.finishBackup();
  await settle();
  assert.equal(app.exited, true);
  assert.equal(app.backups, 1);
});

test('si el respaldo falla o tarda de más, la app igual se cierra', async () => {
  const failing = fakeApp();
  failing.app.quit();
  await settle();
  failing.app.finishBackup(new Error('disco lleno'));
  await settle();
  assert.equal(failing.app.exited, true);

  const slow = fakeApp({ timeoutMs: 1 });
  slow.app.quit();
  await new Promise((done) => setTimeout(done, 30));
  assert.equal(slow.app.exited, true);
  assert.match(slow.app.warnings[0], /tardó más/);
});

test('abrir la app mientras se cierra la deja abierta, y al cerrarla otra vez vuelve a respaldar', async () => {
  const { app, flow } = fakeApp();
  assert.equal(flow.reopen(), false, 'no se está cerrando: no hay nada que reabrir');
  app.quit();
  await settle();
  const finishFirst = app.finishBackup;
  assert.equal(flow.reopen(), true);
  finishFirst(); // el respaldo de antes termina, pero ya nadie sale
  await settle();
  assert.equal(app.exited, false);
  assert.equal(app.backups, 1, 'no se vuelve a cerrar solo');

  app.quit();
  await settle();
  assert.equal(app.exited, false, 'espera el respaldo nuevo');
  assert.equal(app.backups, 2);
  app.finishBackup();
  await settle();
  assert.equal(app.exited, true);
});

test('"Reiniciar e instalar" hace el cierre antes y luego sale sin esperar otra vez', async () => {
  const { app, flow } = fakeApp();
  const ready = flow.prepare();
  await settle();
  app.finishBackup();
  await ready;
  app.quit();
  assert.equal(app.exited, true);
  assert.equal(app.backups, 1);

  // El instalador no arrancó: la app sigue y al cerrar respalda de nuevo.
  const other = fakeApp();
  const first = other.flow.prepare();
  await settle();
  other.app.finishBackup();
  await first;
  other.flow.cancel();
  other.app.quit();
  await settle();
  assert.equal(other.app.exited, false);
  assert.equal(other.app.backups, 2);
  other.app.finishBackup();
});
