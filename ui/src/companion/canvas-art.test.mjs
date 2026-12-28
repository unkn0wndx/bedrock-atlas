import assert from 'node:assert/strict';
import { test } from 'node:test';
import { box, createPixels, dither, dithered, dot, hills, noise, rgb } from './canvas-art.mjs';

test('un punto afuera no pinta nada, y uno a medias se mezcla con lo que había', () => {
  const pixels = createPixels(2, 1);
  dot(pixels, -1, 0, rgb('#FFFFFF'));
  dot(pixels, 2, 0, rgb('#FFFFFF'));
  dot(pixels, 0, 1, rgb('#FFFFFF'));
  assert.ok(pixels.data.every((v) => v === 0));
  box(pixels, 0, 0, 2, 1, rgb('#000000'));
  dot(pixels, 1, 0, rgb('#C80000'), 0.5);
  assert.deepEqual([...pixels.data], [0, 0, 0, 255, 100, 0, 0, 255]);
});

test('el tramado reparte dos colores según qué tan cerca están', () => {
  const [a, b] = [rgb('#000000'), rgb('#FFFFFF')];
  const share = (at) => {
    let n = 0;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if (dithered([a, b], at, x, y) === b) n++;
    return n;
  };
  assert.deepEqual([share(0), share(0.5), share(1)], [0, 8, 16]);
  assert.equal(new Set(Array.from({ length: 16 }, (_, i) => dither(i & 3, i >> 2))).size, 16);
});

test('el ruido y las lomas van de 0 a 1 y siempre dan lo mismo', () => {
  for (let i = -50; i < 50; i++) {
    for (const v of [noise(i, 3, 9), hills(i, 11, 4)]) assert.ok(v >= 0 && v <= 1);
    assert.equal(noise(i, 3, 9), noise(i, 3, 9));
  }
});
