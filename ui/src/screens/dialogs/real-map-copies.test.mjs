import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCopyReader, isCopyFile, readingPercent, seedNote, similarNames, sortCopies, suggestedCopy } from './real-map-copies.mjs';

const world = /** @type {any} */ ({ id: 'w', name: 'Isla del norte', seed: '4242', sourceFolder: null, realMap: null });
const copy = (name, extra = {}) => /** @type {any} */ ({ sourceFolder: `C:\\mundos\\${name}`, name, seed: '1', lastPlayedAt: null, error: null, isCustomMap: false, ...extra });
const names = (copies) => copies.map((c) => c.name);

test('reconoce nombres parecidos sin fijarse en acentos, mayúsculas ni palabras de siempre', () => {
  for (const other of ['isla del norte', 'Copia de Isla del Norte (2)', 'ISLA NORTE', 'Isla']) assert.ok(similarNames('Isla del norte', other), other);
  for (const other of ['Isla de prueba', 'Mundo principal', '', null]) assert.ok(!similarNames('Isla del norte', other), String(other));
  assert.ok(!similarNames('Mundo nuevo', 'Mundo de pruebas'), '«mundo» sale en todos');
  assert.ok(similarNames('Mi mundo', 'mi mundo'), 'iguales, aunque solo tengan palabras de siempre');
});

test('primero las que se parecen al mundo; luego las hechas a mano y las más recientes', () => {
  const sorted = sortCopies(
    [
      copy('Vieja', { lastPlayedAt: '2026-01-01T00:00:00Z' }),
      copy('Reciente', { lastPlayedAt: '2026-12-01T00:00:00Z' }),
      copy('Castillo', { isCustomMap: true }),
      copy('Isla del Norte'),
      copy('Realm', { seed: '4242' }),
    ],
    world,
  );
  assert.deepEqual(names(sorted), ['Realm', 'Isla del Norte', 'Castillo', 'Reciente', 'Vieja']);
  assert.deepEqual(sorted.map((c) => c.sign), ['seed', 'name', null, null, null]);
  assert.equal(suggestedCopy(sorted).name, 'Realm');
});

test('su propia carpeta y la copia de la otra vez van antes que la semilla', () => {
  const used = { ...world, sourceFolder: 'c:\\MUNDOS\\propia', realMap: { name: 'Castillo' } };
  const sorted = sortCopies([copy('Otra', { seed: '4242' }), copy('Castillo'), copy('propia')], used);
  assert.deepEqual(sorted.map((c) => [c.name, c.sign]), [['propia', 'own'], ['Castillo', 'again'], ['Otra', 'seed']]);
});

test('una copia que no se pudo leer va al final y nunca se sugiere', () => {
  const sorted = sortCopies([copy('Isla del norte', { seed: '4242', error: 'Falta level.dat' }), copy('Otra')], world);
  assert.deepEqual(names(sorted), ['Otra', 'Isla del norte']);
  assert.equal(sorted[1].sign, null);
  assert.equal(suggestedCopy(sorted), null);
  assert.equal(suggestedCopy([]), null);
});

test('la barra avanza una sola vez, con todos los pasos', () => {
  const all = (file, steps) => steps.flatMap((step) => [0, 0.5, 1].map((done) => readingPercent({ step, done }, file)));
  for (const [file, steps] of /** @type {const} */ ([[true, ['unpacking', 'reading', 'saving']], [false, ['reading', 'saving']]])) {
    const percents = all(file, steps);
    assert.equal(percents[0], 0);
    assert.equal(percents.at(-1), 100);
    assert.deepEqual(percents, [...percents].sort((a, b) => a - b));
  }
  assert.equal(readingPercent({ step: 'saving', done: 7 }, false), 100);
});

test('distingue un archivo de una carpeta', () => {
  for (const path of ['C:\\Descargas\\isla.mcworld', '/tmp/ISLA.ZIP', 'a.mctemplate']) assert.ok(isCopyFile(path), path);
  assert.ok(!isCopyFile('C:\\mundos\\isla.mcworld.d'));
  assert.ok(!isCopyFile('C:\\mundos\\abc='));
});

test('otra semilla es normal en un mundo hecho a mano, y sospechosa en uno que sí sale de ella', () => {
  assert.equal(seedNote({ seed: '4242', custom: true }, world), null);
  assert.equal(seedNote({ seed: null, custom: false }, world), null);
  assert.equal(seedNote({ seed: '7', custom: true }, world), 'normal');
  assert.equal(seedNote({ seed: '7', custom: null }, world), 'normal');
  assert.equal(seedNote({ seed: '7', custom: false }, world), 'other-world');
});

/** Un servicio de mentira: cada lectura termina cuando se le dice, y solo acepta una a la vez. */
function fakeService() {
  const log = [];
  let current = null;
  return {
    log,
    finish: (id) => current.done({ id }),
    fail: (message) => current.fail(new Error(message)),
    read(path) {
      assert.equal(current, null, 'dos lecturas a la vez');
      log.push(`lee ${path}`);
      return new Promise((done, fail) => (current = { done, fail })).finally(() => (current = null));
    },
    async cancel() {
      log.push('cancela');
    },
    async discard(id) {
      log.push(`borra ${id}`);
    },
  };
}
const turn = () => new Promise((done) => setImmediate(done));

test('leer otra copia espera a que se detenga la que se canceló', async () => {
  const service = fakeService();
  const read = createCopyReader(() => service);
  const first = read('una');
  await turn();
  first.cancel();
  first.cancel();
  const second = read('dos');
  await turn();
  assert.deepEqual(service.log, ['lee una', 'cancela']);
  service.fail('Se canceló la lectura de la copia.');
  assert.equal(await first.done, null, 'cancelar no es un error');
  await turn();
  service.finish('b');
  assert.deepEqual(await second.done, { id: 'b' });
  assert.deepEqual(service.log, ['lee una', 'cancela', 'lee dos']);
});

test('si terminó de leer justo al cancelar, lo leído se borra', async () => {
  const service = fakeService();
  const run = createCopyReader(() => service)('una');
  await turn();
  run.cancel();
  service.finish('a');
  assert.equal(await run.done, null);
  assert.deepEqual(service.log, ['lee una', 'cancela', 'borra a']);
});

test('una que se cancela antes de empezar ni se lee; un error de verdad sí llega', async () => {
  const service = fakeService();
  const read = createCopyReader(() => service);
  const never = read('una');
  never.cancel();
  assert.equal(await never.done, null);
  const broken = read('dos');
  await turn();
  service.fail('La copia está dañada.');
  await assert.rejects(broken.done, /dañada/);
  broken.cancel(); // ya terminó: no hay nada que detener
  assert.deepEqual(service.log, ['lee dos']);
});
