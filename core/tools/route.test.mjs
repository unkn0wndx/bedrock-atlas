import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distance } from './coords.mjs';
import { MAX_ROUTE_STOPS, planRoute } from './route.mjs';

/** Siempre los mismos números "al azar". */
function randomPoints(n, seed) {
  let s = seed;
  const next = () => (s = (s * 48271) % 2147483647) / 2147483647;
  return Array.from({ length: n }, () => ({ x: Math.round((next() - 0.5) * 4000), z: Math.round((next() - 0.5) * 4000) }));
}

function* permutations(list) {
  if (list.length < 2) yield list;
  for (let i = 0; i < list.length; i++) for (const rest of permutations([...list.slice(0, i), ...list.slice(i + 1)])) yield [list[i], ...rest];
}

function walk(stops, order, from, back) {
  const points = [...(from ? [from] : []), ...order.map((i) => stops[i]), ...(from && back ? [from] : [])];
  return points.slice(1).reduce((sum, p, i) => sum + distance(points[i], p), 0);
}

const near = (a, b, message) => assert.ok(Math.abs(a - b) < 1e-6, message ?? `${a} no es ${b}`);

test('sin lugares, con uno y en fila', () => {
  assert.deepEqual(planRoute([]), { order: [], legs: [], distance: 0 });
  assert.deepEqual(planRoute([{ x: 30, z: 40 }], { from: { x: 0, z: 0 } }), { order: [0], legs: [50], distance: 50 });
  assert.deepEqual(planRoute([{ x: 30, z: 40 }], { from: { x: 0, z: 0 }, back: true }), { order: [0], legs: [50, 50], distance: 100 });
  const row = [{ x: 300, z: 0 }, { x: 100, z: 0 }, { x: 200, z: 0 }];
  assert.deepEqual(planRoute(row, { from: { x: 0, z: 0 } }).order, [1, 2, 0]);
  assert.equal(planRoute(row).distance, 200, 'sin salida se empieza por una punta');
});

test('con pocos lugares da el camino más corto que hay', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const stops = randomPoints(6, seed);
    for (const [from, back] of [[{ x: 100, z: -50 }, false], [{ x: 100, z: -50 }, true], [null, false]]) {
      const route = planRoute(stops, { from, back });
      let best = Infinity;
      for (const order of permutations([0, 1, 2, 3, 4, 5])) best = Math.min(best, walk(stops, order, from, back));
      near(route.distance, best, `semilla ${seed}`);
      near(route.distance, walk(stops, route.order, from, back));
      near(route.legs.reduce((a, b) => a + b, 0), route.distance);
    }
  }
});

test('con más, queda muy cerca del más corto', () => {
  let worst = 1;
  for (let seed = 1; seed <= 20; seed++) {
    const stops = randomPoints(11, seed * 7);
    const from = { x: 0, z: 0 };
    worst = Math.max(worst, planRoute(stops, { from, exactUpTo: 0 }).distance / planRoute(stops, { from, exactUpTo: 11 }).distance);
  }
  assert.ok(worst < 1.03, `${worst}`);
});

test('con el máximo pasa por todos una vez y no tarda', () => {
  const stops = randomPoints(MAX_ROUTE_STOPS, 99);
  const started = performance.now();
  const route = planRoute(stops, { from: { x: 0, z: 0 }, back: true });
  assert.ok(performance.now() - started < 1000);
  assert.deepEqual([...route.order].sort((a, b) => a - b), stops.map((_, i) => i));
  assert.throws(() => planRoute([...stops, { x: 1, z: 1 }]), /demasiados/);
});

test('varios lugares en el mismo punto no lo confunden', () => {
  const same = Array.from({ length: 12 }, () => ({ x: 5, z: 5 }));
  assert.equal(planRoute(same, { from: { x: 5, z: 5 } }).distance, 0);
});
