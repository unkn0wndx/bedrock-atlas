import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_WORLDS, parseHere, rememberHere } from './here-memory.mjs';

const me = { dim: 'nether', x: -12, z: 40 };
const dest = { dim: 'overworld', x: 1, z: 2, markerId: 'm-1', type: null, death: false };

test('lo guardado vuelve igual', () => {
  const all = rememberHere({}, 'w1', { me, dest }, 5);
  assert.deepEqual(parseHere(JSON.stringify(all)), { w1: { me, dest, at: 5 } });
});

test('cada mundo guarda lo suyo', () => {
  const all = rememberHere(rememberHere({}, 'w1', { me, dest: null }, 1), 'w2', { me: { dim: 'end', x: 0, z: 0 }, dest: null }, 2);
  assert.deepEqual(all.w1.me, me);
  assert.equal(all.w2.me.dim, 'end');
});

test('al quitar "Tú" y el destino, el mundo se olvida', () => {
  const all = rememberHere({}, 'w1', { me, dest }, 1);
  assert.deepEqual(rememberHere(all, 'w1', { me, dest: { ...dest, markerId: null, bed: true } }, 2).w1.dest, { ...dest, markerId: null, bed: true });
  assert.deepEqual(rememberHere(all, 'w1', { me: null, dest: null }, 2), {});
  assert.deepEqual(rememberHere(all, 'w1', { me: null, dest }, 2).w1.me, null);
});

test('lo dañado se ignora', () => {
  assert.deepEqual(parseHere(null), {});
  assert.deepEqual(parseHere('no es json'), {});
  assert.deepEqual(parseHere('[1,2]'), {});
  const bad = {
    a: { me: { dim: 'luna', x: 1, z: 1 } },
    b: { me: { dim: 'end', x: 1.5, z: 1 } },
    c: { me: { dim: 'end', x: 90_000_000, z: 1 } },
    d: null,
    e: { me, dest: { dim: 'overworld', x: '1', z: 2 } },
    f: { me, dest: { ...dest, markerId: 7, death: 'si' }, at: 'ayer' },
  };
  assert.deepEqual(parseHere(JSON.stringify(bad)), { e: { me, dest: null, at: 0 }, f: { me, dest: { ...dest, markerId: null }, at: 0 } });
});

test('al pasarse del máximo se olvida el más viejo', () => {
  let all = {};
  for (let i = 0; i <= MAX_WORLDS; i++) all = rememberHere(all, `w${i}`, { me, dest: null }, i);
  assert.equal(Object.keys(all).length, MAX_WORLDS);
  assert.equal(all.w0, undefined);
  assert.ok(all[`w${MAX_WORLDS}`]);
});
