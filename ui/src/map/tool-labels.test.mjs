import assert from 'node:assert/strict';
import { test } from 'node:test';
import { placeLabels } from './tool-labels.mjs';

const area = { x0: 0, y0: 0, x1: 475, y1: 600 };
const point = (id, x, y, label = id, variant = 'target') => ({ id, x, y, label, variant });
const line = (id, a, b, label) => ({ id, from: a, to: b, label });

test('la etiqueta va a la derecha, o donde quepa', () => {
  const { sides } = placeLabels({ points: [point('a', 100, 100), point('b', 465, 300), point('c', 5, 500, 'Arboleda de cerezos')], lines: [], area });
  assert.deepEqual([...sides], [['a', 'right'], ['b', 'left'], ['c', 'right']]);
});

test('no queda debajo de los botones del mapa', () => {
  const controls = { x0: 420, y0: 280, x1: 467, y1: 590 };
  const hit = point('Aldea', 380, 345, 'Aldea', 'hit');
  assert.equal(placeLabels({ points: [hit], lines: [], area }).sides.get('Aldea'), 'right');
  assert.equal(placeLabels({ points: [hit], lines: [], area, taken: [controls] }).sides.get('Aldea'), 'left');
});

test('no se enciman entre ellas ni tapan otro punto; la base se acomoda primero', () => {
  // Como en un mapa angosto: la arboleda a la izquierda de la base y la aldea a la derecha.
  const base = point('base', 238, 302, 'Lugar 1', 'base');
  const cherry = point('cerezos', 86, 302, 'Arboleda de cerezos');
  const { sides, spots } = placeLabels({ points: [cherry, point('aldea', 392, 345, 'Aldea', 'hit'), base], lines: [line('w', base, { x: 392, y: 345 }, '160 bloques')], area });
  assert.equal(sides.get('base'), 'right');
  assert.notEqual(sides.get('cerezos'), 'right', 'taparía la base');
  assert.equal(spots.has('w'), false, 'la distancia no cabe junto a «Lugar 1»; está en el panel');
});

test('la distancia busca otro lugar en su línea antes de desaparecer', () => {
  const a = { x: 40, y: 300 };
  const b = { x: 440, y: 300 };
  const near = placeLabels({ points: [point('p', 240, 300, null)], lines: [line('w', a, b, '900 m')], area });
  assert.deepEqual(near.spots.get('w'), { x: 180, y: 300 });
});

test('un portal de la otra dimensión lleva su nombre abajo', () => {
  assert.equal(placeLabels({ points: [point('n', 200, 200, 'N', 'far-portal')], lines: [], area }).sides.get('n'), 'below');
});
