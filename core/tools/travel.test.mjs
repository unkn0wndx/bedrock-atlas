import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toNether } from './coords.mjs';
import { WALK_SPEED } from './nether.mjs';
import { SPRINT_SPEED, bearing, planTravel, pointInDim } from './travel.mjs';

test('el camino: distancia, rumbo, lo que cambian X y Z y los tiempos', () => {
  const t = planTravel({ x: -10, z: 20 }, { x: 290, z: -380 });
  assert.deepEqual([t.distance, t.direction, t.dx, t.dz], [500, 'NE', 300, -400]);
  assert.equal(t.walkSeconds, Math.round(500 / WALK_SPEED));
  assert.equal(t.sprintSeconds, Math.round(500 / SPRINT_SPEED));
  assert.ok(t.sprintSeconds < t.walkSeconds);
});

test('el norte es -Z y el sur +Z, también con coordenadas negativas', () => {
  assert.equal(planTravel({ x: -5, z: -100 }, { x: -5, z: -900 }).direction, 'N');
  assert.equal(planTravel({ x: -5, z: -900 }, { x: -5, z: -100 }).direction, 'S');
  assert.equal(planTravel({ x: -5, z: 0 }, { x: -500, z: 0 }).direction, 'W');
});

test('si ya estás ahí no hay rumbo ni tiempo', () => {
  assert.deepEqual(planTravel({ x: 3, z: -3 }, { x: 3, z: -3 }), { distance: 0, direction: null, dx: 0, dz: 0, walkSeconds: 0, sprintSeconds: 0 });
});

test('el rumbo en grados: 0 al norte (-Z), 90 al este (+X), en el sentido del reloj', () => {
  const me = { x: -40, z: 25 };
  const to = (dx, dz) => bearing(me, { x: me.x + dx, z: me.z + dz });
  assert.deepEqual([to(0, -9), to(9, 0), to(0, 9), to(-9, 0)], [0, 90, 180, 270]);
  assert.deepEqual([to(5, -5), to(5, 5), to(-5, 5), to(-5, -5)].map(Math.round), [45, 135, 225, 315]);
  assert.equal(bearing(me, me), null);
  assert.throws(() => bearing(me, { x: 1 }));
});

test('el rumbo en grados y el escrito dicen lo mismo en toda la vuelta', () => {
  const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  for (let deg = 0; deg < 360; deg += 5) {
    const to = { x: Math.round(10000 * Math.sin((deg * Math.PI) / 180)), z: Math.round(-10000 * Math.cos((deg * Math.PI) / 180)) };
    const angle = bearing({ x: 0, z: 0 }, to);
    assert.ok(angle >= 0 && angle < 360);
    assert.ok(Math.abs(angle - deg) < 0.01, `${deg}`);
    assert.equal(planTravel({ x: 0, z: 0 }, to).direction, names[Math.round(angle / 45) % 8], `${deg}`);
  }
});

test('un punto visto desde otra dimensión', () => {
  assert.deepEqual(pointInDim({ x: 100, z: -1 }, 'overworld', 'overworld'), { x: 100, z: -1 });
  assert.deepEqual(pointInDim({ x: 100, z: -1 }, 'overworld', 'nether'), { x: 12, z: -1 });
  assert.deepEqual(pointInDim({ x: 12, z: -1 }, 'nether', 'overworld'), { x: 100, z: -4 });
  for (const p of [{ x: 0, z: 0 }, { x: -1, z: 7 }, { x: -1234, z: 5678 }]) {
    assert.deepEqual(toNether(pointInDim(p, 'nether', 'overworld')), p, 'ida y vuelta da el mismo bloque del Nether');
  }
});

test('el End no tiene equivalente en las otras dimensiones', () => {
  assert.equal(pointInDim({ x: 1, z: 1 }, 'overworld', 'end'), null);
  assert.equal(pointInDim({ x: 1, z: 1 }, 'end', 'nether'), null);
  assert.deepEqual(pointInDim({ x: 1, z: 1 }, 'end', 'end'), { x: 1, z: 1 });
});
