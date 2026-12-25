import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FAR_BLOCKS, FAR_PIXELS } from '../../../../core/real-map/format.mjs';
import { createMockAtlas } from '../../api/mock.js';
import { loadPreview, placeTile, previewArea } from './real-map-preview.mjs';

const N = FAR_PIXELS;

/** Un cuadro de lejos de un solo color. */
function solid(r, g, b) {
  const pixels = new Uint8Array(N * N * 4);
  for (let i = 0; i < pixels.length; i += 4) pixels.set([r, g, b, 255], i);
  return pixels;
}
const blank = ({ width, height }) => new Uint8ClampedArray(width * height * 4);
const at = (pixels, { width }, x, y) => [...pixels.subarray((y * width + x) * 4, (y * width + x) * 4 + 4)];

test('la imagen se recorta a lo que hay guardado, un píxel por cada 16 bloques', () => {
  assert.deepEqual(previewArea({ x0: 0, z0: 0, x1: 2048, z1: 1024 }), { left: 0, top: 0, width: 128, height: 64, factor: 1 });
  assert.deepEqual(previewArea({ x0: -160, z0: 32, x1: 16, z1: 48 }), { left: -10, top: 2, width: 11, height: 1, factor: 1 });
});

test('un mundo enorme se achica hasta que cabe, sin perder las orillas', () => {
  const area = previewArea({ x0: -16 * 5000, z0: 0, x1: 16 * 5001, z1: 160 }, 2048);
  assert.equal(area.factor, 8);
  assert.ok(area.width <= 2048);
  assert.ok(area.left * 8 <= -5000 && (area.left + area.width) * 8 >= 5001);
  // Aunque esté explorado de punta a punta, no se pasa de un píxel por cuadro.
  assert.equal(previewArea({ x0: -30_000_000, z0: 0, x1: 30_000_000, z1: 16 }, 64).factor, N);
});

test('cada cuadro cae en su lugar, también los de coordenadas negativas', () => {
  // Cuatro cuadros alrededor del origen, recortados a 10 píxeles hacia cada lado.
  const area = previewArea({ x0: -160, z0: -160, x1: 160, z1: 160 });
  const out = blank(area);
  placeTile(out, area, { tx: -1, tz: -1, pixels: solid(255, 0, 0) });
  placeTile(out, area, { tx: 0, tz: -1, pixels: solid(0, 255, 0) });
  placeTile(out, area, { tx: -1, tz: 0, pixels: solid(0, 0, 255) });
  assert.deepEqual([area.width, area.height], [20, 20]);
  assert.deepEqual(at(out, area, 9, 9), [255, 0, 0, 255]);
  assert.deepEqual(at(out, area, 10, 9), [0, 255, 0, 255]);
  assert.deepEqual(at(out, area, 9, 10), [0, 0, 255, 255]);
  assert.deepEqual(at(out, area, 10, 10), [0, 0, 0, 0], 'donde no hay cuadro queda transparente');
});

test('un cuadro que cae fuera no toca la imagen', () => {
  const area = previewArea({ x0: 0, z0: 0, x1: 320, z1: 320 });
  const out = blank(area);
  for (const [tx, tz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) placeTile(out, area, { tx, tz, pixels: solid(9, 9, 9) });
  assert.ok(out.every((v) => v === 0));
});

test('al achicar, los cuadros vecinos siguen pegados', () => {
  const area = previewArea({ x0: 0, z0: 0, x1: FAR_BLOCKS * 2, z1: FAR_BLOCKS }, 256);
  assert.deepEqual([area.width, area.height, area.factor], [256, 128, 4]);
  const out = blank(area);
  placeTile(out, area, { tx: 0, tz: 0, pixels: solid(10, 20, 30) });
  placeTile(out, area, { tx: 1, tz: 0, pixels: solid(40, 50, 60) });
  assert.deepEqual(at(out, area, 127, 127), [10, 20, 30, 255]);
  assert.deepEqual(at(out, area, 128, 0), [40, 50, 60, 255]);
});

test('arma la imagen de un mapa leído, y dice si sus datos no están aquí', async () => {
  const atlas = createMockAtlas({ realMapDelay: 0, genVersions: async () => ['26.60'] });
  const info = await atlas.realMaps.read('C:\\copias\\isla.mcworld');
  const image = await loadPreview(atlas.realMaps, info.id);
  assert.deepEqual([image.width, image.height], [(info.bounds.x1 - info.bounds.x0) / 16, (info.bounds.z1 - info.bounds.z0) / 16]);
  assert.ok(image.pixels.some((v) => v > 0));
  assert.equal(await loadPreview(atlas.realMaps, '00000000-0000-4000-8000-000000000000'), null);
});
