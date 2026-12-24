import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTileFailures, tileProgress } from './tile-failures.mjs';

test('un cuadro que falla se pide otra vez, y a la segunda se deja', () => {
  const failures = createTileFailures();
  assert.equal(failures.add('a'), false);
  assert.equal(failures.has('a'), false);
  assert.equal(failures.add('a'), true);
  assert.equal(failures.has('a'), true);
  assert.equal(failures.has('b'), false);
  failures.clear();
  assert.equal(failures.has('a'), false);
});

test('el mapa deja de decir que calcula cuando solo faltan los que fallaron', () => {
  const failures = createTileFailures(1);
  const store = new Set(['a']);
  assert.deepEqual(tileProgress(['a', 'b', 'c'], store, failures), { missing: 2, loading: true });
  failures.add('b');
  assert.deepEqual(tileProgress(['a', 'b', 'c'], store, failures), { missing: 2, loading: true });
  failures.add('c');
  assert.deepEqual(tileProgress(['a', 'b', 'c'], store, failures), { missing: 2, loading: false });
  assert.deepEqual(tileProgress(['a'], store, failures), { missing: 0, loading: false });
});
