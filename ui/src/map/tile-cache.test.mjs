import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LruCache } from './tile-cache.mjs';

test('expulsa la menos usada y avisa con onEvict', () => {
  const evicted = [];
  const c = new LruCache(2, (v, k) => evicted.push(`${k}=${v}`));
  c.set('a', 1);
  c.set('b', 2);
  assert.equal(c.get('a'), 1); // ahora "b" es la menos usada
  c.set('c', 3);
  assert.equal(c.has('b'), false);
  assert.deepEqual(evicted, ['b=2']);
  assert.deepEqual([...c.map.keys()], ['a', 'c']);
});

test('peek no cambia el orden', () => {
  const c = new LruCache(2);
  c.set('a', 1);
  c.set('b', 2);
  assert.equal(c.peek('a'), 1);
  c.set('c', 3);
  assert.equal(c.has('a'), false);
});

test('reemplazar un valor avisa del viejo; clear avisa de todos', () => {
  const evicted = [];
  const c = new LruCache(5, (v) => evicted.push(v));
  c.set('a', 1);
  c.set('a', 1);
  assert.deepEqual(evicted, []);
  c.set('a', 2);
  assert.deepEqual(evicted, [1]);
  c.set('b', 3);
  assert.equal(c.delete('b'), true);
  assert.equal(c.delete('b'), false);
  c.clear();
  assert.deepEqual(evicted, [1, 3, 2]);
  assert.equal(c.size, 0);
});

test('con peso, cabe lo que pese hasta la capacidad', () => {
  const evicted = [];
  const c = new LruCache(100, (v, k) => evicted.push(k), (v) => v ?? 0);
  c.set('a', 60);
  c.set('nada', null); // lo que no pesa no ocupa lugar
  c.set('b', 40);
  assert.deepEqual([c.size, c.weight], [3, 100]);
  c.get('a');
  c.set('c', 30);
  assert.deepEqual(evicted, ['nada', 'b']);
  c.set('a', 10); // reemplazar cuenta el peso nuevo
  assert.equal(c.weight, 40);
  c.delete('c');
  assert.equal(c.weight, 10);
  c.clear();
  assert.equal(c.weight, 0);
});
