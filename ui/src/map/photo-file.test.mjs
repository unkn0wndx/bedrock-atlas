import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compressPhoto, fitSize } from './photo-file.mjs';

const MB = 1024 * 1024;

/** Un navegador de mentira. `size(área, calidad)` da lo que pesa; `types`, lo que sabe hacer. */
function browser(size, types = ['image/webp', 'image/jpeg', 'image/png']) {
  const asked = [];
  const draw = ({ width, height }) => async (type, quality) => {
    asked.push(`${Math.max(width, height)} ${type.slice(6)} ${quality}`);
    return /** @type {Blob} */ ({ type: types.includes(type) ? type : 'image/png', size: size(width * height, quality) });
  };
  return { asked, draw };
}

test('el lado más largo queda en 2560 px y nunca se agranda', () => {
  assert.deepEqual(fitSize(3840, 2160), { width: 2560, height: 1440 });
  assert.deepEqual(fitSize(3000, 4000), { width: 1920, height: 2560 });
  assert.deepEqual(fitSize(1280, 720), { width: 1280, height: 720 });
  assert.deepEqual(fitSize(30_000, 2), { width: 2560, height: 1 });
});

test('si pesa poco se queda con la mejor calidad', async () => {
  const { asked, draw } = browser(() => 400_000);
  const photo = await compressPhoto({ width: 3840, height: 2160 }, draw);
  assert.deepEqual([photo.width, photo.height, photo.blob.type, asked], [2560, 1440, 'image/webp', ['2560 webp 0.9']]);
});

test('si pesa más de 1 MB baja la calidad, no el tamaño', async () => {
  const { asked, draw } = browser((_area, quality) => (quality > 0.8 ? 1.4 * MB : 1.2 * MB));
  const photo = await compressPhoto({ width: 2560, height: 2560 }, draw);
  assert.deepEqual([photo.width, asked.length], [2560, 3]);
});

test('donde no hay WebP usa JPEG, y si ni así cabe la achica', async () => {
  const { asked, draw } = browser((area, quality) => area * quality, ['image/jpeg', 'image/png']);
  const photo = await compressPhoto({ width: 4000, height: 4000 }, draw);
  assert.equal(photo.blob.type, 'image/jpeg');
  assert.ok(photo.blob.size <= 3 * MB && photo.width < 2560);
  assert.equal(asked.filter((a) => a.includes('webp')).length, 1, 'no lo intenta otra vez');
});

test('si el navegador no puede con ninguno, lo dice', async () => {
  const { draw } = browser(() => 1, ['image/png']);
  await assert.rejects(compressPhoto({ width: 10, height: 10 }, draw), /No se pudo preparar la foto/);
});
