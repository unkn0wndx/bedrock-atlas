import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newerWorlds } from './newer-worlds.mjs';

const world = (gameVersion, more = {}) => ({ name: gameVersion, gameVersion, ...more });
const names = (worlds, upTo = '26.70') => newerWorlds(worlds, upTo).map((w) => w.name);

test('solo cuentan los mundos de una versión más nueva que la que se sabe calcular', () => {
  assert.deepEqual(names([world('1.21.132'), world('26.60'), world('26.70'), world('26.80'), world('27.0')]), ['26.80', '27.0']);
});

test('una corrección de la misma versión no es más nueva', () => {
  assert.deepEqual(names([world('26.71'), world('26.72'), world('26.70.2')]), []);
  assert.deepEqual(names([world('1.21.133'), world('1.21.140')], '1.21.130'), ['1.21.140']);
});

test('sin versión anotada, hecho a mano o sin saber hasta dónde llega el motor, no se avisa', () => {
  assert.deepEqual(names([world(null), world('26.80', { isCustomMap: true })]), []);
  assert.deepEqual(names([world('26.80')], null), []);
});
