import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readCoordinate } from '../../../core/tools/coords.mjs';
import { coordinateProblem } from './tool-text.js';

const problemOf = (text) => coordinateProblem(readCoordinate(text).problem);

test('fuera del mundo se dice el límite, no que falta un número entero', () => {
  assert.equal(problemOf('40000000'), 'Entre -30,000,000 y 30,000,000');
  assert.equal(problemOf('12.5'), 'Número entero');
  assert.equal(problemOf(''), 'Número entero');
  assert.equal(problemOf('-42'), null);
});
