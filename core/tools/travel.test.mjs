import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toNether } from './coords.mjs';
import { WALK_SPEED } from './nether.mjs';
import { SPRINT_SPEED, planTravel, pointInDim } from './travel.mjs';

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
