import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ARRIVE_BLOCKS, otherSide, placesToGo, tripOf } from './trip.mjs';

const place = (x, z, dim = 'overworld') => ({ dim, x, z });
const dest = (x, z, dim = 'overworld', extra = {}) => ({ ...place(x, z, dim), markerId: null, type: null, death: false, ...extra });
const marker = (id, x, z, extra = {}) => /** @type {any} */ ({ id, name: id, dim: 'overworld', x, y: null, z, hidden: false, updatedAt: '2026-12-01T00:00:00.000Z', ...extra });

test('hacia dónde, cuánto falta y cuánto llevas', () => {
  const trip = tripOf({ me: place(0, 0), dest: dest(300, 0), from: place(-300, 0), at: 0 }, []);
  assert.deepEqual([trip.travel.distance, trip.degrees, trip.progress, trip.stage], [300, 90, 0.5, 'going']);
  assert.equal(tripOf({ me: place(0, 0), dest: dest(0, -300), at: 0 }, []).degrees, 0, 'el norte es −Z');
  assert.equal(tripOf({ me: place(3, 0), dest: dest(0, -500), at: 0 }, []).degrees, 0, '359.7° se redondea a 0, no a 360');
  assert.equal(tripOf({ me: null, dest: dest(1, 1), at: 0 }, []), null);
  assert.equal(tripOf({ me: place(1, 1), dest: null, at: 0 }, []), null);
  assert.equal(tripOf(undefined, []), null);
});

test('el avance no se sale de 0 a 1, y sin saber de dónde saliste no se inventa', () => {
  const at = (x, from) => tripOf({ me: place(x, 0), dest: dest(1000, 0), at: 0, ...(from && { from }) }, []).progress;
  assert.equal(at(-500, place(0, 0)), 0, 'te alejaste');
  assert.equal(at(500, undefined), null);
  assert.equal(at(500, place(1003, 0)), null, 'saliste de ahí mismo');
  assert.equal(at(1000 - ARRIVE_BLOCKS, place(0, 0)), 1);
});

test('llegas a pocos bloques', () => {
  const stage = (x) => tripOf({ me: place(x, 0), dest: dest(0, 0), at: 0 }, []).stage;
  assert.equal(stage(ARRIVE_BLOCKS + 1), 'going');
  assert.equal(stage(ARRIVE_BLOCKS), 'arrived');
  const there = tripOf({ me: place(0, 0), dest: dest(0, 0), at: 0 }, []);
  assert.deepEqual([there.stage, there.degrees, there.progress], ['arrived', null, 1]);
});

test('por el Nether: el camino es en tu dimensión y al final toca cruzar', () => {
  const from = place(0, 0);
  const half = tripOf({ me: place(50, 0, 'nether'), dest: dest(800, 0), from, at: 0 }, []);
  assert.deepEqual([half.goal, half.converted, half.stage], [{ x: 100, z: 0 }, true, 'going']);
  assert.equal(half.progress, 0.5);
  assert.equal(tripOf({ me: place(98, 0, 'nether'), dest: dest(800, 0), from, at: 0 }, []).stage, 'cross');
  assert.equal(tripOf({ me: place(97, 0, 'nether'), dest: dest(800, 0), from, at: 0 }, []).stage, 'going', 'tres bloques de ahí son 24 afuera');
  const end = tripOf({ me: place(0, 0, 'end'), dest: dest(800, 0), from, at: 0 }, []);
  assert.deepEqual([end.stage, end.degrees, end.progress, end.travel], ['no-way', null, null, null]);
});

test('si el marcador se movió, se va a donde está ahora', () => {
  const trip = tripOf({ me: place(0, 0), dest: dest(10, 10, 'overworld', { markerId: 'casa' }), at: 0 }, [marker('casa', 0, 400)]);
  assert.deepEqual([trip.name, trip.travel.distance, trip.degrees], ['casa', 400, 180]);
});

test('el mismo lugar en la otra dimensión', () => {
  assert.deepEqual(otherSide(place(214, -138)), { dim: 'nether', x: 26, z: -18 });
  assert.deepEqual(otherSide(place(26, -18, 'nether')), { dim: 'overworld', x: 212, z: -140 });
  assert.equal(otherSide(place(0, 0, 'end')), null);
  assert.equal(otherSide(null), null);
});

test('a dónde ir: los más cercanos, también los que quedan cruzando', () => {
  const markers = [
    marker('lejos', 900, 0),
    marker('cerca', 100, 0),
    marker('aquí', 3, 3),
    marker('oculto', 20, 0, { hidden: true }),
    marker('nether', 30, 0, { dim: 'nether' }),
    marker('end', 0, 0, { dim: 'end' }),
  ];
  const near = placesToGo(markers, place(0, 0), 10);
  assert.deepEqual(near.map(({ marker: m, blocks }) => [m.id, blocks]), [['cerca', 100], ['nether', 244], ['lejos', 900], ['end', null]]);
  assert.equal(placesToGo(markers, place(0, 0)).length, 3);
  assert.deepEqual(placesToGo([], place(0, 0)), []);
});

test('sin saber dónde estás, van los últimos que cambiaste', () => {
  const markers = [marker('viejo', 0, 0), marker('nuevo', 5, 5, { updatedAt: '2026-12-20T00:00:00.000Z' })];
  assert.deepEqual(placesToGo(markers, null).map(({ marker: m, blocks }) => [m.id, blocks]), [['nuevo', null], ['viejo', null]]);
});
