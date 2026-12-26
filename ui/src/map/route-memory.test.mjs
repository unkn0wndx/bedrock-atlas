import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_ROUTES, parseRoutes, rememberRoute } from './route-memory.mjs';

const stop = { x: 1, z: 2, markerId: null, type: 'village', was: 'unchecked', done: false };

test('la ruta se guarda y se lee igual; sin lugares se olvida', () => {
  const all = rememberRoute({}, 'w1|nether', { stops: [stop], back: true }, 5);
  assert.deepEqual(parseRoutes(JSON.stringify(all)), { 'w1|nether': { stops: [stop], back: true, at: 5 } });
  assert.deepEqual(rememberRoute(all, 'w1|nether', { stops: [], back: true }, 6), {});
});

test('lo dañado se ignora sin perder lo demás', () => {
  for (const bad of [null, '', '{', '[]', '7']) assert.deepEqual(parseRoutes(bad), {});
  const read = parseRoutes(JSON.stringify({ a: null, b: { stops: 'x' }, c: { stops: [{ x: 1.5, z: 2 }, null, { x: 9e9, z: 0 }] }, d: { stops: [stop, { x: 3, z: 4, was: 'raro', type: 'igloo', done: 'si' }], at: 'ayer' } }));
  assert.deepEqual(read, { d: { stops: [stop, { x: 3, z: 4, markerId: null, type: 'igloo', was: 'unchecked', done: false }], back: false, at: 0 } });
});

test('se olvida la que lleva más tiempo sin cambiar', () => {
  let all = {};
  for (let i = 0; i <= MAX_ROUTES; i++) all = rememberRoute(all, `w${i}`, { stops: [stop], back: false }, i);
  assert.equal(Object.keys(all).length, MAX_ROUTES);
  assert.equal(all.w0, undefined);
});
