// Las fotos de los marcadores y las estructuras entre dispositivos (ADR 0036), con almacenes y lugares en memoria.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { samplePhoto, sampleWebp } from '../photos/photo.test-helper.mjs';
import { createMemoryPhotoStore } from '../photos/store.mjs';
import { createPhotoSync, decodePhotoFile, encodePhotoFile, isPhotoFileName, photoFileName, syncFileName } from './index.mjs';

const PC = '11111111-1111-4111-8111-111111111111';
const PHONE = '22222222-2222-4222-8222-222222222222';
const DAY = 24 * 3600_000;
const clock = { ms: Date.UTC(2026, 11, 27, 15), now: () => new Date(clock.ms) };
const [A, B, C] = await Promise.all([1, 2, 3].map((n) => samplePhoto(n)));

function sharedPlace() {
  /** @type {Map<string, { text: string, lastModified: number }>} */
  const files = new Map();
  const log = [];
  const hooks = { before: /** @type {(op: string, name?: string) => any} */ (() => {}) };
  const did = async (op, name) => {
    log.push(name === undefined ? op : `${op} ${{ [A.photo.id]: 'A', [B.photo.id]: 'B', [C.photo.id]: 'C' }[name.slice(12, 44)] ?? name}`);
    await hooks.before(op, name);
  };
  const place = {
    list: async () => (await did('list'), [...files].map(([name, f]) => ({ name, size: f.text.length, lastModified: f.lastModified }))),
    read: async (name) => {
      await did('read', name);
      if (!files.has(name)) throw Object.assign(new Error('no está'), { code: 'NOT_FOUND' });
      return files.get(name).text;
    },
    write: async (name, text, { isNew = false } = {}) => {
      await did('write', name);
      assert.equal(isNew, !files.has(name));
      files.set(name, { text, lastModified: clock.ms });
    },
    remove: async (f) => (await did('remove', f.name), void files.delete(f.name)),
  };
  return { files, place, hooks, moved: () => log.splice(0).filter((l) => l !== 'list'), asked: () => log.splice(0) };
}

/** @param {Array<typeof A>} photos  las que usan sus marcadores, o sus estructuras (`on`) @param {Array<typeof A>} here  las que ya tiene */
async function device(deviceId, photos = [], here = photos, on = 'markers') {
  const store = createMemoryPhotoStore();
  for (const p of here) await store.write(p.photo.id, p.bytes);
  const sync = createPhotoSync({ store, now: clock.now });
  const dev = {
    deviceId, store, sync, photos, arrived: 0,
    state: () => ({ worlds: [], marks: [], markers: [], [on]: [{ photos: dev.photos.map((p) => p.photo) }], deleted: {} }),
    pass: async (shared, { others = null, force = false } = {}) => {
      if (others) for (const d of [dev, ...others]) shared.files.set(syncFileName(d.deviceId), { text: '{}', lastModified: clock.ms });
      await sync.run(shared.place, {
        deviceId,
        force,
        wanted: async () => new Map(dev.photos.map((p) => [p.photo.id, p.photo.sizeBytes])),
        onArrived: () => dev.arrived++,
        remotes: others && others.map((d) => ({ deviceId: d.deviceId, state: /** @type {any} */ (d.state()) })),
      });
      return sync.status();
    },
    has: async () => (await store.list()).sort(),
  };
  return dev;
}
const ids = (...photos) => photos.map((p) => p.photo.id).sort();
const DONE = { photos: null, photosError: null };

test('cada foto se manda una vez y se baja una vez', async () => {
  const shared = sharedPlace();
  const pc = await device(PC, [A, B]);
  const phone = await device(PHONE, [A, B], []);
  assert.deepEqual(await pc.pass(shared, { others: [phone] }), DONE);
  assert.deepEqual(shared.moved().sort(), ['write A', 'write B']);
  assert.deepEqual(await phone.pass(shared, { others: [pc] }), DONE);
  assert.deepEqual([await phone.has(), phone.arrived, await phone.store.read(A.photo.id)], [ids(A, B), 2, A.bytes]);
  shared.moved();
  for (const [d, o] of [[pc, phone], [phone, pc]]) await d.pass(shared, { others: [o] });
  assert.deepEqual(shared.asked(), ['list', 'list'], 'nada más que pasar');

  // Un cambio de otra cosa no le pide nada a la nube; una foto nueva manda solo esa.
  await pc.pass(shared);
  assert.deepEqual(shared.asked(), []);
  await pc.store.write(C.photo.id, C.bytes);
  pc.photos = [A, B, C];
  await pc.pass(shared);
  assert.deepEqual(shared.asked(), ['list', 'write C']);
});

test('una que nadie ha mandado todavía no es un error, y llega cuando esté', async () => {
  const shared = sharedPlace();
  const phone = await device(PHONE, [A], []);
  const pc = await device(PC, [A]);
  assert.deepEqual(await phone.pass(shared, { others: [pc] }), DONE);
  assert.deepEqual(shared.moved(), []);
  await pc.pass(shared, { others: [phone] });
  await phone.pass(shared, { others: [pc] });
  assert.deepEqual(await phone.has(), ids(A));
});

test('una dañada no detiene a las demás, se dice y se vuelve a intentar', async () => {
  const shared = sharedPlace();
  const pc = await device(PC, [A, B]);
  await pc.pass(shared);
  const good = shared.files.get(photoFileName(A.photo.id));
  shared.files.set(photoFileName(A.photo.id), { ...good, text: encodePhotoFile(A.photo.id, sampleWebp(9)) }); // otra imagen con ese nombre
  const phone = await device(PHONE, [A, B], []);
  const status = await phone.pass(shared, { others: [pc] });
  assert.match(status.photosError, /dañada/);
  assert.deepEqual([await phone.has(), status.photos], [ids(B), { direction: 'down', done: 1, total: 2 }]);

  shared.moved();
  await phone.pass(shared, { others: [pc] });
  assert.deepEqual(shared.moved(), [], 'recién falló: se espera');
  shared.files.set(photoFileName(A.photo.id), good);
  assert.deepEqual(await phone.pass(shared, { others: [pc], force: true }), DONE);
  assert.deepEqual(await phone.has(), ids(A, B));
});

test('un archivo a medias se manda otra vez, y de dos copias sirve la buena', async () => {
  const shared = sharedPlace();
  const pc = await device(PC, [A]);
  const name = photoFileName(A.photo.id);
  shared.files.set(name, { text: '{"kind"', lastModified: clock.ms });
  await pc.pass(shared, { force: true });
  assert.deepEqual(shared.moved(), ['write A']);
  shared.files.set(name.replace('.json', ' (1).json'), { text: 'x'.repeat(900), lastModified: clock.ms + 5 });
  const phone = await device(PHONE, [A], []);
  assert.deepEqual(await phone.pass(shared), DONE);
  assert.deepEqual(await phone.has(), ids(A));
});

test('sin conexión se detiene en la primera, y sin espacio lo dice', async () => {
  const shared = sharedPlace();
  const pc = await device(PC, [A, B]);
  shared.hooks.before = (op) => {
    if (op === 'write') throw Object.assign(new Error('Sin internet.'), { friendly: true });
  };
  assert.deepEqual(await pc.pass(shared), { photos: { direction: 'up', done: 0, total: 2 }, photosError: 'Sin internet.' });
  assert.equal(shared.moved().length, 1);
  shared.hooks.before = (op) => {
    if (op === 'write') throw Object.assign(new Error('storageQuotaExceeded'), { code: 'FULL' });
  };
  assert.match((await pc.pass(shared, { force: true })).photosError, /No hay espacio en tu Google Drive/);

  shared.hooks.before = () => {};
  await pc.pass(shared, { force: true });
  const phone = await device(PHONE, [A, B], []);
  phone.store.write = async () => {
    throw Object.assign(new Error('lleno'), { code: 'ENOSPC' });
  };
  shared.moved();
  assert.match((await phone.pass(shared)).photosError, /No queda espacio en este dispositivo/);
  assert.equal(shared.moved().length, 1, 'con las demás pasaría lo mismo');
});

test('de la nube se quita lo que no usa nadie después de una semana, solo si se leyó a todos', async () => {
  const shared = sharedPlace();
  const pc = await device(PC, [A, B, C]);
  const phone = await device(PHONE, [B]);
  await pc.pass(shared, { others: [phone] });
  pc.photos = [A];
  shared.moved();
  clock.ms += 6 * DAY;
  await pc.pass(shared, { others: [phone] });
  assert.deepEqual(shared.moved(), [], 'todavía es de hace poco');
  clock.ms += 2 * DAY;
  await pc.pass(shared); // sin saber qué usan los demás
  shared.files.set('atlas-sync-33333333-3333-4333-8333-333333333333.json', { text: '{}', lastModified: clock.ms });
  await pc.pass(shared, { others: [phone] }); // hay uno que no se leyó
  assert.deepEqual(shared.moved(), []);
  shared.files.delete('atlas-sync-33333333-3333-4333-8333-333333333333.json');
  const newer = { deviceId: PHONE, state: () => ({ ...phone.state(), markers: [{ photos: [], photosUnread: true }] }) };
  await pc.pass(shared, { others: [/** @type {any} */ (newer)] });
  assert.deepEqual(shared.moved(), [], 'uno trae fotos que no se entienden');
  await pc.pass(shared, { others: [phone] });
  assert.deepEqual(shared.moved(), ['remove C']);

  // «Deshacer» o un respaldo: la foto sigue aquí y se vuelve a mandar.
  pc.photos = [A, C];
  await pc.pass(shared, { others: [phone] });
  assert.deepEqual(shared.moved(), ['write C']);
});

test('al detenerse no sigue con la próxima, y al volver continúa', async () => {
  const shared = sharedPlace();
  const pc = await device(PC, [A, B, C]);
  shared.hooks.before = (op) => {
    if (op === 'write') pc.sync.pause();
  };
  await pc.pass(shared);
  assert.equal(shared.moved().length, 1);
  shared.hooks.before = () => {};
  assert.deepEqual(await pc.pass(shared), DONE);
  assert.equal(shared.moved().length, 2);
  pc.sync.reset();
  assert.deepEqual(pc.sync.status(), DONE);
});

test('el archivo de una foto: solo sirve el que se pidió', async () => {
  const text = encodePhotoFile(A.photo.id, A.bytes);
  assert.deepEqual(await decodePhotoFile(text, A.photo.id), A.bytes);
  for (const bad of [text.slice(0, -20), '', 'null', '{}', JSON.stringify({ ...JSON.parse(text), kind: 'otro' }), JSON.stringify({ ...JSON.parse(text), data: 5 })]) {
    await assert.rejects(decodePhotoFile(bad, A.photo.id), /dañada/, bad.slice(0, 30));
  }
  await assert.rejects(decodePhotoFile(text, B.photo.id), /dañada/);
  await assert.rejects(decodePhotoFile(JSON.stringify({ ...JSON.parse(text), format: 2 }), A.photo.id), /más nueva/);
  assert.deepEqual([photoFileName(A.photo.id), `atlas-photo-${A.photo.id}.json.tmp`, 'atlas-photo-x.json'].map(isPhotoFileName), [true, false, false]);
});

test('las que usa una estructura cuentan igual: no se quitan del lugar', async () => {
  const shared = sharedPlace();
  const pc = await device(PC, [A], [A], 'marks');
  const phone = await device(PHONE, [], []);
  await pc.pass(shared, { others: [phone] });
  clock.ms += 40 * DAY;
  for (let i = 0; i < 3; i++) {
    await phone.pass(shared, { others: [pc], force: true });
    clock.ms += 10 * DAY;
  }
  assert.ok(shared.files.has(photoFileName(A.photo.id)));
  pc.photos.length = 0;
  for (let i = 0; i < 3; i++) {
    await phone.pass(shared, { others: [pc], force: true });
    clock.ms += 10 * DAY;
  }
  assert.equal(shared.files.has(photoFileName(A.photo.id)), false, 'ya nadie la usa');
});
