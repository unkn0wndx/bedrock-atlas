// "Dónde hacer mi base": cada resultado se compara con revisar todos los cuadros uno por uno.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BASE_CELL, LAND_BIT, cellCenter, distanceToBit, findBaseSpots, keepWide, nearestPointFinder } from './base-spots.mjs';

/** Números al azar, siempre los mismos. */
function randomFrom(seed) {
  let s = seed;
  return (n) => {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    return Math.floor((s / 2 ** 32) * n);
  };
}

/** Una cuadrícula de `side` cuadros centrada en 0, con manchas de un bioma y de agua. */
function randomGrid(rnd, side, biomes, bits = 1) {
  const mask = new Uint8Array(side * side).fill(LAND_BIT);
  const blob = (fn) => {
    const [ci, cj, r] = [rnd(side), rnd(side), 1 + rnd(3)];
    for (let j = Math.max(0, cj - r); j <= Math.min(side - 1, cj + r); j++) for (let i = Math.max(0, ci - r); i <= Math.min(side - 1, ci + r); i++) fn(j * side + i);
  };
  for (let n = 0; n < 6; n++) blob((k) => (mask[k] &= ~LAND_BIT));
  for (let b = 1; b <= bits; b++) for (let n = 0; n < biomes; n++) blob((k) => (mask[k] |= LAND_BIT << b));
  const half = Math.floor(side / 2);
  return { cx0: -half, cz0: -half, w: side, h: side, mask };
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** Todos los cuadros con su distancia a cada cosa, comparando contra todo. */
function everyCell(grid, wishes) {
  const all = Array.from(grid.mask, (bits, k) => ({ bits, x: cellCenter(grid.cx0 + (k % grid.w)), z: cellCenter(grid.cz0 + Math.floor(k / grid.w)) }));
  const lists = wishes.map((w) => w.points ?? all.filter((c) => c.bits & w.bit));
  return all.map((c) => ({ ...c, near: lists.map((list) => list.reduce((min, p) => Math.min(min, dist(c, p)), Infinity)) }));
}

test('la distancia al bioma más cercano es la misma que comparando todos los cuadros', () => {
  const rnd = randomFrom(7);
  for (let n = 0; n < 12; n++) {
    const grid = randomGrid(rnd, 19 + rnd(12), 1 + rnd(4));
    const field = distanceToBit(grid, 2);
    everyCell(grid, [{ bit: 2 }]).forEach((c, k) => assert.ok(Math.abs(field[k] - c.near[0]) < 1e-6, `cuadro ${k}`));
  }
  const empty = { cx0: 0, cz0: 0, w: 4, h: 3, mask: new Uint8Array(12) };
  assert.ok(distanceToBit(empty, 2).every((d) => d === Infinity));
});

test('solo quedan las manchas anchas, igual que probando cada cuadrado', () => {
  const rnd = randomFrom(5);
  for (let n = 0; n < 12; n++) {
    const grid = randomGrid(rnd, 24, 5);
    const out = keepWide(grid, 2, 5);
    const at = (i, j) => grid.mask[j * grid.w + i] & 2;
    const wide = new Set();
    const square = (i, j) => Array.from({ length: 25 }, (_, k) => [i + (k % 5), j + Math.floor(k / 5)]);
    for (let j = 0; j + 5 <= grid.h; j++) for (let i = 0; i + 5 <= grid.w; i++) if (square(i, j).every(([a, b]) => at(a, b))) for (const [a, b] of square(i, j)) wide.add(b * grid.w + a);
    out.mask.forEach((bits, k) => assert.equal(bits, (grid.mask[k] & ~2) | (wide.has(k) ? 2 : 0)));
  }
});

test('el punto más cercano es el mismo que comparándolos todos, también desde afuera', () => {
  const rnd = randomFrom(3);
  for (const count of [1, 40, 300, 1500]) {
    const points = Array.from({ length: count }, () => ({ x: rnd(4000) - 2000, z: rnd(900) }));
    const find = nearestPointFinder(points);
    for (let n = 0; n < 400; n++) {
      const p = { x: rnd(9000) - 4500, z: rnd(9000) - 4500 };
      assert.equal(dist(points[find(p.x, p.z)], p), Math.min(...points.map((q) => dist(q, p))));
    }
  }
  assert.equal(nearestPointFinder([])(0, 0), -1);
});

test('los lugares cumplen, son los primeros que hay y ninguna zona se queda fuera', () => {
  const rnd = randomFrom(11);
  let some = 0;
  for (let n = 0; n < 40; n++) {
    const grid = randomGrid(rnd, 71, 3);
    const near = [128, 250, 400][n % 3];
    const wishes = [{ points: Array.from({ length: 3 + rnd(70) }, () => ({ x: rnd(2272) - 1136, z: rnd(2272) - 1136 })) }, { bit: 2 }];
    const origin = { x: rnd(300) - 150, z: rnd(300) - 150 };
    const reach = 700;
    const { spots, complete } = findBaseSpots({ origin, near, reach, grid, wishes, max: 100 });
    const good = everyCell(grid, wishes).filter((c) => c.bits & LAND_BIT && dist(c, origin) <= reach && c.near.every((d) => d <= near));
    assert.equal(complete, good.length > 0);
    if (!complete) continue;
    some++;
    for (const s of spots) {
      const cell = good.find((c) => c.x === s.x && c.z === s.z);
      assert.ok(cell, 'cumple y es tierra');
      s.near.forEach((q, i) => assert.ok(Math.abs(q.distance - cell.near[i]) < 1e-6, 'con su distancia de verdad'));
    }
    // Todo cuadro que cumple está en la zona de algún lugar, y los lugares no comparten nada.
    for (const c of good) assert.ok(spots.some((s) => dist(s, c) <= 2 * near));
    for (const a of spots) for (const b of spots) assert.ok(a === b || dist(a, b) > 2 * near);
    // El que cumple más cerca del punto de partida está en la zona de uno de ellos, y ese es céntrico.
    const first = good.reduce((a, b) => (dist(b, origin) < dist(a, origin) ? b : a));
    const best = Math.min(...good.filter((c) => dist(c, first) <= near).map((c) => Math.max(...c.near)));
    assert.ok(spots.some((s) => dist(s, first) <= near && Math.abs(Math.max(...s.near.map((q) => q.distance)) - best) < 1e-6));
    assert.deepEqual(spots.map((s) => s.distance), spots.map((s) => s.distance).toSorted((a, b) => a - b));
  }
  assert.ok(some > 20, `solo ${some} casos con lugares`);
});

test('al ver más lejos se agregan lugares después, sin cambiar los que ya salieron', () => {
  const rnd = randomFrom(23);
  let grew = 0;
  for (let n = 0; n < 15; n++) {
    const grid = randomGrid(rnd, 101, 8);
    const wishes = [{ points: Array.from({ length: 60 }, () => ({ x: rnd(3200) - 1600, z: rnd(3200) - 1600 })) }, { bit: 2 }];
    const args = { origin: { x: 0, z: 0 }, near: 200, grid, wishes, max: 5 };
    const last = findBaseSpots({ ...args, reach: 1300 });
    for (const reach of [500, 800, 1100]) {
      const part = findBaseSpots({ ...args, reach, done: false });
      assert.deepEqual(part.spots, last.spots.slice(0, part.spots.length));
      if (part.enough) assert.equal(part.spots.length, 5);
      grew += part.spots.length > 0 && part.spots.length < last.spots.length ? 1 : 0;
    }
  }
  assert.ok(grew > 5);
});

/** Una cuadrícula toda de tierra, con el bioma en los cuadros que diga `has`. */
function plainGrid(half, has = () => false) {
  const side = 2 * half + 1;
  const mask = Uint8Array.from({ length: side * side }, (_, k) => LAND_BIT | (has((k % side) - half, Math.floor(k / side) - half) ? 2 : 0));
  return { cx0: -half, cz0: -half, w: side, h: side, mask };
}

test('si ninguno cumple, da los que menos se pasan y dice a cuánto queda cada cosa', () => {
  const grid = plainGrid(60, (i) => i === 40);
  const args = { origin: { x: 0, z: 0 }, near: 300, reach: 1500, grid, wishes: [{ points: [{ x: 16, z: 16 }] }, { bit: 2 }] };
  const { spots, complete, absent } = findBaseSpots(args);
  assert.equal(complete, false);
  assert.deepEqual(absent, []);
  const cost = (c) => c.near.reduce((sum, d) => sum + (d > 300 ? Math.min(d - 300, 1200) + BASE_CELL : 0), 0);
  const best = Math.min(...everyCell(grid, args.wishes).filter((c) => dist(c, args.origin) <= 1500).map(cost));
  assert.ok(Math.abs(cost({ near: spots[0].near.map((q) => q.distance) }) - best) < 1e-6);
  assert.equal(spots[0].near.filter((q) => q.distance > 300).length, 1, 'le falta solo una de las dos');
  assert.deepEqual(findBaseSpots({ ...args, done: false }).spots, [], 'antes de terminar no se conforma');
});

test('lo muy lejano no aleja la base de lo demás', () => {
  const wishes = [{ points: [{ x: 16, z: 16 }] }, { points: [{ x: 16, z: 48 }] }, { points: [{ x: 90_000, z: 16 }] }];
  const { spots } = findBaseSpots({ origin: { x: 0, z: 0 }, near: 250, reach: 1500, grid: plainGrid(60), wishes, max: 1 });
  assert.deepEqual(spots[0].near.map((q) => q.distance <= 250), [true, true, false]);
});

test('lo que no hay en ningún lado se dice, y se busca lugar para lo demás', () => {
  const args = { origin: { x: 0, z: 0 }, near: 250, reach: 1500, grid: plainGrid(60) };
  const { spots, complete, absent } = findBaseSpots({ ...args, wishes: [{ points: [{ x: 500, z: 16 }] }, { bit: 2 }, { points: [] }] });
  assert.equal(complete, false);
  assert.deepEqual(absent, [1, 2]);
  assert.ok(spots[0].near[0].distance <= 250);
  assert.deepEqual(spots[0].near.slice(1), [null, null]);
  assert.deepEqual(findBaseSpots({ ...args, wishes: [{ bit: 2 }] }), { spots: [], complete: false, absent: [0], enough: false });
});
