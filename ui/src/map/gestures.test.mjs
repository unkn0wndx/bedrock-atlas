import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DOUBLE_TAP_MS,
  clampSheetDrag,
  isDoubleTap,
  movedBeyond,
  pinchFrame,
  pinchStep,
  sheetAfterDrag,
  sheetAfterTap,
  sheetAfterTool,
} from './gestures.mjs';
import { panBy, screenToWorld, zoomAt } from './view.mjs';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

test('pinchFrame da el punto medio y la distancia', () => {
  assert.deepEqual(pinchFrame({ x: 0, y: 0 }, { x: 30, y: 40 }), { x: 15, y: 20, dist: 50 });
});

test('separar los dedos acerca; juntarlos aleja', () => {
  const prev = pinchFrame({ x: 100, y: 100 }, { x: 200, y: 100 });
  assert.equal(pinchStep(prev, pinchFrame({ x: 50, y: 100 }, { x: 250, y: 100 })).factor, 2);
  assert.equal(pinchStep(prev, pinchFrame({ x: 125, y: 100 }, { x: 175, y: 100 })).factor, 0.5);
});

test('mover los dos dedos juntos solo mueve el mapa', () => {
  const step = pinchStep(pinchFrame({ x: 0, y: 0 }, { x: 10, y: 0 }), pinchFrame({ x: 20, y: 5 }, { x: 30, y: 5 }));
  assert.deepEqual(step, { factor: 1, dx: 20, dy: 5, x: 25, y: 5 });
});

test('con los dedos encimados no se acerca a infinito', () => {
  const step = pinchStep({ x: 0, y: 0, dist: 0 }, { x: 0, y: 0, dist: 20 });
  assert.equal(step.factor, 1);
});

test('el bloque que estaba entre los dedos sigue entre los dedos', () => {
  const view = { cx: 100, cz: -50, bpp: 2, width: 400, height: 800 };
  const prev = pinchFrame({ x: 100, y: 300 }, { x: 200, y: 300 });
  const next = pinchFrame({ x: 120, y: 340 }, { x: 280, y: 360 });
  const before = screenToWorld(view, prev.x, prev.y);
  const step = pinchStep(prev, next);
  const after = zoomAt(panBy(view, step.dx, step.dy), step.factor, step.x, step.y);
  const there = screenToWorld(after, next.x, next.y);
  near(there.x, before.x);
  near(there.z, before.z);
  assert.ok(after.bpp < view.bpp, 'se acercó');
});

test('un toque se vuelve arrastre al pasar el margen', () => {
  assert.equal(movedBeyond({ x: 0, y: 0 }, { x: 5, y: 5 }), false);
  assert.equal(movedBeyond({ x: 0, y: 0 }, { x: 8, y: 6 }), true);
});

test('doble toque: rápido y en el mismo lugar', () => {
  const first = { t: 1000, x: 50, y: 50 };
  assert.equal(isDoubleTap(null, first), false);
  assert.equal(isDoubleTap(first, { t: 1200, x: 60, y: 55 }), true);
  assert.equal(isDoubleTap(first, { t: 1000 + DOUBLE_TAP_MS + 1, x: 50, y: 50 }), false, 'muy lento');
  assert.equal(isDoubleTap(first, { t: 1100, x: 120, y: 50 }), false, 'muy lejos');
  assert.equal(isDoubleTap(first, { t: 900, x: 50, y: 50 }), false, 'reloj hacia atrás');
});

test('deslizar la manija sube o baja un estado a la vez', () => {
  assert.equal(sheetAfterDrag('peek', -60), 'half');
  assert.equal(sheetAfterDrag('half', -60), 'full');
  assert.equal(sheetAfterDrag('full', -200), 'full');
  assert.equal(sheetAfterDrag('full', 60), 'half');
  assert.equal(sheetAfterDrag('half', 60), 'peek');
  assert.equal(sheetAfterDrag('peek', 200), 'peek');
  assert.equal(sheetAfterDrag('half', 20), 'half', 'poco movimiento no cambia nada');
  assert.equal(sheetAfterDrag('raro', -60), 'half', 'un estado desconocido cuenta como cerrado');
});

test('tocar la manija abre o cierra', () => {
  assert.equal(sheetAfterTap('peek'), 'half');
  assert.equal(sheetAfterTap('half'), 'peek');
  assert.equal(sheetAfterTap('full'), 'peek');
});

test('el panel no se arrastra más allá de sus bordes', () => {
  assert.equal(clampSheetDrag('full', -30), 0);
  assert.equal(clampSheetDrag('full', 30), 30);
  assert.equal(clampSheetDrag('peek', 30), 0);
  assert.equal(clampSheetDrag('peek', -30), -30);
  assert.equal(clampSheetDrag('half', -30), -30);
});

test('al cerrar una herramienta el panel queda como estaba', () => {
  for (const sheet of ['peek', 'half', 'full']) assert.equal(sheetAfterTool({ sheet, selected: false }), sheet);
  assert.equal(sheetAfterTool({ sheet: 'half', selected: true }), 'peek', 'lo abrió lo que tenías elegido, que ya no lo está');
});
