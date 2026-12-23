import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cellKey, compareNear, nearestPatches, squareRing } from './nearest.mjs';

const inside = (r, x, z) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;

test('los anillos cubren todo una sola vez, también alrededor de un punto negativo', () => {
  const center = { x: -7, z: 3 };
  const rects = [squareRing(center, -1, 2), squareRing(center, 2, 5), squareRing(center, 5, 9)].flat();
  for (let z = center.z - 12; z <= center.z + 12; z++) {
    for (let x = center.x - 12; x <= center.x + 12; x++) {
      const far = Math.max(Math.abs(x - center.x), Math.abs(z - center.z));
      assert.equal(rects.filter((r) => inside(r, x, z)).length, far <= 9 ? 1 : 0, `${x},${z}`);
    }
  }
});

test('un anillo sin ancho no da nada', () => {
  assert.deepEqual(squareRing({ x: 0, z: 0 }, 5, 5), []);
  assert.deepEqual(squareRing({ x: 0, z: 0 }, -1, 0), [{ x0: 0, z0: 0, x1: 0, z1: 0 }]);
});

test('un empate de distancia siempre se ordena igual: al norte y después al oeste', () => {
  const pts = [
    { x: 10, z: 0, distance: 10 },
    { x: 0, z: 10, distance: 10 },
    { x: -10, z: 0, distance: 10 },
    { x: 0, z: -10, distance: 10 },
    { x: 1, z: 1, distance: 1 },
  ];
  const order = (list) => [...list].sort(compareNear).map((p) => `${p.x},${p.z}`);
  assert.deepEqual(order(pts), ['1,1', '0,-10', '-10,0', '10,0', '0,10']);
  assert.deepEqual(order([...pts].reverse()), order(pts));
});

const cell = (cx, cz) => ({ cx, cz, x: cx * 64, z: cz * 64, distance: Math.hypot(cx * 64, cz * 64) });

test('cada mancha sale una vez, con su celda más cercana', () => {
  const cells = [cell(5, 0), cell(4, 0), cell(4, 1), cell(-10, -10), cell(-11, -10)];
  assert.deepEqual(
    nearestPatches(cells, { reach: 10_000 }).map((c) => [c.cx, c.cz]),
    [[4, 0], [-10, -10]],
  );
});

test('dos pedazos a dos celdas son la misma mancha; a tres, otra', () => {
  assert.equal(nearestPatches([cell(1, 0), cell(3, 0)], { reach: 10_000 }).length, 1);
  assert.equal(nearestPatches([cell(1, 0), cell(4, 0)], { reach: 10_000 }).length, 2);
});

test('una mancha más lejos de lo ya visto espera: puede haber otra más cerca', () => {
  const cells = [cell(2, 0), cell(20, 0)];
  assert.equal(nearestPatches(cells, { reach: 512 }).length, 1);
  assert.equal(nearestPatches(cells, { reach: 20 * 64 }).length, 2, 'justo en el límite ya cuenta');
});

test('una mancha que ya se dio no se repite aunque crezca', () => {
  const taken = new Set([cellKey(2, 0)]);
  assert.deepEqual(nearestPatches([cell(2, 0), cell(3, 0), cell(1, 1)], { reach: 10_000, taken }), []);
  assert.deepEqual(nearestPatches([], { reach: 100 }), []);
});

test('la llave de una celda no se repite con negativos', () => {
  const keys = new Set();
  for (let z = -30; z <= 30; z++) for (let x = -30; x <= 30; x++) keys.add(cellKey(x, z));
  assert.equal(keys.size, 61 * 61);
  assert.notEqual(cellKey(-468_750, 468_750), cellKey(468_750, -468_750));
  assert.ok(Number.isSafeInteger(cellKey(468_750, 468_750)));
});
