import assert from 'node:assert/strict';
import { test } from 'node:test';
import { paintScene } from './scene-art.mjs';

const DIMS = /** @type {const} */ (['overworld', 'nether', 'end']);
const scene = (view = {}, width = 90, height = 60) => paintScene(width, height, { dim: 'overworld', light: false, shift: 0, target: null, ...view });
const same = (a, b) => Buffer.compare(Buffer.from(a.data), Buffer.from(b.data)) === 0;
/** Cuántos pixeles son distintos. */
const changed = (a, b) => {
  let n = 0;
  for (let i = 0; i < a.data.length; i += 4) if (a.data[i] !== b.data[i] || a.data[i + 1] !== b.data[i + 1] || a.data[i + 2] !== b.data[i + 2]) n++;
  return n;
};

test('llena todo el lienzo, de cualquier tamaño', () => {
  for (const dim of DIMS) {
    for (const [width, height] of [[1, 1], [20, 14], [58, 66], [180, 120]]) {
      const pixels = scene({ dim }, width, height);
      assert.equal(pixels.data.length, width * height * 4);
      for (let i = 3; i < pixels.data.length; i += 4) assert.equal(pixels.data[i], 255, `${dim} ${width}×${height}: hay un hueco`);
    }
  }
});

test('es el mismo paisaje cada vez, y se corre al caminar', () => {
  for (const dim of DIMS) {
    assert.ok(same(scene({ dim, shift: 12 }), scene({ dim, shift: 12 })), dim);
    assert.ok(changed(scene({ dim, shift: 12 }), scene({ dim, shift: 30 })) > 50, dim);
  }
});

test('es de día solo en la superficie', () => {
  assert.ok(!same(scene({ light: true }), scene({ light: false })));
  for (const dim of ['nether', 'end']) assert.ok(same(scene({ dim, light: true }), scene({ dim, light: false })), dim);
});

test('el rayo del destino se hace más ancho al acercarse', () => {
  const none = scene();
  const beam = (power) => changed(none, scene({ target: { color: '#F2C94C', power } }));
  assert.ok(beam(0) > 0, 'lejos, ya se ve');
  assert.ok(beam(1) > beam(0.2) && beam(0.2) >= beam(0));
});
