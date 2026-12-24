import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DIRECTIONS, chunkOf, direction, distance, parseCoordinate, toNether, toOverworld } from './coords.mjs';

test('parseCoordinate: enteros con signo, vacío o basura → null', () => {
  assert.equal(parseCoordinate('120'), 120);
  assert.equal(parseCoordinate(' -120 '), -120);
  assert.equal(parseCoordinate('+5'), 5);
  assert.equal(parseCoordinate('\u221232'), -32);
  assert.ok(Object.is(parseCoordinate('-0'), 0));
  for (const bad of ['', '  ', '-', '12.5', '1,200', '1e3', 'abc', '--4', '99999999999999999999']) {
    assert.equal(parseCoordinate(bad), null, JSON.stringify(bad));
  }
  assert.equal(parseCoordinate(42), null);
});

test('parseCoordinate: solo lo que cabe en un mundo', () => {
  assert.equal(parseCoordinate('-30000000'), -30_000_000);
  assert.equal(parseCoordinate('30000001'), null);
  assert.equal(parseCoordinate('3000000000'), null, 'el motor la leería como otra coordenada');
});

test('chunkOf: bordes del chunk 0', () => {
  assert.deepEqual(chunkOf({ x: 0, z: 0 }), { cx: 0, cz: 0 });
  assert.deepEqual(chunkOf({ x: 15, z: 15 }), { cx: 0, cz: 0 });
  assert.deepEqual(chunkOf({ x: 16, z: 31 }), { cx: 1, cz: 1 });
  assert.deepEqual(chunkOf({ x: 32, z: 47 }), { cx: 2, cz: 2 });
});

test('chunkOf: coordenadas negativas redondean hacia abajo, no hacia cero', () => {
  assert.deepEqual(chunkOf({ x: -1, z: -1 }), { cx: -1, cz: -1 });
  assert.deepEqual(chunkOf({ x: -16, z: -16 }), { cx: -1, cz: -1 });
  assert.deepEqual(chunkOf({ x: -17, z: -32 }), { cx: -2, cz: -2 });
  assert.deepEqual(chunkOf({ x: -0.5, z: 15.9 }), { cx: -1, cz: 0 });
});

test('chunkOf: nunca devuelve -0', () => {
  const c = chunkOf({ x: -0, z: -0 });
  assert.ok(Object.is(c.cx, 0) && Object.is(c.cz, 0));
});

test('toNether: piso de ÷ 8, también con negativos', () => {
  assert.deepEqual(toNether({ x: 0, z: 7 }), { x: 0, z: 0 });
  assert.deepEqual(toNether({ x: 8, z: 15 }), { x: 1, z: 1 });
  assert.deepEqual(toNether({ x: -1, z: -8 }), { x: -1, z: -1 });
  assert.deepEqual(toNether({ x: -9, z: -16 }), { x: -2, z: -2 });
  assert.deepEqual(toNether({ x: 120, z: -120 }), { x: 15, z: -15 });
  // Con decimales (posición del jugador): -29.9 ÷ 8 = -3.7 → -4.
  assert.deepEqual(toNether({ x: 120.7, z: -29.9 }), { x: 15, z: -4 });
  const n = toNether({ x: -0, z: 3 });
  assert.ok(Object.is(n.x, 0) && Object.is(n.z, 0));
});

test('toOverworld: × 8 y vuelta exacta para enteros', () => {
  assert.deepEqual(toOverworld({ x: 15, z: -15 }), { x: 120, z: -120 });
  assert.deepEqual(toOverworld({ x: 0, z: -1 }), { x: 0, z: -8 });
  assert.ok(Object.is(toOverworld({ x: -0, z: 0 }).x, 0));
  for (const p of [{ x: 0, z: 0 }, { x: -1, z: 1 }, { x: 300, z: -225 }, { x: -4687, z: 12 }]) {
    assert.deepEqual(toNether(toOverworld(p)), p);
  }
});

test('distance: horizontal, simétrica y 0 para el mismo punto', () => {
  assert.equal(distance({ x: 5, z: -5 }, { x: 5, z: -5 }), 0);
  assert.equal(distance({ x: 0, z: 0 }, { x: 3, z: 4 }), 5);
  assert.equal(distance({ x: -3, z: -4 }, { x: 0, z: 0 }), 5);
  assert.equal(distance({ x: 1, z: 2 }, { x: 10, z: -20 }), distance({ x: 10, z: -20 }, { x: 1, z: 2 }));
  // La altura no cuenta.
  assert.equal(distance({ x: 0, y: 64, z: 0 }, { x: 0, y: -50, z: 10 }), 10);
});

test('direction: los 8 rumbos (−Z es el norte, +X es el este)', () => {
  const o = { x: 0, z: 0 };
  const cases = [
    [{ x: 0, z: -10 }, 'N'],
    [{ x: 10, z: -10 }, 'NE'],
    [{ x: 10, z: 0 }, 'E'],
    [{ x: 10, z: 10 }, 'SE'],
    [{ x: 0, z: 10 }, 'S'],
    [{ x: -10, z: 10 }, 'SW'],
    [{ x: -10, z: 0 }, 'W'],
    [{ x: -10, z: -10 }, 'NW'],
  ];
  for (const [to, expected] of cases) assert.equal(direction(o, to), expected, JSON.stringify(to));
  assert.deepEqual(DIRECTIONS, ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']);
});

test('direction: límites de sector a 22.5°', () => {
  const o = { x: 0, z: 0 };
  assert.equal(direction(o, { x: 4, z: -10 }), 'N'); // 21.8°
  assert.equal(direction(o, { x: 5, z: -10 }), 'NE'); // 26.6°
  assert.equal(direction(o, { x: -4, z: -10 }), 'N'); // -21.8° = 338.2°
  assert.equal(direction(o, { x: -5, z: -10 }), 'NW'); // 333.4°
  assert.equal(direction(o, { x: -1, z: -1000 }), 'N'); // casi 360°
  assert.equal(direction(o, { x: 10, z: 4 }), 'E'); // 111.8°
  assert.equal(direction(o, { x: 10, z: 5 }), 'SE'); // 116.6°
});

test('direction: desde un punto que no es el origen y con negativos', () => {
  assert.equal(direction({ x: -100, z: -100 }, { x: -200, z: -100 }), 'W');
  assert.equal(direction({ x: 15, z: -15 }, { x: 300, z: -225 }), 'NE');
});

test('direction: mismo punto → null', () => {
  assert.equal(direction({ x: 3, z: -7 }, { x: 3, z: -7 }), null);
});

test('rechaza puntos sin x o z numéricos', () => {
  assert.throws(() => chunkOf({ x: Number.NaN, z: 0 }), TypeError);
  assert.throws(() => toNether({ x: 1 }), TypeError);
  assert.throws(() => toOverworld(null), TypeError);
  assert.throws(() => distance({ x: 0, z: 0 }, { x: '5', z: 0 }), TypeError);
  assert.throws(() => direction({ x: 0, z: 0 }, { x: Infinity, z: 0 }), TypeError);
});
