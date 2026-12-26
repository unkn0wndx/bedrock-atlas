import assert from 'node:assert/strict';
import test from 'node:test';
import { markerGroups, markerSorts, markersResult, markersSummary, planChange } from './marker-list.mjs';

const at = (id, dim, x, z, data) => ({ id, dim, x, z, category: 'other', name: id, color: null, createdAt: '2026-12-01', ...data });
const LIST = [
  at('lejos', 'overworld', 1000, 0),
  at('casa', 'overworld', 10, 0, { category: 'base', createdAt: '2026-12-03' }),
  at('Ábaco', 'overworld', 500, 0, { createdAt: '2026-12-02' }),
  at('portal', 'nether', 100, 0, { category: 'portal' }),
  at('barco', 'end', 5, 5),
];
const names = (groups) => groups.map((g) => [g.dim, g.rows.map((r) => r.marker.id)]);

test('va por dimensión, primero la que se ve, y de cerca a lejos del centro', () => {
  const groups = markerGroups(LIST, { dim: 'overworld', sort: 'center', center: { x: 0, z: 0 } });
  assert.deepEqual(names(groups), [['overworld', ['casa', 'Ábaco', 'lejos']], ['nether', ['portal']], ['end', ['barco']]]);
  assert.deepEqual(groups[0].rows.map((r) => r.distance), [10, 500, 1000]);
  assert.equal(groups[2].rows[0].distance, null, 'en el End no hay punto que le toque');
  assert.equal(names(markerGroups(LIST, { dim: 'nether', sort: 'center', center: { x: 0, z: 0 } }))[0][0], 'nether');
});

test('desde donde estás, en los bloques de cada dimensión', () => {
  const me = { dim: 'nether', x: 100, z: 0 };
  const groups = markerGroups(LIST, { dim: 'overworld', sort: 'me', me, center: { x: 0, z: 0 } });
  assert.deepEqual(names(groups)[0], ['overworld', ['lejos', 'Ábaco', 'casa']], '100 del Nether son 800 de la superficie');
  assert.equal(groups[1].rows[0].distance, 0);
  assert.equal(markerGroups([at('esquina', 'overworld', 1, 1)], { dim: 'overworld', sort: 'center', center: { x: 0, z: 0 } })[0].rows[0].distance, 1, 'en bloques enteros');
  const byCenter = markerGroups(LIST, { dim: 'overworld', sort: 'center', me, center: { x: 0, z: 0 } });
  assert.equal(byCenter[0].rows[0].marker.id, 'casa');
});

test('por nombre (sin fijarse en acentos), por fecha y por categoría', () => {
  const first = (opts) => names(markerGroups(LIST, { dim: 'overworld', center: { x: 0, z: 0 }, ...opts }))[0];
  assert.deepEqual(first({ sort: 'name' }), ['overworld', ['Ábaco', 'casa', 'lejos']]);
  assert.deepEqual(first({ sort: 'new' }), ['overworld', ['casa', 'Ábaco', 'lejos']]);
  assert.deepEqual(names(markerGroups(LIST, { dim: 'overworld', sort: 'name', category: 'portal' })), [['nether', ['portal']]]);
});

test('sin saber dónde estás no se ofrece ordenar desde ahí', () => {
  assert.deepEqual(markerSorts(null).map((s) => s.value), ['center', 'name', 'new']);
  assert.equal(markerSorts({ dim: 'overworld', x: 0, z: 0 })[0].value, 'me');
});

test('el resumen cuenta los de todo el mundo', () => {
  assert.equal(markersSummary(markersResult(LIST)), 'Mis marcadores: 5');
  assert.equal(markersSummary(markersResult([])), 'Todavía no tienes marcadores');
});

test('planChange: solo los que cambian, y a cada uno lo que tenía', () => {
  const list = [at('a', 'overworld', 0, 0), at('b', 'overworld', 0, 0, { category: 'farm' }), at('c', 'nether', 0, 0), at('d', 'end', 0, 0, { category: 'base' })];
  const plan = planChange(list, { category: 'farm' });
  assert.deepEqual(plan.ids, ['a', 'c', 'd']);
  assert.deepEqual(plan.undo, [{ ids: ['a', 'c'], patch: { category: 'other' } }, { ids: ['d'], patch: { category: 'base' } }]);
  assert.deepEqual(planChange(list, { color: null }).ids, []);
});
