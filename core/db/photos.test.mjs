// Las fotos de los marcadores y de las estructuras: la lista en la base, los archivos, el .atlas.json y la limpieza (ADR 0036 y 0042).

import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { sampleJpeg, samplePhoto, sampleWebp } from '../photos/photo.test-helper.mjs';
import { createMemoryPhotoStore } from '../photos/store.mjs';
import { parseWorldFile } from '../worlds/atlas-file.mjs';
import { MIGRATIONS, createRepositories, migrate } from './index.mjs';
import { createPhotos, photosIn } from './photos.mjs';
import { importWorldFile, worldFileText } from './world-files.mjs';

const DAY = 24 * 3600_000;
const ABOUT = { appVersion: '0.1.0', exportedAt: '2026-12-27T12:00:00.000Z' };
const SPOT = { dim: 'overworld', category: 'base', name: 'Casa', x: 1, z: 2 };
const VILLAGE = { dim: 'overworld', type: 'village', predX: 96, predZ: -208, status: 'found', genVersion: '26.60' };

function setup() {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: true });
  migrate(db);
  let time = Date.parse('2026-12-27T12:00:00.000Z');
  let tail = Promise.resolve();
  const clock = { now: () => new Date((time += 1000)), advance: (ms) => (time += ms) };
  const repos = createRepositories(db, { now: clock.now });
  const store = createMemoryPhotoStore();
  const exclusive = (fn) => {
    const run = tail.then(fn);
    tail = run.catch(() => {});
    return run;
  };
  const photos = createPhotos({ store, repos: () => repos, exclusive, now: clock.now });
  const world = repos.worlds.add({ name: 'Mundo de prueba', seed: '4242', platform: 'xbox', genVersion: '26.60' });
  const save = (seed) => photos.save({ bytes: sampleWebp(seed), width: 640, height: 480 });
  const row = (id) => ({ ...db.prepare('SELECT photos, photos_at, updated_at FROM marker WHERE id = ?').get(id) });
  return { db, repos, clock, store, photos, world, save, row };
}

test('guardar una foto da sus datos, y la misma es un solo archivo', async () => {
  const { photos, store, save } = setup();
  const first = await save(1);
  assert.deepEqual(first, (await samplePhoto(1)).photo);
  assert.deepEqual(await save(1), first);
  const jpeg = await photos.save({ bytes: sampleJpeg(2).buffer, width: 3, height: 4 });
  assert.deepEqual((await store.list()).sort(), [first.id, jpeg.id].sort());
  assert.deepEqual(await photos.read(first.id), sampleWebp(1));
  assert.deepEqual([await photos.read('../atlas.db'), await photos.read('0'.repeat(32))], [null, null]);
  await assert.rejects(photos.save({ bytes: Uint8Array.of(1, 2), width: 1, height: 1 }), /WebP o JPEG/);
  await assert.rejects(photos.save({ bytes: sampleWebp(9), width: 0, height: 1 }), /no son válidos/);
  await assert.rejects(photos.save(undefined), /WebP o JPEG/);
  assert.equal((await store.list()).length, 2, 'lo que se rechaza no deja archivos');
});

test('un marcador lleva hasta 3 fotos, con su propia fecha', async () => {
  const { repos, world, save, row } = setup();
  const [a, b, c, d] = [await save(1), await save(2), await save(3), await save(4)];
  const plain = repos.markers.create(world.id, SPOT);
  assert.deepEqual([plain.photos, row(plain.id).photos_at], [[], null]);

  const m = repos.markers.create(world.id, { ...SPOT, photos: [a, b] });
  assert.deepEqual(m.photos, [a, b]);
  assert.deepEqual(repos.markers.list(world.id)[1].photos, [a, b]);
  const first = row(m.id).photos_at;
  assert.equal(first, m.createdAt);

  repos.markers.update(m.id, { name: 'Otra', photos: [a, b] });
  assert.equal(row(m.id).photos_at, first, 'con las mismas fotos, su fecha no cambia');
  assert.deepEqual(repos.markers.update(m.id, { note: 'algo' }).photos, [a, b], 'editar otra cosa las deja');
  assert.deepEqual(repos.markers.update(m.id, { photos: [b, a, c] }).photos, [b, a, c]);
  assert.ok(row(m.id).photos_at > first);
  assert.throws(() => repos.markers.update(m.id, { photos: [a, b, c, d] }), /hasta 3 fotos/);
  assert.throws(() => repos.markers.create(world.id, { ...SPOT, photos: [{ id: 'x' }] }), /no son válidos/);

  assert.deepEqual(repos.markers.update(m.id, { photos: [] }).photos, []);
  assert.deepEqual([row(m.id).photos, row(m.id).photos_at > first], [null, true], 'quitarlas también tiene fecha');
});

test('una estructura también lleva hasta 3 fotos, con su propia fecha', async () => {
  const { db, repos, world, save } = setup();
  const [a, b, c, d] = [await save(1), await save(2), await save(3), await save(4)];
  const set = (data) => repos.marks.set(world.id, { ...VILLAGE, ...data });
  const at = () => db.prepare('SELECT photos_at FROM structure_mark').get().photos_at;
  assert.deepEqual([set({}).photos, at()], [[], null], 'no son obligatorias');

  assert.deepEqual(set({ photos: [a, b] }).photos, [a, b]);
  const first = at();
  assert.deepEqual(set({ status: 'completed', note: 'Con herrero' }).photos, [a, b], 'cambiar otra cosa las deja');
  set({ photos: [a, b] });
  assert.equal(at(), first, 'con las mismas fotos, su fecha no cambia');
  assert.throws(() => set({ photos: [a, b, c, d] }), /hasta 3 fotos/);
  assert.throws(() => set({ photos: [{ id: 'x' }] }), /no son válidos/);
  assert.deepEqual(set({ photos: [] }).photos, []);
  assert.ok(at() > first, 'quitarlas también tiene fecha');

  // Se quita con sus fotos y se marca otra vez: que no tiene es de ahora, para que otro dispositivo no las regrese.
  set({ photos: [a] });
  repos.marks.clear(world.id, VILLAGE);
  assert.deepEqual(set({}).photos, []);
  assert.ok(at() > first);
});

test('las que nadie usa se borran después de 30 días, y mientras tanto se pueden recuperar', async () => {
  const { repos, clock, photos, store, world, save } = setup();
  const [used, removed, loose] = [await save(1), await save(2), await save(3)];
  const m = repos.markers.create(world.id, { ...SPOT, photos: [used, removed] });
  await photos.cleanUp();
  clock.advance(20 * DAY);
  repos.markers.update(m.id, { photos: [used] });
  await photos.cleanUp();
  assert.equal((await store.list()).length, 3);

  clock.advance(11 * DAY); // `loose` lleva 31 días sin usarse; `removed`, 11
  await photos.cleanUp();
  assert.deepEqual((await store.list()).sort(), [used.id, removed.id].sort());
  assert.equal(await photos.read(loose.id), null);

  repos.markers.update(m.id, { photos: [used, removed] }); // «Deshacer», o un respaldo restaurado
  await photos.cleanUp();
  clock.advance(40 * DAY);
  await photos.cleanUp();
  assert.equal((await store.list()).length, 2, 'volver a usarla borra la cuenta');

  repos.markers.remove(m.id);
  await photos.cleanUp();
  clock.advance(31 * DAY);
  assert.deepEqual(await save(1), used); // se eligió otra vez justo antes de que se borrara
  await photos.cleanUp();
  assert.deepEqual(await store.list(), [used.id]);
});

test('un reloj que se atrasó no borra antes de tiempo, y unas fotos de otra versión cuentan como usadas', async () => {
  const { db, repos, clock, photos, store, world, save } = setup();
  const [a, b] = [await save(1), await save(2)];
  const m = repos.markers.create(world.id, SPOT);
  db.prepare('UPDATE marker SET photos = ?, photos_at = ? WHERE id = ?').run(JSON.stringify({ version: 2, list: [{ ref: a.id }] }), 'x', m.id);
  assert.deepEqual(repos.markers.list(world.id)[0].photos, []);
  clock.advance(100 * DAY);
  await photos.cleanUp(); // con la fecha adelantada
  clock.advance(-100 * DAY);
  await photos.cleanUp();
  clock.advance(29 * DAY);
  await photos.cleanUp();
  assert.deepEqual((await store.list()).sort(), [a.id, b.id].sort());
  clock.advance(2 * DAY);
  await photos.cleanUp();
  assert.deepEqual(await store.list(), [a.id]);
});

test('las de una estructura no se borran, van en los respaldos y viajan en un archivo exportado', async () => {
  const from = setup();
  const [a, b, c] = [await from.save(1), await from.save(2), await from.save(3)];
  from.repos.markers.create(from.world.id, { ...SPOT, photos: [a] });
  from.repos.marks.set(from.world.id, { ...VILLAGE, photos: [b, a] });
  from.repos.marks.set(from.world.id, { ...VILLAGE, predX: 500, status: 'unchecked', photos: [c] });
  await from.photos.cleanUp();
  from.clock.advance(60 * DAY);
  await from.photos.cleanUp();
  assert.equal((await from.store.list()).length, 3);
  assert.deepEqual([...photosIn(from.db).keys()].sort(), [a.id, b.id, c.id].sort());

  const { text, counts } = await worldFileText(from.repos, from.world.id, ABOUT, from.photos);
  assert.deepEqual(counts, { marks: 2, markers: 1, snapshots: 0, photos: 3 }, 'una sin revisar, con foto, tiene algo tuyo');
  const to = setup();
  const result = await importWorldFile(to.repos, parseWorldFile(text), { mode: 'new' }, to.photos, async () => null);
  assert.deepEqual(to.repos.marks.list(result.world.id).map((m) => m.photos), [[b, a], [c]]);
  assert.deepEqual(await to.photos.read(c.id), sampleWebp(3));
  assert.doesNotMatch((await worldFileText(from.repos, from.world.id, ABOUT, null)).text, /photos/);
});

test('unir un archivo: también en una estructura quedan las fotos que se cambiaron al último', async () => {
  const { repos, photos, world, save } = setup();
  const [a, b] = [await save(1), await save(2)];
  repos.marks.set(world.id, { ...VILLAGE, photos: [a] });
  const merge = async (text) => {
    const result = await importWorldFile(repos, parseWorldFile(text), { mode: 'merge', targetWorldId: world.id }, photos, async () => null);
    return { updated: result.updated.marks, mark: repos.marks.list(world.id)[0] };
  };
  const old = (await worldFileText(repos, world.id, ABOUT, photos)).text;
  repos.marks.set(world.id, { ...VILLAGE, photos: [b] });
  assert.deepEqual((await merge(old)).mark.photos, [b], 'el archivo es más viejo');

  // De una versión que no las conoce, y más nueva: cambia lo demás y no las quita.
  const data = JSON.parse((await worldFileText(repos, world.id, ABOUT, photos)).text);
  const { photos: _, photosAt, ...bare } = data.marks[0];
  const newer = await merge(JSON.stringify({ ...data, marks: [{ ...bare, status: 'completed', updatedAt: '2027-01-01T00:00:00.000Z' }] }));
  assert.deepEqual([newer.updated, newer.mark.status, newer.mark.photos], [1, 'completed', [b]]);

  // Solo cambiaron las fotos: lo demás de aquí es más nuevo y se queda.
  const only = await merge(JSON.stringify({ ...data, marks: [{ ...data.marks[0], status: 'missing', updatedAt: '2026-01-01T00:00:00.000Z', photos: [a, b], photosAt: '2027-02-01T00:00:00.000Z' }] }));
  assert.deepEqual([only.updated, only.mark.status, only.mark.photos], [1, 'completed', [a, b]]);
});

test('un archivo exportado lleva las fotos completas a otro dispositivo, o ninguna', async () => {
  const from = setup();
  const [a, b] = [await from.save(1), await from.save(2)];
  from.repos.markers.create(from.world.id, { ...SPOT, photos: [a, b] });
  from.repos.markers.create(from.world.id, { ...SPOT, name: 'La misma', photos: [a] });
  await from.store.remove(b.id); // una que no está aquí: el marcador la sigue nombrando

  const { text, counts } = await worldFileText(from.repos, from.world.id, ABOUT, from.photos);
  assert.deepEqual(counts, { marks: 0, markers: 2, snapshots: 0, photos: 1 });
  const to = setup();
  const file = parseWorldFile(text);
  const result = await importWorldFile(to.repos, file, { mode: 'new' }, to.photos, async () => null);
  assert.deepEqual(to.repos.markers.list(result.world.id).map((m) => m.photos), [[a, b], [a]]);
  assert.deepEqual([await to.photos.read(a.id), await to.photos.read(b.id)], [sampleWebp(1), null]);

  const without = await worldFileText(from.repos, from.world.id, ABOUT, null);
  assert.equal(without.counts.photos, 0);
  assert.doesNotMatch(without.text, /photos/);
});

test('unir un archivo: las fotos que se cambiaron al último, y uno sin fotos no quita las que hay', async () => {
  const { repos, photos, world, save } = setup();
  const [a, b] = [await save(1), await save(2)];
  const m = repos.markers.create(world.id, { ...SPOT, photos: [a] });
  const merge = async (text) => {
    const result = await importWorldFile(repos, parseWorldFile(text), { mode: 'merge', targetWorldId: world.id }, photos, async () => null);
    return { updated: result.updated.markers, marker: repos.markers.list(world.id)[0] };
  };
  const old = (await worldFileText(repos, world.id, ABOUT, photos)).text;
  repos.markers.update(m.id, { photos: [b] });
  assert.deepEqual((await merge(old)).marker.photos, [b], 'el archivo es más viejo');

  repos.markers.update(m.id, { note: 'editada' });
  const bare = (await worldFileText(repos, world.id, ABOUT, null)).text;
  const newer = bare.replace(/"updatedAt": "[^"]+"/g, '"updatedAt": "2027-01-01T00:00:00.000Z"').replace('"editada"', '"de una versión de antes"');
  const merged = await merge(newer);
  assert.deepEqual([merged.updated, merged.marker.note, merged.marker.photos], [1, 'de una versión de antes', [b]]);

  // Solo cambiaron las fotos: lo demás de aquí es más nuevo y se queda.
  const data = JSON.parse((await worldFileText(repos, world.id, ABOUT, photos)).text);
  Object.assign(data.markers[0], { name: 'Vieja', updatedAt: '2026-01-01T00:00:00.000Z', photos: [a, b], photosAt: '2027-02-01T00:00:00.000Z' });
  const only = await merge(JSON.stringify(data));
  assert.deepEqual([only.updated, only.marker.name, only.marker.photos], [1, SPOT.name, [a, b]]);
});

test('una foto dañada o cambiada dentro del archivo no entra, y no cambia nada', async () => {
  const from = setup();
  const a = await from.save(1);
  from.repos.markers.create(from.world.id, { ...SPOT, photos: [a] });
  const { text } = await worldFileText(from.repos, from.world.id, ABOUT, from.photos);
  const to = setup();
  const data = JSON.parse(text);
  const other = Buffer.from(sampleWebp(5)).toString('base64');
  const wrong = parseWorldFile(JSON.stringify({ ...data, photos: [{ ...data.photos[0], data: other }] }));
  let copies = 0;
  await assert.rejects(importWorldFile(to.repos, wrong, { mode: 'new' }, to.photos, async () => (copies++, null)), /dañada/);
  assert.deepEqual([to.repos.worlds.list().length, await to.store.list()], [1, []]);
  for (const [bad, message] of [[{ id: 'x' }, /id de la foto/], [{ data: 'no es base64' }, /está dañada/], [{ data: 'AAAA' }, /WebP o JPEG/]]) {
    assert.throws(() => parseWorldFile(JSON.stringify({ ...data, photos: [{ ...data.photos[0], ...bad }] })), message);
  }
  assert.throws(() => parseWorldFile(JSON.stringify({ ...data, photos: [data.photos[0], data.photos[0]] })), /mismo id/);
});

test('photosIn: las fotos de un respaldo, también de uno de antes de que existieran', async () => {
  const { db, repos, world, save } = setup();
  const [a, b] = [await save(1), await save(2)];
  repos.markers.create(world.id, { ...SPOT, photos: [a, b] });
  repos.markers.create(world.id, { ...SPOT, photos: [b] });
  assert.deepEqual([...photosIn(db)].sort(), [[a.id, 400], [b.id, 400]].sort());
  const old = new DatabaseSync(':memory:');
  migrate(old, MIGRATIONS.filter((m) => m.version <= 5));
  assert.deepEqual([...photosIn(old)], []);
});

test('la migración 6 deja los marcadores que ya había sin fotos', () => {
  const db = new DatabaseSync(':memory:');
  migrate(db, MIGRATIONS.filter((m) => m.version <= 5));
  db.exec("INSERT INTO world (id, name, seed, platform, gen_version, created_at, updated_at) VALUES ('a', 'Isla', '4242', 'xbox', '26.60', 't0', 't0')");
  db.exec("INSERT INTO marker (id, world_id, dim, category, name, x, z, created_at, updated_at) VALUES ('m', 'a', 'overworld', 'base', 'Base', 1, 2, 't0', 't0')");
  const seq = createRepositories(db).meta.changeSeq();
  assert.equal(migrate(db).applied[0], 6);
  const repos = createRepositories(db);
  assert.equal(repos.meta.changeSeq(), seq);
  assert.deepEqual(repos.markers.list('a').map((m) => [m.name, m.photos]), [['Base', []]]);
});
