// Los almacenes de los mapas reales, probados igual: en memoria, en el disco de la PC y en OPFS (uno de mentira,
// con lo que usa la app). Lo propio de cada uno va al final.

import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { PARTS, saveSmallMap } from '../core/db/real-map.test-helper.mjs';
import { createMemoryStore, readMapIndex } from '../core/real-map/store.mjs';
import { MAPS_FOLDER, createDiskStore } from './desktop/real-map/store.mjs';
import { MAPS_FOLDER as OPFS_FOLDER, createOpfsStore } from './mobile/real-map-store.mjs';

const ID = '5a3c1d10-0000-4000-8000-000000000001';
const OTHER = '5a3c1d10-0000-4000-8000-000000000002';
const bytes = (...values) => Uint8Array.from(values);

const roots = [];
after(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});
function tempRoot() {
  const root = mkdtempSync(join(tmpdir(), 'atlas-mapas-'));
  roots.push(root);
  return root;
}

const failure = (name) => Object.assign(new Error(name), { name });

/** Una carpeta de OPFS de mentira. `limits.free`: bytes que caben; `limits.short`: escribe menos en vez de fallar. */
function fakeDirectory(limits = { free: Infinity }) {
  const entries = new Map();
  const get = (name, kind, create, make) => {
    const found = entries.get(name);
    if (found && found.kind !== kind) throw failure('TypeMismatchError');
    if (!found && !create) throw failure('NotFoundError');
    if (!found) entries.set(name, make());
    return entries.get(name);
  };
  return {
    kind: 'directory',
    getDirectoryHandle: async (name, { create = false } = {}) => get(name, 'directory', create, () => fakeDirectory(limits)),
    getFileHandle: async (name, { create = false } = {}) => get(name, 'file', create, () => fakeFile(limits)),
    async removeEntry(name, { recursive = false } = {}) {
      const found = entries.get(name);
      if (!found) throw failure('NotFoundError');
      if (found.kind === 'directory' && found.size() && !recursive) throw failure('InvalidModificationError');
      if (found.locked) throw failure('NoModificationAllowedError');
      entries.delete(name);
    },
    size: () => entries.size,
    async *entries() { yield* [...entries]; },
    async *keys() { yield* [...entries.keys()]; },
    async *values() { yield* [...entries.values()]; },
  };
}
function fakeFile(limits) {
  let data = new Uint8Array(0);
  const handle = {
    kind: 'file',
    locked: false,
    getFile: async () => new File([data], 'archivo'),
    async createSyncAccessHandle() {
      if (handle.locked) throw failure('NoModificationAllowedError');
      handle.locked = true;
      return {
        truncate: (size) => void (data = data.slice(0, size)),
        write(chunk, { at }) {
          const fits = Math.min(chunk.length, limits.free);
          if (fits < chunk.length && !limits.short) throw failure('QuotaExceededError');
          const next = new Uint8Array(Math.max(data.length, at + fits));
          next.set(data);
          next.set(chunk.subarray(0, fits), at);
          data = next;
          return fits;
        },
        flush() {},
        close: () => void (handle.locked = false),
      };
    },
  };
  return handle;
}

const STORES = {
  memoria: () => createMemoryStore(),
  escritorio: () => createDiskStore(join(tempRoot(), MAPS_FOLDER)),
  teléfono: () => {
    const root = fakeDirectory();
    return createOpfsStore(async () => root);
  },
};

for (const [name, open] of Object.entries(STORES)) {
  describe(`almacén: ${name}`, () => {
    test('vacío no falla', async () => {
      const store = open();
      assert.deepEqual([await store.list(), await store.files(ID), await store.read(ID, 0), await store.readPiece(ID, 1, 0, 4)], [[], [], null, null]);
      await store.remove(ID);
    });

    test('guarda, reemplaza, lee pedazos y borra', async () => {
      const store = open();
      await store.write(ID, 10, bytes(1, 2, 3, 4, 5));
      await store.write(ID, 0, bytes(9));
      await store.write(ID, 2, bytes(7, 7, 7));
      await store.write(ID, 2, bytes(8));
      await store.write(OTHER, 1, bytes(6));
      assert.deepEqual(await store.files(ID), [0, 2, 10]);
      assert.deepEqual([await store.read(ID, 10), await store.read(ID, 2), await store.read(ID, 3)], [bytes(1, 2, 3, 4, 5), bytes(8), null]);
      assert.deepEqual([await store.readPiece(ID, 10, 1, 3), await store.readPiece(ID, 10, 3, 9), await store.readPiece(ID, 10, 9, 2)], [bytes(2, 3, 4), bytes(4, 5), bytes()]);
      assert.deepEqual((await store.list()).sort(), [ID, OTHER]);

      await store.remove(ID);
      await store.remove(ID);
      assert.deepEqual([await store.list(), await store.files(ID), await store.read(ID, 10)], [[OTHER], [], null]);
    });

    test('un mapa completo se abre; varios cuadros a la vez también', async () => {
      const store = open();
      const index = await saveSmallMap(store);
      assert.deepEqual(await readMapIndex(store, index.id), index);
      const pieces = await Promise.all(Array.from({ length: 12 }, (_, i) => store.readPiece(index.id, 1, i, 5)));
      pieces.forEach((piece, i) => assert.deepEqual(piece, PARTS[0].slice(i, i + 5)));
    });
  });
}

for (const [name, open] of Object.entries(STORES).slice(1)) {
  test(`${name}: con un id o un número raro no se sale de su carpeta`, async () => {
    const store = open();
    for (const [id, n] of [['..', 1], ['../otro', 1], ['', 1], [null, 1], [ID, -1], [ID, 1.5], [ID, '1'], [ID, 100_000]]) {
      await assert.rejects(store.write(/** @type {any} */ (id), /** @type {any} */ (n), bytes(1)), /dañado/, `${id} ${n}`);
      assert.equal(await store.read(/** @type {any} */ (id), /** @type {any} */ (n)), null);
    }
    for (const id of ['..', '.', '', undefined]) await store.remove(/** @type {any} */ (id));
    assert.deepEqual(await store.list(), []);
  });
}

test('escritorio: lo que dejó un corte no cuenta como archivo, y se ve en la lista para borrarlo', async () => {
  const root = tempRoot();
  const store = createDiskStore(root);
  await store.write(ID, 1, bytes(1));
  assert.deepEqual(readdirSync(join(root, ID)), ['1.bin'], 'no quedan .tmp');
  mkdirSync(join(root, OTHER));
  writeFileSync(join(root, OTHER, '2.bin.tmp'), 'a medias');
  writeFileSync(join(root, OTHER, '01.bin'), 'otro nombre');
  mkdirSync(join(root, 'otra carpeta'));
  writeFileSync(join(root, 'nota.txt'), 'algo');
  assert.deepEqual(await store.files(OTHER), []);
  assert.deepEqual((await store.list()).sort(), [ID, OTHER].sort());
  await store.remove(OTHER);
  assert.deepEqual(readdirSync(root).sort(), [ID, 'nota.txt', 'otra carpeta'].sort());
});

test('escritorio: si no se puede escribir, el archivo de antes sigue igual', async () => {
  const root = tempRoot();
  const store = createDiskStore(root);
  await store.write(ID, 1, bytes(1, 2));
  mkdirSync(join(root, ID, '1.bin.tmp')); // ahí no se puede crear el archivo temporal
  await assert.rejects(store.write(ID, 1, bytes(3)));
  assert.deepEqual(await store.read(ID, 1), bytes(1, 2));
  assert.ok(existsSync(join(root, ID, '1.bin')));
});

test('teléfono: un archivo que se cortó a la mitad es como si no estuviera', async () => {
  const root = fakeDirectory();
  const store = createOpfsStore(async () => root);
  const index = await saveSmallMap(store);
  const folder = await (await root.getDirectoryHandle(OPFS_FOLDER)).getDirectoryHandle(index.id);
  await folder.removeEntry('2.ok'); // se cerró la app antes de decir que estaba completo
  assert.deepEqual([await store.files(index.id), await store.read(index.id, 2), await store.readPiece(index.id, 2, 0, 1)], [[0, 1], null, null]);
  assert.equal(await readMapIndex(store, index.id), null);
  await store.write(index.id, 2, PARTS[1]);
  assert.deepEqual(await readMapIndex(store, index.id), index);
  // Lo demás del almacenamiento (la base) no se toca ni aparece.
  await root.getDirectoryHandle('.sqlite', { create: true });
  await store.remove(index.id);
  assert.deepEqual([await store.list(), root.size()], [[], 2]);
});

test('teléfono: sin espacio lo dice y no deja el archivo, aunque el navegador escriba menos sin fallar', async () => {
  for (const short of [false, true]) {
    const limits = { free: Infinity, short };
    const root = fakeDirectory(limits);
    const store = createOpfsStore(async () => root);
    await store.write(ID, 1, bytes(1, 2, 3));
    limits.free = 2;
    for (const n of [1, 2]) await assert.rejects(store.write(ID, n, bytes(4, 5, 6)), /No queda espacio/);
    assert.deepEqual(await store.files(ID), []);
    limits.free = Infinity;
    await store.write(ID, 1, bytes(7));
    assert.deepEqual(await store.read(ID, 1), bytes(7));
  }
});
