// window.atlas del teléfono contra los servicios de verdad, con un "Worker" de mentira
// que clona los mensajes (structuredClone) como lo hace postMessage.

import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { MOBILE_METHODS } from '../../platform/mobile/methods.mjs';
import { loadEngine } from '../../engine/index.mjs';
import { openMemoryDatabase } from '../../platform/mobile/sqlite.mjs';
import { createMobileServices, dispatch } from '../../platform/mobile/services.mjs';
import { UNAVAILABLE } from '../../platform/mobile/services.mjs';
import { createWorkerAtlas, notifyWorker } from './bridge.mjs';
import { createStorageCare } from './storage-care.mjs';

let sqlite3;
let engine;
before(async () => {
  sqlite3 = await sqlite3InitModule({ print: () => {}, printErr: () => {} });
  engine = await loadEngine();
});

/** Un puerto que hace lo mismo que db-worker.mjs, en el mismo hilo. */
async function fakeWorker() {
  const services = await createMobileServices({ db: openMemoryDatabase(sqlite3), getEngine: async () => engine });
  const port = {
    onmessage: null,
    onerror: null,
    postMessage(msg) {
      const { id, method, args } = structuredClone(msg);
      dispatch(services, method, args).then(
        (value) => port.onmessage?.({ data: structuredClone({ id, ok: true, value }) }),
        (error) => port.onmessage?.({ data: { id, ok: false, error: { message: error.message } } }),
      );
    },
  };
  return port;
}

test('window.atlas tiene cada método del teléfono y nada más', async () => {
  const atlas = createWorkerAtlas(await fakeWorker());
  for (const name of MOBILE_METHODS) {
    const [ns, fn] = name.split('.');
    assert.equal(typeof atlas[ns][fn], 'function', name);
  }
  const exposed = Object.entries(atlas).flatMap(([ns, fns]) => Object.keys(fns).map((fn) => `${ns}.${fn}`));
  assert.deepEqual(exposed.sort(), [...MOBILE_METHODS].sort());
  assert.equal(typeof atlas.sync.now, 'function', 'con atlas.sync aparece la sección de sincronizar');
  assert.equal((await atlas.sync.status()).state, 'off');
});

test('dialog.pickFolder abre el selector del plugin en la ventana; sin plugin, va al Worker y falla en español', async () => {
  const picked = [];
  const host = { pickFolder: async () => (picked.push(1), 'content://com.android.externalstorage.documents/tree/primary%3ADocuments') };
  const atlas = createWorkerAtlas(await fakeWorker(), { host });
  assert.equal(await atlas.dialog.pickFolder(), 'content://com.android.externalstorage.documents/tree/primary%3ADocuments');
  assert.equal(picked.length, 1);
  await assert.rejects(atlas.dialog.saveFile({}), { message: UNAVAILABLE().dialogs }, 'los demás diálogos siguen sin estar');

  const without = createWorkerAtlas(await fakeWorker());
  await assert.rejects(without.dialog.pickFolder(), { message: UNAVAILABLE().dialogs });
});

test('la ventana atiende los pedidos del Worker con el plugin y le avisa cuando la app se va al fondo', async () => {
  const sent = [];
  const port = { onmessage: null, onerror: null, postMessage: (msg) => sent.push(structuredClone(msg)) };
  const host = {
    list: async (uri) => [{ name: 'atlas-sync-x.json', size: 2, lastModified: 1, uri }],
    read: async () => {
      throw Object.assign(new Error('No está el archivo.'), { code: 'NOT_FOUND' });
    },
  };
  createWorkerAtlas(port, { host });
  port.onmessage({ data: { kind: 'host', id: 1, op: 'list', args: ['content://a/tree/b'] } });
  port.onmessage({ data: { kind: 'host', id: 2, op: 'read', args: ['content://a/tree/b', 'n'] } });
  port.onmessage({ data: { kind: 'host', id: 3, op: 'write', args: [] } });
  await new Promise((resolve) => setTimeout(resolve, 5));
  const byId = Object.fromEntries(sent.map((m) => [m.id, m]));
  assert.deepEqual(byId[1], { kind: 'host-reply', id: 1, ok: true, value: [{ name: 'atlas-sync-x.json', size: 2, lastModified: 1, uri: 'content://a/tree/b' }] });
  assert.deepEqual(byId[2].error, { message: 'No está el archivo.', code: 'NOT_FOUND' });
  assert.equal(byId[3].error.code, 'UNAVAILABLE', 'una operación que el plugin no tiene');

  notifyWorker(port, 'background');
  assert.deepEqual(sent.at(-1), { kind: 'event', name: 'background' });
});

test('las llamadas van y vuelven, con errores en español', async () => {
  const atlas = createWorkerAtlas(await fakeWorker());
  const world = await atlas.worlds.add({ name: 'Mundo', seed: '4242', platform: 'xbox', gameVersion: null });
  assert.equal((await atlas.worlds.list())[0].id, world.id);
  const [a, b] = await Promise.all([atlas.settings.get(), atlas.app.info()]);
  assert.equal(a.theme, 'dark');
  assert.equal(b.platform, 'android');
  await assert.rejects(atlas.backups.list(), /solo están en la app de la PC/);
  await assert.rejects(atlas.markers.create(world.id, { dim: 'overworld' }), /Categoría/);
});

test('algo que no se puede clonar falla esa llamada, no las demás', async () => {
  const atlas = createWorkerAtlas(await fakeWorker());
  await assert.rejects(atlas.settings.set({ theme: () => 'dark' }), /No se pudo enviar el pedido \(settings.set\)/);
  assert.equal((await atlas.settings.get()).theme, 'dark');
});

test('si el Worker se cae, las llamadas fallan con un mensaje claro', async () => {
  const port = { onmessage: null, onerror: null, postMessage() {} };
  const atlas = createWorkerAtlas(port);
  const pending = atlas.worlds.list();
  port.onerror({ message: 'boom', preventDefault() {} });
  await assert.rejects(pending, /No se pudo iniciar la parte de la app que guarda tus datos. boom/);
  await assert.rejects(atlas.settings.get(), /No se pudo iniciar/);
});

test('ignora respuestas que no esperaba', async () => {
  const port = { onmessage: null, postMessage() {} };
  createWorkerAtlas(port);
  port.onmessage({ data: { id: 999, ok: true, value: 1 } });
  port.onmessage({ data: null });
  port.onmessage({});
});

test('app.info dice si el sistema cuida los datos, y se vuelve a pedir al guardar algo', async () => {
  const answers = [false, true];
  const storageCare = createStorageCare({ persist: async () => answers.shift() }, { log: () => {} });
  storageCare.ask();
  const atlas = createWorkerAtlas(await fakeWorker(), { storageCare });
  const info = await atlas.app.info();
  assert.deepEqual([info.platform, info.dataProtected], ['android', false]);
  await assert.rejects(atlas.worlds.add({}));
  assert.equal((await atlas.app.info()).dataProtected, false, 'no se guardó nada');
  await atlas.worlds.add({ name: 'Mundo', seed: '4242', platform: 'xbox' });
  assert.equal((await atlas.app.info()).dataProtected, true);
});
