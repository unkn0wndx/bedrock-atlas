import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { offersRealMap, readFineWorlds, saveFineWorld } from './real-map-offer.mjs';

const FOLDER = 'C:\\mundos\\castillo';
const world = /** @type {any} */ ({ id: 'w1', sourceFolder: FOLDER, isCustomMap: false, realMap: null });
const detected = (extra = {}) => /** @type {any} */ ([{ sourceFolder: FOLDER.toUpperCase(), isCustomMap: true, error: null, ...extra }]);

afterEach(() => {
  delete globalThis.localStorage;
});

test('avisa solo si la carpeta del mundo dice que está hecho a mano y nadie lo ha marcado', () => {
  assert.equal(offersRealMap(world, detected(), []), true);
  assert.equal(offersRealMap(world, null, []), false, 'todavía se están buscando');
  assert.equal(offersRealMap(world, detected({ isCustomMap: false }), []), false);
  assert.equal(offersRealMap(world, detected({ error: 'Falta level.dat' }), []), false);
  assert.equal(offersRealMap({ ...world, sourceFolder: null }, detected(), []), false, 'uno de consola');
  assert.equal(offersRealMap({ ...world, isCustomMap: true }, detected(), []), false, 'su tarjeta ya lo dice');
  assert.equal(offersRealMap({ ...world, realMap: { id: 'x' } }, detected(), []), false);
});

test('«Está bien así» se recuerda por mundo', () => {
  const saved = new Map();
  globalThis.localStorage = /** @type {any} */ ({ getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v) });
  assert.deepEqual(readFineWorlds(), []);
  assert.deepEqual(saveFineWorld('w1'), ['w1']);
  assert.deepEqual(saveFineWorld('w2'), ['w1', 'w2']);
  assert.deepEqual(saveFineWorld('w1'), ['w1', 'w2'], 'no se repite');
  assert.equal(offersRealMap(world, detected(), readFineWorlds()), false);
  assert.equal(offersRealMap({ ...world, id: 'w3' }, detected(), readFineWorlds()), true);
  saved.set([...saved.keys()][0], '{roto');
  assert.deepEqual(readFineWorlds(), [], 'algo dañado cuenta como nada');
});

test('sin almacenamiento local no falla', () => {
  assert.deepEqual(readFineWorlds(), []);
  assert.deepEqual(saveFineWorld('w1'), ['w1']);
});
