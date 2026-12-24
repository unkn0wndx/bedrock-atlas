import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isBigText } from './use-big-text.js';

test('la barra rápida pasa a dos columnas con la letra de 150 % o más', () => {
  assert.deepEqual([85, 100, 130, 150, 180, 200].map(isBigText), [false, false, false, true, true, true]);
});
