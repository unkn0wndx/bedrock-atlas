import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DIGIT_ROWS, digitRuns, fitCell } from './digits.mjs';

test('todas las cifras miden lo mismo: el número no baila al cambiar', () => {
  for (const c of '0123456789') assert.equal(digitRuns(c).width, 5, c);
  assert.equal(digitRuns('111').width, digitRuns('888').width);
  assert.equal(new Set([...'0123456789'].map((c) => JSON.stringify(digitRuns(c).runs))).size, 10, 'y ninguna se parece a otra');
});

test('los pixeles caen adentro', () => {
  const { width, height, runs } = digitRuns('-1,240.5');
  assert.ok(runs.length > 0);
  for (const { x, y, w } of runs) assert.ok(x >= 0 && y >= 0 && y < height && x + w <= width);
  assert.deepEqual([height, digitRuns('1240').height], [DIGIT_ROWS + 1, DIGIT_ROWS], 'la coma baja un renglón');
});

test('entiende el formato de cada idioma', () => {
  assert.equal(digitRuns('1\u202f240').width, digitRuns('1 240').width, 'francés');
  assert.deepEqual(digitRuns('\u22125'), digitRuns('-5'));
  assert.deepEqual(digitRuns('x5'), digitRuns('5'), 'lo que no está dibujado se salta');
  assert.deepEqual(digitRuns(''), { width: 0, height: DIGIT_ROWS, runs: [] });
});

test('el tamaño es el más grande que cabe, en pixeles enteros de la pantalla', () => {
  assert.equal(fitCell('214', 200, 5), 5);
  assert.equal(fitCell('-12345', 100, 5), 2);
  assert.equal(fitCell('-12345', 100, 5, 2), 2.5, 'con dos pixeles por cada uno, los medios también son enteros');
  assert.equal(fitCell('-30000000', 10, 5), 1);
});
