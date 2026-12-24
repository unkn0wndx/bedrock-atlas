import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SQLITE } from '../../core/db/index.mjs';
import { assertStorage, createDataLock, createStorageRescue, hasSpace } from './storage.mjs';

/** Un OPFS de mentira. `write` dice cuántos bytes cabieron, o falla. */
function fakeStorage({ access = async () => {}, write = (bytes) => bytes.length } = {}) {
  const files = new Set();
  return {
    files,
    getDirectory: async () => ({
      async getFileHandle(name) {
        files.add(name);
        return {
          async createSyncAccessHandle() {
            await access();
            return { write, close() {} };
          },
        };
      },
      removeEntry: async (name) => void files.delete(name),
    }),
  };
}
const named = (name) => Object.assign(new Error(name), { name });

/** Web Locks de mentira: uno a la vez. */
function fakeLocks() {
  let held = null;
  return {
    release: () => (held = null),
    async request(name, options, fn) {
      if (held) return fn(null);
      held = name;
      return fn({ name });
    },
  };
}

test('una sola pestaña tiene los datos; al cerrarse la otra, se puede reintentar', async () => {
  const locks = /** @type {any} */ (fakeLocks());
  const first = createDataLock(locks, { delays: [] });
  const second = createDataLock(locks, { delays: [1, 1] });
  await first();
  await first(); // ya lo tiene
  await assert.rejects(second(), { message: /otra pestaña/, code: 'OTHER_TAB' });
  locks.release();
  await second();
});

test('al recargar espera a que la página anterior lo suelte', async () => {
  const locks = /** @type {any} */ (fakeLocks());
  await createDataLock(locks)();
  setTimeout(locks.release, 5);
  await createDataLock(locks, { delays: [20] })();
});

test('revisa que se pueda guardar de verdad, y no deja su archivo de prueba', async () => {
  const good = fakeStorage();
  await assertStorage(good);
  assert.equal(good.files.size, 0);
  await assert.rejects(assertStorage(undefined), /no deja guardar/);
  await assert.rejects(assertStorage({}), /no deja guardar/);
  const secret = fakeStorage({ access: async () => { throw named('UnknownError'); } });
  await assert.rejects(assertStorage(secret), /ventana privada/);
  assert.equal(secret.files.size, 0);
  await assert.rejects(assertStorage(fakeStorage({ access: async () => { throw named('QuotaExceededError'); } })), /necesita un poco para abrir/);
});

test('sabe si queda espacio escribiendo', async () => {
  assert.equal(await hasSpace(fakeStorage()), true);
  assert.equal(await hasSpace(fakeStorage({ write: () => 10 })), false);
  const full = fakeStorage({ write: () => { throw named('QuotaExceededError'); } });
  assert.equal(await hasSpace(full), false);
  assert.equal(full.files.size, 0);
  assert.equal(await hasSpace(fakeStorage({ access: async () => { throw named('UnknownError'); } })), true, 'otro problema no es falta de espacio');
});

test('si el sistema cerró los archivos, los abre otra vez: repite lo que lee y avisa lo que guarda', async () => {
  const broken = Object.assign(new Error('disk I/O error'), { resultCode: SQLITE.IOERR });
  const calls = [];
  const context = (method) => ({ method, reopen: async () => void calls.push('abre'), retry: async () => 'leído' });
  const rescue = createStorageRescue(async () => true);
  assert.equal(await rescue(broken, context('markers.list')), 'leído');
  await assert.rejects(rescue(broken, context('markers.create')), /quizá no se guardó/);
  assert.deepEqual(calls, ['abre', 'abre']);
  await assert.rejects(createStorageRescue(async () => false)(broken, context('markers.create')), /No queda espacio/);
  await assert.rejects(rescue(broken, { ...context('markers.list'), reopen: async () => { throw new Error('no'); } }), /No se borró nada/);

  // Al abrir sin espacio nadie guardaba nada: el mensaje no dice que algo no se guardó.
  const full = named('QuotaExceededError');
  const stuck = (method) => ({ ...context(method), reopen: async () => { throw full; } });
  await assert.rejects(rescue(full, stuck('settings.get')), /necesita un poco para abrir/);
  await assert.rejects(rescue(full, stuck('markers.create')), /esto no se guardó/);

  const other = new Error('No existe ese mundo');
  await assert.rejects(rescue(other, context('markers.create')), other);
  assert.equal(calls.length, 3, 'un error común no vuelve a abrir la base');
});
