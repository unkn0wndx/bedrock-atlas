import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flipSign, selectionAfterFlip } from './signed-text.mjs';

test('flipSign: pone y quita el signo, también con el campo vacío', () => {
  assert.equal(flipSign('120'), '-120');
  assert.equal(flipSign('-120'), '120');
  assert.equal(flipSign(''), '-');
  assert.equal(flipSign('-'), '');
  assert.equal(flipSign(' +5 '), '-5');
  assert.equal(flipSign('\u221264'), '64');
});

test('selectionAfterFlip: con todo elegido, escribir encima no borra el signo', () => {
  assert.deepEqual(selectionAfterFlip('120', '-120', 0, 3), [1, 4]);
  assert.deepEqual(selectionAfterFlip('-120', '120', 0, 4), [0, 3]);
});

test('selectionAfterFlip: el cursor sigue en su dígito', () => {
  assert.deepEqual(selectionAfterFlip('120', '-120', 2, 2), [3, 3]);
  assert.deepEqual(selectionAfterFlip('-120', '120', 4, 4), [3, 3]);
  assert.deepEqual(selectionAfterFlip('-120', '120', 0, 0), [0, 0]);
  assert.deepEqual(selectionAfterFlip('', '-', 0, 0), [1, 1]);
});
