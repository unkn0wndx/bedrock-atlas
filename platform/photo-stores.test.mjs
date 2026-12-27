// Los almacenes de las fotos de los marcadores, probados igual: en memoria, en el disco de la PC y en OPFS (uno de
// mentira). Lo propio de cada uno va al final (ADR 0036).

import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { photoId } from '../core/photos/format.mjs';
import { sampleJpeg, sampleWebp } from '../core/photos/photo.test-helper.mjs';
import { createMemoryPhotoStore } from '../core/photos/store.mjs';
import { createDiskPhotoStore } from './desktop/photo-store.mjs';
import { fakeDirectory } from './mobile/fake-opfs.test-helper.mjs';
import { PHOTOS_FOLDER, createOpfsPhotoStore } from './mobile/photo-store.mjs';

const [A, B] = [sampleWebp(1), sampleJpeg(2)];
const [ID_A, ID_B] = await Promise.all([A, B].map(photoId));

const roots = [];
after(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});
function tempRoot() {
  const root = mkdtempSync(join(tmpdir(), 'atlas-fotos-'));
  roots.push(root);
  return join(root, 'fotos');
}

const STORES = {
  memoria: () => createMemoryPhotoStore(),
  escritorio: () => createDiskPhotoStore(tempRoot()),
  teléfono: () => {
    const root = fakeDirectory();
    return createOpfsPhotoStore(async () => root);
  },
};

for (const [name, open] of Object.entries(STORES)) {
  describe(`almacén de fotos: ${name}`, () => {
    test('vacío no falla; guarda, lee y borra', async () => {
      const store = open();
      assert.deepEqual([await store.list(), await store.read(ID_A)], [[], null]);
      await store.remove(ID_A);
      await store.write(ID_A, A);
      await store.write(ID_B, B);
      await store.write(ID_A, A);
      assert.deepEqual((await store.list()).sort(), [ID_A, ID_B].sort());
      assert.deepEqual([await store.read(ID_A), await store.read(ID_B)], [A, B]);
      await store.remove(ID_A);
      await store.remove(ID_A);
      assert.deepEqual([await store.list(), await store.read(ID_A)], [[ID_B], null]);
    });
  });
}

for (const [name, open] of Object.entries(STORES).slice(1)) {
  test(`${name}: con un id raro o algo que no es una foto no escribe nada`, async () => {
    const store = open();
    for (const id of ['..', '../atlas', '', null]) {
      await assert.rejects(store.write(/** @type {any} */ (id), A));
      assert.equal(await store.read(/** @type {any} */ (id)), null);
      await store.remove(/** @type {any} */ (id));
    }
    await assert.rejects(store.write(ID_A, Uint8Array.of(1, 2, 3)), /WebP o JPEG/);
    assert.deepEqual(await store.list(), []);
  });
}

test('escritorio: cada foto queda con su extensión, sin temporales, y lo que no es suyo no cuenta', async () => {
  const root = tempRoot();
  const store = createDiskPhotoStore(root);
  await store.write(ID_A, A);
  await store.write(ID_B, B);
  assert.deepEqual(readdirSync(root).sort(), [`${ID_A}.webp`, `${ID_B}.jpg`].sort());
  assert.ok(Math.abs((await store.writtenAt(ID_A)) - Date.now()) < 60_000);
  assert.equal(await store.writtenAt('0'.repeat(32)), null);
  writeFileSync(join(root, `${'1'.repeat(32)}.webp.tmp`), 'a medias');
  writeFileSync(join(root, 'nota.txt'), 'algo');
  mkdirSync(join(root, 'otra carpeta'));
  assert.equal((await store.list()).length, 2);
});

test('teléfono: una foto que se cortó a la mitad es como si no estuviera, y sin espacio lo dice', async () => {
  const limits = { free: Infinity };
  const root = fakeDirectory(limits);
  const store = createOpfsPhotoStore(async () => root);
  await store.write(ID_A, A);
  await (await root.getDirectoryHandle(PHOTOS_FOLDER)).removeEntry(`${ID_A}.ok`); // se cerró la app antes de terminar
  assert.deepEqual([await store.list(), await store.read(ID_A)], [[], null]);
  await store.write(ID_A, A);
  assert.deepEqual(await store.read(ID_A), A);
  limits.free = 10;
  await assert.rejects(store.write(ID_B, B), /No queda espacio/);
  assert.deepEqual(await store.list(), [ID_A]);
});
