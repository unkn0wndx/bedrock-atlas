// Los pedidos del Worker a la ventana (el plugin de la carpeta) con mensajes clonados, como
// los pasa postMessage.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HOST_OPS, createFolderPort, createHostClient, serveHostRequest } from './host.mjs';

/** Worker y ventana en el mismo hilo: cada mensaje se clona como con postMessage. */
function pipe(host, options = {}) {
  const sent = [];
  const client = createHostClient((msg) => {
    sent.push(msg);
    serveHostRequest(host, structuredClone(msg)).then((reply) => client.receive(structuredClone(reply)));
  }, options);
  return { client, sent };
}

test('cada operación va a la ventana y vuelve con su resultado', async () => {
  const calls = [];
  const host = Object.fromEntries(HOST_OPS.map((op) => [op, async (...args) => (calls.push([op, ...args]), { op, args })]));
  const { client, sent } = pipe(host);
  assert.deepEqual(await client.call('read', 'content://x/tree/a', 'atlas-sync-1.json'), { op: 'read', args: ['content://x/tree/a', 'atlas-sync-1.json'] });
  assert.deepEqual(calls, [['read', 'content://x/tree/a', 'atlas-sync-1.json']]);
  assert.deepEqual(sent[0], { kind: 'host', id: 1, op: 'read', args: ['content://x/tree/a', 'atlas-sync-1.json'] });
  // Varias a la vez: cada respuesta llega a su pedido.
  const [a, b] = await Promise.all([client.call('list', 'u1'), client.call('access', 'u2')]);
  assert.deepEqual([a.op, b.op], ['list', 'access']);
});

test('los errores del plugin llegan con su mensaje y su código', async () => {
  const host = {
    read: async () => {
      throw Object.assign(new Error('No está el archivo.'), { code: 'NOT_FOUND' });
    },
  };
  const { client } = pipe(host);
  await assert.rejects(client.call('read', 'u', 'n'), (error) => error.message === 'No está el archivo.' && error.code === 'NOT_FOUND');
});

test('sin plugin (en el navegador) o con una operación desconocida, falla con un mensaje claro', async () => {
  const { client } = pipe(null);
  await assert.rejects(client.call('list', 'u'), (error) => error.code === 'UNAVAILABLE' && /solo se puede usar en la app del teléfono/.test(error.message));
  await assert.rejects(client.call('borrarTodo'), /Operación desconocida/);
  // La ventana tampoco atiende operaciones que no están en la lista, aunque el objeto las tenga.
  const reply = await serveHostRequest({ borrarTodo: async () => 'hecho' }, { id: 7, op: 'borrarTodo', args: [] });
  assert.deepEqual(reply.ok, false);
  assert.equal(reply.error.code, 'UNAVAILABLE');
});

test('si la ventana no responde, el pedido falla solo después de un rato', async () => {
  const client = createHostClient(() => {}, { timeoutMs: 20 });
  await assert.rejects(client.call('list', 'u'), (error) => error.code === 'TIMEOUT');
  // Una respuesta que llega tarde se ignora.
  assert.equal(client.receive({ kind: 'host-reply', id: 1, ok: true, value: [] }), true);
  assert.equal(client.receive({ id: 1, ok: true }), false, 'las respuestas de window.atlas no son de aquí');
});

test('la carpeta sobre los pedidos: access da booleano, list una lista y read texto', async () => {
  const host = {
    access: async () => 'sí',
    list: async () => null,
    read: async () => 42,
    describe: async () => ({ name: 'Sincronización' }),
    write: async () => ({ size: 3, mode: 'rename' }),
    forget: async () => 'x',
  };
  const { client } = pipe(host);
  const folder = createFolderPort(client.call);
  assert.equal(await folder.access('u'), false, 'solo true cuenta');
  assert.deepEqual(await folder.list('u'), []);
  assert.equal(await folder.read('u', 'n'), '42');
  assert.deepEqual(await folder.write('u', 'n', 'abc'), { size: 3, mode: 'rename' });
  assert.equal(await folder.forget('u'), undefined);
});

test('un archivo grande tiene su propio límite, y a las demás operaciones no les cuenta la espera', async () => {
  const log = [];
  let release = () => {};
  const host = {
    write: async (_uri, name, ...rest) => {
      log.push(`write ${name} ${rest.length}`);
      await new Promise((done) => (release = () => done(undefined)));
      return { size: 3, mode: 'rename' };
    },
    list: async () => (log.push('list'), [{ name: 'a', size: 1, lastModified: 1 }]),
  };
  const { client } = pipe(host, { timeoutMs: 40 });
  const folder = createFolderPort(client.call);
  const map = folder.write('u', 'atlas-map-x-1.json', 'abc', { timeoutMs: 5000 });
  const list = folder.list('u'); // la sincronización normal, mientras pasa el mapa
  await new Promise((done) => setTimeout(done, 80));
  assert.deepEqual(log, ['write atlas-map-x-1.json 1'], 'el plugin recibe solo el texto, y la lista espera su turno');
  release();
  assert.deepEqual(await map, { size: 3, mode: 'rename' });
  assert.equal((await list).length, 1);
  // Sin límite propio, el de siempre; y lo que sigue no se queda trabado.
  const late = folder.write('u', 'atlas-sync-x.json', 'abc');
  await assert.rejects(late, { code: 'TIMEOUT' });
  assert.equal((await folder.list('u')).length, 1);
  assert.equal(folder.remove, undefined, 'el plugin no borra archivos: desde ahí no se limpia');
});
