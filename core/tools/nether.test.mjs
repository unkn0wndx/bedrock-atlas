import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PORTAL_PLACEMENT_RADIUS, PORTAL_SEARCH_RADIUS, WALK_SPEED, planNetherShortcut } from './nether.mjs';

test('el ejemplo del diseño: de la base a un punto lejano', () => {
  const plan = planNetherShortcut({ x: 120, z: -120 }, { x: 2400, z: -1800 });
  assert.equal(plan.overworldDistance, 2832); // hypot(2280, 1680)
  assert.deepEqual(plan.netherFrom, { x: 15, z: -15 });
  assert.deepEqual(plan.netherTo, { x: 300, z: -225 });
  assert.equal(plan.netherDistance, 354); // hypot(285, 210)
  assert.equal(plan.saved, 2832 - 354);
  assert.deepEqual(plan.arrival, { x: 2404, z: -1796 });
  assert.equal(plan.arrivalOffset, 6); // hypot(4, 4) = 5.66
  assert.equal(plan.direction, 'NE');
  assert.deepEqual(plan.walkSeconds, { overworld: Math.round(2832 / 4.317), nether: Math.round(354 / 4.317) });
  assert.deepEqual(plan.warnings, []);
  assert.deepEqual(plan.nearbyPortals, { arrival: [], netherTarget: [] });
});

test('valores del juego que usa el cálculo', () => {
  assert.deepEqual(PORTAL_SEARCH_RADIUS, { overworld: 128, nether: 128 });
  assert.equal(PORTAL_PLACEMENT_RADIUS, 16);
  assert.equal(WALK_SPEED, 4.317);
});

test('destino con coordenadas negativas: piso, no truncado', () => {
  const plan = planNetherShortcut({ x: 0, z: 0 }, { x: -1, z: -9 });
  assert.deepEqual(plan.netherTo, { x: -1, z: -2 });
  assert.deepEqual(plan.arrival, { x: -4, z: -12 });
  assert.equal(plan.arrivalOffset, Math.round(Math.hypot(3, 3)));
});

test('la salida siempre queda dentro del mismo cuadro de 8 × 8 del destino', () => {
  for (const to of [{ x: 0, z: 0 }, { x: 7, z: 7 }, { x: -8, z: -1 }, { x: 1234, z: -5677 }]) {
    const plan = planNetherShortcut({ x: 0, z: 0 }, to);
    assert.equal(Math.floor(plan.arrival.x / 8), Math.floor(to.x / 8));
    assert.equal(Math.floor(plan.arrival.z / 8), Math.floor(to.z / 8));
    assert.ok(plan.arrivalOffset <= 6);
  }
});

test('mismo punto: todo en 0 y sin rumbo', () => {
  const plan = planNetherShortcut({ x: 50, z: -50 }, { x: 50, z: -50 });
  assert.equal(plan.overworldDistance, 0);
  assert.equal(plan.netherDistance, 0);
  assert.equal(plan.saved, 0);
  assert.equal(plan.direction, null);
  assert.deepEqual(plan.walkSeconds, { overworld: 0, nether: 0 });
});

test('dos puntos del mismo bloque del Nether: no hay que caminar allá', () => {
  const plan = planNetherShortcut({ x: 0, z: 0 }, { x: 7, z: 7 });
  assert.equal(plan.overworldDistance, 10);
  assert.equal(plan.netherDistance, 0);
  assert.equal(plan.direction, null);
  assert.equal(plan.saved, 10);
});

test('el ahorro nunca es negativo', () => {
  // Con decimales, 0.1 bloques por arriba pueden cruzar a otro bloque del Nether.
  const plan = planNetherShortcut({ x: 7.9, z: 0 }, { x: 8, z: 0 });
  assert.equal(plan.overworldDistance, 0);
  assert.equal(plan.netherDistance, 1);
  assert.equal(plan.saved, 0);
});

test('walkSpeed cambia los tiempos', () => {
  const plan = planNetherShortcut({ x: 0, z: 0 }, { x: 800, z: 0 }, { walkSpeed: 8 });
  assert.deepEqual(plan.walkSeconds, { overworld: 100, nether: Math.round(100 / 8) });
  assert.throws(() => planNetherShortcut({ x: 0, z: 0 }, { x: 1, z: 1 }, { walkSpeed: 0 }), RangeError);
});

test('aviso: un portal tuyo cerca de donde sales en la superficie', () => {
  // La salida queda en (2404, -1796).
  const knownPortals = [
    { id: 'lejos', x: 2404 + 129, z: -1796, dim: 'overworld' },
    { id: 'borde', x: 2404 + 128, z: -1796 - 128 }, // sin dim: superficie
    { id: 'cerca', x: 2410, z: -1790, dim: 'overworld', name: 'Portal de la aldea' },
    { id: 'nether', x: 2404, z: -1796, dim: 'nether' }, // otra dimensión: no cuenta aquí
    { id: 'end', x: 2404, z: -1796, dim: 'end' },
  ];
  const plan = planNetherShortcut({ x: 120, z: -120 }, { x: 2400, z: -1800 }, { knownPortals });
  assert.deepEqual(plan.warnings, ['portal-near-arrival']);
  assert.deepEqual(plan.nearbyPortals.arrival.map((p) => p.id), ['cerca', 'borde']);
  assert.equal(plan.nearbyPortals.arrival[0].distance, Math.round(Math.hypot(6, 6)));
  assert.equal(plan.nearbyPortals.arrival[0].name, 'Portal de la aldea');
  assert.deepEqual(plan.nearbyPortals.netherTarget, []);
});

test('el área de búsqueda es un cuadrado, no un círculo', () => {
  // A 120 en x y en z: 170 en línea recta, pero dentro del cuadrado de 256 × 256.
  const plan = planNetherShortcut({ x: 0, z: 0 }, { x: 4000, z: 0 }, {
    knownPortals: [{ x: 4004 + 120, z: 4 + 120 }],
  });
  assert.deepEqual(plan.warnings, ['portal-near-arrival']);
});

test('aviso: un portal tuyo en el Nether cerca de donde construirías el nuevo', () => {
  // netherTo = (300, -225).
  const knownPortals = [
    { id: 'n1', x: 300 + 100, z: -225 - 100, dim: 'nether' },
    { id: 'n2', x: 300 + 200, z: -225, dim: 'nether' },
    { id: 'sup', x: 300, z: -225, dim: 'overworld' }, // mismas cifras pero en la superficie
  ];
  const plan = planNetherShortcut({ x: 120, z: -120 }, { x: 2400, z: -1800 }, { knownPortals });
  assert.deepEqual(plan.warnings, ['portal-near-nether-target']);
  assert.deepEqual(plan.nearbyPortals.netherTarget.map((p) => p.id), ['n1']);
});

test('los dos avisos a la vez, y el portal de salida cuenta si el viaje es corto', () => {
  const from = { x: 0, z: 0 };
  const knownPortals = [
    { id: 'salida', x: 0, z: 0, dim: 'overworld' },
    { id: 'n-salida', x: 0, z: 0, dim: 'nether' },
  ];
  const plan = planNetherShortcut(from, { x: 100, z: 0 }, { knownPortals });
  assert.deepEqual(plan.warnings, ['portal-near-arrival', 'portal-near-nether-target']);
});

test('rechaza datos inválidos', () => {
  assert.throws(() => planNetherShortcut({ x: 0 }, { x: 1, z: 1 }), TypeError);
  assert.throws(() => planNetherShortcut({ x: 0, z: 0 }, { x: Number.NaN, z: 1 }), TypeError);
  assert.throws(() => planNetherShortcut({ x: 0, z: 0 }, { x: 1, z: 1 }, { knownPortals: [{ x: 1 }] }), TypeError);
  assert.throws(() => planNetherShortcut({ x: 0, z: 0 }, { x: 1, z: 1 }, { knownPortals: 'x' }), TypeError);
});
