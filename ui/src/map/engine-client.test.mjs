import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaultPoolSize, EngineClient } from './engine-client.mjs';

/** Worker de mentira: guarda lo que recibe y responde a mano. */
function fakePool() {
  const workers = [];
  const create = () => {
    const w = {
      received: [],
      terminated: false,
      onmessage: null,
      onerror: null,
      postMessage(msg) {
        this.received.push(msg);
      },
      terminate() {
        this.terminated = true;
      },
      reply(result, ok = true) {
        const msg = this.received.at(-1);
        this.onmessage({ data: ok ? { id: msg.id, ok: true, result } : { id: msg.id, ok: false, error: result } });
      },
    };
    workers.push(w);
    return w;
  };
  return { workers, create };
}

const tick = () => new Promise((r) => setImmediate(r));

test('atiende por prioridad: menor número primero', async () => {
  const { workers, create } = fakePool();
  const c = new EngineClient({ createWorker: create, size: 1 });
  const order = [];
  const a = c.call('tile', { n: 'a' }, { priority: 5 }).then(() => order.push('a'));
  c.call('tile', { n: 'b' }, { priority: 9 }).then(() => order.push('b'));
  c.call('tile', { n: 'c' }, { priority: 1 }).then(() => order.push('c'));
  const w = workers[0];
  assert.equal(w.received.length, 1, 'un pedido a la vez por worker');
  assert.equal(w.received[0].args.n, 'a');
  w.reply('ra');
  await a;
  assert.equal(w.received[1].args.n, 'c');
  w.reply('rc');
  await tick();
  assert.equal(w.received[2].args.n, 'b');
  w.reply('rb');
  await tick();
  assert.deepEqual(order, ['a', 'c', 'b']);
});

test('reparte entre varios workers', () => {
  const { workers, create } = fakePool();
  const c = new EngineClient({ createWorker: create, size: 2 });
  c.call('tile', { n: 1 });
  c.call('tile', { n: 2 });
  c.call('tile', { n: 3 });
  assert.equal(workers[0].received.length, 1);
  assert.equal(workers[1].received.length, 1);
  assert.equal(c.pending, 3);
});

test('un pedido con la misma llave no se repite', async () => {
  const { workers, create } = fakePool();
  const c = new EngineClient({ createWorker: create, size: 1 });
  const p1 = c.call('tile', {}, { key: 'k' });
  const p2 = c.call('tile', {}, { key: 'k' });
  assert.equal(p1, p2);
  assert.equal(c.has('k'), true);
  workers[0].reply(42);
  assert.equal(await p1, 42);
  assert.equal(c.has('k'), false);
});

test('retain saca de la cola lo que ya no se ve y lo resuelve con null', async () => {
  const { workers, create } = fakePool();
  const c = new EngineClient({ createWorker: create, size: 1 });
  const busy = c.call('tile', {}, { key: 't|0' });
  const gone = c.call('tile', {}, { key: 't|1' });
  const kept = c.call('tile', {}, { key: 't|2' });
  const other = c.call('structures', {}, { key: 's|1' });
  const dropped = c.retain('t|', new Set(['t|2']));
  assert.equal(dropped, 1, 'solo se quita "t|1": el que se calcula termina y "s|" no se toca');
  assert.equal(await gone, null);
  workers[0].reply('r0');
  assert.equal(await busy, 'r0');
  workers[0].reply('r2');
  assert.equal(await kept, 'r2');
  workers[0].reply('rs');
  assert.equal(await other, 'rs');
});

test('reprioritize adelanta un pedido en cola', async () => {
  const { workers, create } = fakePool();
  const c = new EngineClient({ createWorker: create, size: 1 });
  c.call('tile', { n: 0 }, { key: 'a', priority: 0 });
  c.call('tile', { n: 1 }, { key: 'b', priority: 10 });
  c.call('tile', { n: 2 }, { key: 'c', priority: 5 });
  c.reprioritize('b', 1);
  workers[0].reply();
  await tick();
  assert.equal(workers[0].received[1].args.n, 1);
});

test('un error del worker rechaza solo ese pedido', async () => {
  const { workers, create } = fakePool();
  const c = new EngineClient({ createWorker: create, size: 1 });
  const p = c.call('tile', {});
  workers[0].reply('se rompió', false);
  await assert.rejects(p, /se rompió/);
  const q = c.call('tile', {});
  workers[0].reply('bien');
  assert.equal(await q, 'bien');
});

test('si un worker muere, su pedido pasa a otro; si mueren todos, se avisa', async () => {
  const { workers, create } = fakePool();
  const c = new EngineClient({ createWorker: create, size: 2 });
  const failures = [];
  c.onFailure((e) => failures.push(e.message));
  const p1 = c.call('tile', { n: 1 });
  const p2 = c.call('tile', { n: 2 });
  workers[0].onerror({ message: 'no cargó' });
  assert.equal(workers[0].terminated, true);
  workers[1].reply('r2');
  assert.equal(await p2, 'r2');
  await tick();
  assert.equal(workers[1].received.at(-1).args.n, 1, 'el pedido del worker muerto se reintenta');
  workers[1].onerror({ message: 'no cargó el WASM' });
  await assert.rejects(p1, /No se pudo iniciar el motor del mapa: no cargó el WASM/);
  assert.equal(failures.length, 1);
  await assert.rejects(c.call('tile', {}), /No se pudo iniciar/);
});

test('dispose cierra los workers y resuelve lo pendiente con null', async () => {
  const { workers, create } = fakePool();
  const c = new EngineClient({ createWorker: create, size: 1 });
  const a = c.call('tile', {});
  const b = c.call('tile', {});
  c.dispose();
  assert.equal(await a, null);
  assert.equal(await b, null);
  assert.equal(workers[0].terminated, true);
});

test('con load, lo que falta se trae hasta que toca su turno', async () => {
  const { workers, create } = fakePool();
  const c = new EngineClient({ createWorker: create, size: 1 });
  const loaded = [];
  const load = (name) => async () => {
    loaded.push(name);
    return { bytes: name };
  };
  const a = c.call('realTile', { n: 'a' }, { key: 't|a', load: load('a') });
  const b = c.call('realTile', { n: 'b' }, { key: 't|b', load: load('b') });
  const late = c.call('realTile', { n: 'c' }, { key: 't|c', load: load('c') });
  assert.deepEqual(loaded, ['a']);
  await tick();
  assert.deepEqual(workers[0].received.at(-1).args, { n: 'a', bytes: 'a' });
  c.retain('t|', new Set(['t|b']));
  assert.equal(await late, null, 'salió de la cola');
  workers[0].reply('ra');
  assert.equal(await a, 'ra');
  await tick();
  workers[0].reply('rb');
  assert.equal(await b, 'rb');
  assert.deepEqual(loaded, ['a', 'b'], 'lo que salió de la cola no se leyó');
});

test('si load no trae nada o falla, el worker queda libre para el que sigue', async () => {
  const { workers, create } = fakePool();
  const c = new EngineClient({ createWorker: create, size: 1 });
  const empty = c.call('realTile', {}, { key: 'k', load: async () => null });
  const broken = c.call('realTile', {}, { key: 'b', load: async () => Promise.reject(new Error('sin permiso')) });
  const next = c.call('tile', { n: 1 });
  assert.equal(await empty, null);
  await assert.rejects(broken, /sin permiso/);
  await tick();
  assert.equal(c.has('k') || c.has('b'), false, 'se pueden volver a pedir');
  assert.equal(workers[0].received.length, 1);
  workers[0].reply('listo');
  assert.equal(await next, 'listo');
});

test('si el worker muere mientras se trae lo que falta, el pedido pasa a otro y se atiende una vez', async () => {
  const { workers, create } = fakePool();
  const c = new EngineClient({ createWorker: create, size: 2 });
  const gates = [];
  const load = () => new Promise((resolve) => gates.push(resolve));
  const p = c.call('realTile', {}, { load });
  workers[0].onerror({ message: 'no cargó' });
  await tick();
  assert.equal(gates.length, 2);
  gates[0]({ bytes: 1 });
  gates[1]({ bytes: 2 });
  await tick();
  assert.equal(workers[0].received.length, 0);
  assert.deepEqual(workers[1].received.map((m) => m.args), [{ bytes: 2 }]);
  workers[1].reply('bien');
  assert.equal(await p, 'bien');
});

test('defaultPoolSize: un worker por núcleo libre, hasta 6 en la PC y 4 en el teléfono', () => {
  const pc = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36';
  const phone = 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 Mobile';
  assert.equal(defaultPoolSize({ hardwareConcurrency: 16, userAgent: pc }), 6);
  assert.equal(defaultPoolSize({ hardwareConcurrency: 4, userAgent: pc }), 3);
  assert.equal(defaultPoolSize({ hardwareConcurrency: 8, userAgent: phone }), 4);
  assert.equal(defaultPoolSize({ hardwareConcurrency: 6, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X)' }), 4);
  assert.equal(defaultPoolSize({ hardwareConcurrency: 1, userAgent: phone }), 1);
  assert.equal(defaultPoolSize({}), 1, 'sin datos del equipo, uno');
});
