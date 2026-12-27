import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { PHOTO_MAX_BYTES, cleanPhotos, inputPhotos, isPhotoId, photoBytes, photoId, photoKind, photoMime, photosText, readPhotos } from './format.mjs';
import { sampleJpeg, samplePhoto, sampleWebp } from './photo.test-helper.mjs';

const id = (n) => String(n).padStart(32, '0');
const photo = (n, extra = {}) => ({ id: id(n), width: 2560, height: 1440, sizeBytes: 500_000, ...extra });

test('solo WebP y JPEG, y hasta el tamaño máximo', () => {
  assert.deepEqual([photoKind(sampleWebp()), photoKind(sampleJpeg())], ['webp', 'jpg']);
  assert.deepEqual([photoMime(sampleWebp()), photoMime(sampleJpeg())], ['image/webp', 'image/jpeg']);
  const png = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82);
  for (const bad of [png, new Uint8Array(0), sampleWebp().subarray(0, 12), null, 'RIFF....WEBP....', [1, 2, 3]]) {
    assert.throws(() => photoBytes(/** @type {any} */ (bad)), /WebP o JPEG/);
  }
  const buffer = sampleWebp().buffer;
  assert.deepEqual(photoBytes(buffer), sampleWebp(), 'acepta un ArrayBuffer');
  assert.equal(photoBytes(sampleWebp(1, PHOTO_MAX_BYTES)).length, PHOTO_MAX_BYTES);
  assert.throws(() => photoBytes(sampleWebp(1, PHOTO_MAX_BYTES + 1)), /máximo 3 MB/);
});

test('el id sale del contenido', async () => {
  const bytes = sampleWebp(3);
  assert.equal(await photoId(bytes), createHash('sha256').update(bytes).digest('hex').slice(0, 32));
  assert.notEqual(await photoId(sampleWebp(4)), await photoId(bytes));
  for (const bad of ['', '..', id(1).toUpperCase().replace('0', 'A'), `${id(1)}0`, null, 5]) assert.equal(isPhotoId(bad), false, String(bad));
});

test('la lista se guarda limpia, sin repetidas y con un máximo', () => {
  assert.deepEqual([cleanPhotos(null), cleanPhotos(undefined), cleanPhotos([])], [[], [], []]);
  assert.deepEqual(cleanPhotos([photo(1, { nota: 'x' }), photo(2), photo(1)]), [photo(1), photo(2)]);
  assert.equal(inputPhotos([photo(1), photo(2), photo(3)]).length, 3);
  assert.throws(() => inputPhotos([photo(1), photo(2), photo(3), photo(4)]), /hasta 3 fotos/);
  assert.equal(cleanPhotos([1, 2, 3, 4, 5].map((n) => photo(n))).length, 5, 'otra versión puede permitir más');
  for (const bad of ['x', {}, [null], [{ id: id(1) }], [photo(1, { id: '../a' })], [photo(1, { width: 0 })], [photo(1, { height: 1.5 })], [photo(1, { sizeBytes: PHOTO_MAX_BYTES + 1 })]]) {
    assert.throws(() => cleanPhotos(bad), /no son válidos/, JSON.stringify(bad));
  }
  assert.equal(photosText([]), '');
  assert.equal(photosText([photo(1)]), photosText([{ ...photo(1), otro: 1 }]));
});

test('unas fotos que no se entienden no llevan fecha: no borran las de los demás', async () => {
  const { photo: mine } = await samplePhoto();
  assert.deepEqual(readPhotos(JSON.stringify([mine]), 'T'), { photos: [mine], photosAt: 'T' });
  assert.deepEqual(readPhotos(null, 'T'), { photos: [], photosAt: 'T' }, 'se quitaron');
  assert.deepEqual(readPhotos(undefined, undefined), { photos: [], photosAt: null }, 'nunca tuvo, o lo escribió una versión de antes');
  for (const bad of ['{', [{ id: 'nuevo-formato' }], 7]) assert.deepEqual(readPhotos(bad, 'T'), { photos: [], photosAt: null, photosUnread: true });
});
