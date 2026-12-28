import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blockAt } from './view.mjs';
import { LONG_PRESS_MS, besideOf, pinPointOf, placeMenu } from './point-menu.mjs';
import { DOUBLE_TAP_MS } from './gestures.mjs';

const area = { width: 800, height: 600 };
const menu = { width: 220, height: 160 };

test('el menú se abre abajo a la derecha del punto', () => {
  assert.deepEqual(placeMenu({ x: 100, y: 100 }, menu, area), { left: 112, top: 112 });
});

test('cerca del borde se abre del otro lado', () => {
  assert.deepEqual(placeMenu({ x: 700, y: 550 }, menu, area), { left: 700 - 12 - 220, top: 550 - 12 - 160 });
});

test('nunca se sale del área, aunque no quepa de ningún lado', () => {
  const p = placeMenu({ x: 50, y: 50 }, { width: 400, height: 300 }, { width: 300, height: 200 });
  assert.equal(p.left, 8);
  assert.equal(p.top, 8);
  const q = placeMenu({ x: 790, y: 5 }, menu, area);
  assert.ok(q.left >= 8 && q.left + menu.width <= area.width - 8);
  assert.ok(q.top >= 8);
});

test('las flechas de los lados pasan a la otra columna, a la misma altura', () => {
  const box = (left, top) => ({ left, top, width: 200, height: 44 });
  const two = [box(0, 0), box(0, 44), box(0, 88), box(210, 0), box(210, 44)];
  assert.equal(besideOf(two, 1, 1), 4);
  assert.equal(besideOf(two, 4, -1), 1);
  assert.equal(besideOf(two, 2, 1), 4, 'la más cercana, si la otra columna es más corta');
  assert.equal(besideOf(two, 3, 1), 4, 'sin columna de ese lado, la siguiente');
  assert.equal(besideOf(two, 0, -1), 4, 'y desde la primera, la última');
  const one = [box(0, 0), box(0, 44)];
  assert.deepEqual([besideOf(one, 0, 1), besideOf(one, 1, 1)], [1, 0]);
});

test('mantener presionado dura más que un doble toque', () => {
  assert.ok(LONG_PRESS_MS > DOUBLE_TAP_MS);
});

test('el punto del menú es el bloque bajo el puntero (hacia abajo también en negativos)', () => {
  const view = { cx: 0, cz: 0, bpp: 2, width: 400, height: 300 };
  assert.deepEqual(blockAt(view, 200, 150), { x: 0, z: 0 });
  assert.deepEqual(blockAt(view, 199, 149), { x: -2, z: -2 });
  assert.deepEqual(blockAt(view, 210.4, 140), { x: 20, z: -20 });
});

/** Un elemento de mentira con lo que usa pinPointOf. */
function fakeTarget(pin) {
  return { closest: (sel) => (sel === '[data-x][data-z]' ? pin : null) };
}

test('sobre un pin, el punto es el de la estructura o el marcador', () => {
  assert.deepEqual(pinPointOf(fakeTarget({ dataset: { x: '120', z: '-340' } })), { x: 120, z: -340 });
  assert.equal(pinPointOf(fakeTarget(null)), null, 'en el mapa vacío no hay pin');
  assert.equal(pinPointOf(fakeTarget({ dataset: { x: '1.5', z: '2' } })), null);
  assert.equal(pinPointOf(null), null);
});

test('sobre un grupo se sabe que no es una sola estructura', () => {
  assert.deepEqual(pinPointOf(fakeTarget({ dataset: { x: '8', z: '16', grouped: 'true' } })), { x: 8, z: 16, grouped: true });
});

test('sobre un marcador, también dice cuál es', () => {
  assert.deepEqual(pinPointOf(fakeTarget({ dataset: { x: '96', z: '-150', markerId: 'marker-portal' } })), { x: 96, z: -150, markerId: 'marker-portal' });
});
