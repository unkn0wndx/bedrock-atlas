// Los mapas reales y los mundos: la referencia en la base, ligar, dibujar y limpiar (ADR 0031).

import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { referenceOf } from '../real-map/format.mjs';
import { createMemoryStore } from '../real-map/store.mjs';
import { createRepositories, migrate } from './index.mjs';
import { createRealMaps } from './real-maps.mjs';
import { SIZE, TILE, TILE_BYTES, saveSmallMap, smallIndex } from './real-map.test-helper.mjs';

const DAY = 24 * 3600_000;
const START = Date.parse('2026-12-24T12:00:00.000Z');

function setup() {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: true });
  migrate(db);
  let time = START;
  let tail = Promise.resolve();
  const clock = { now: () => new Date((time += 1000)), advance: (ms) => (time += ms) };
  const repos = createRepositories(db, { now: clock.now });
  const memory = createMemoryStore();
  const calls = [];
  // Anota cada lectura del almacén: la memoria tiene que evitar casi todas.
  const store = Object.fromEntries(Object.entries(memory).map(([name, fn]) => [name, (...args) => (calls.push(name), fn(...args))]));
  const exclusive = (fn) => {
    const run = tail.then(fn);
    tail = run.catch(() => {});
    return run;
  };
  const maps = createRealMaps({ store: /** @type {any} */ (store), repos: () => repos, exclusive, now: clock.now });
  const world = repos.worlds.add({ name: 'Mundo de prueba', seed: '4242', platform: 'xbox', genVersion: '26.60' });
  const count = (name) => calls.filter((c) => c === name).length;
  return { db, repos, clock, store: memory, maps, world, count };
}

test('la referencia se guarda con su propia fecha y no cuenta como editar el mundo', () => {
  const { db, repos, world } = setup();
  assert.equal(world.realMap, null);
  const at = () => db.prepare('SELECT real_map_at FROM world').get().real_map_at;
  const reference = referenceOf(smallIndex(), SIZE);
  const seq = repos.meta.changeSeq();

  const linked = repos.worlds.setRealMap(world.id, { ...reference, extra: 1 });
  assert.deepEqual(linked, { ...world, realMap: reference }, 'updatedAt sigue igual');
  assert.deepEqual(repos.worlds.list(), [linked]);
  assert.ok(repos.meta.changeSeq() > seq, 'cuenta para el respaldo «cada vez que cambie algo»');
  const first = at();
  assert.ok(first > world.updatedAt);
  repos.worlds.setRealMap(world.id, reference);
  assert.equal(at(), first, 'ligar el mismo no es un cambio');

  const custom = repos.worlds.setRealMap(world.id, reference, { isCustomMap: true });
  assert.equal(custom.isCustomMap, true);
  assert.ok(custom.updatedAt > world.updatedAt, 'eso sí es una edición');
  assert.equal(at(), first);

  assert.deepEqual(repos.worlds.setRealMap(world.id, null), { ...custom, realMap: null });
  assert.ok(at() > first, 'quitarlo también tiene fecha, para que llegue a los demás');
});

test('la referencia solo se cambia con setRealMap, y una que no sirve no se guarda', () => {
  const { db, repos, world } = setup();
  const reference = referenceOf(smallIndex(), SIZE);
  assert.throws(() => repos.worlds.update(world.id, { realMap: reference }), /"realMap" no se puede guardar/);
  assert.throws(() => repos.worlds.add({ name: 'Otro', seed: '1', platform: 'pc', genVersion: '26.60', realMap: reference }), /"realMap" no se puede guardar/);
  for (const bad of [{}, 'texto', { ...reference, id: '../otro' }, { ...reference, parts: 0 }, { ...reference, readAt: 'ayer' }]) {
    assert.throws(() => repos.worlds.setRealMap(world.id, /** @type {any} */ (bad)), /dañado/);
  }
  assert.throws(() => repos.worlds.setRealMap('nada', reference), /No existe ese mundo/);
  assert.deepEqual(repos.worlds.get(world.id), world);

  // Si lo guardado se dañó, el mundo se abre igual, sin mapa real; y no viaja como si se hubiera quitado.
  repos.worlds.setRealMap(world.id, reference);
  for (const text of ['{', '{"id":"x"}', '7']) {
    db.prepare('UPDATE world SET real_map = ?').run(text);
    assert.equal(repos.worlds.get(world.id).realMap, null);
    assert.deepEqual([...repos.worlds.realMapIds()], []);
    const [out] = repos.sync.exportState().worlds;
    assert.deepEqual([out.realMap, out.realMapAt], [null, null]);
  }
});

test('un archivo .atlas.json no lleva el mapa real, y unirlo no quita el que tiene el mundo', () => {
  const { repos, world } = setup();
  repos.worlds.setRealMap(world.id, referenceOf(smallIndex(), SIZE));
  const data = repos.transfer.exportData(world.id);
  const file = /** @type {any} */ ({ world: data.world, marks: [], markers: [], snapshots: [] });
  const { worldId } = repos.transfer.importFile(file, { mode: 'new' });
  assert.equal(repos.worlds.get(worldId).realMap, null);
  repos.transfer.importFile({ ...file, world: { ...file.world, realMap: null } }, { mode: 'merge', targetWorldId: world.id });
  assert.deepEqual(repos.worlds.get(world.id).realMap, data.world.realMap);
});

test('ligar un mapa que está completo aquí; toma de él si está hecho a mano, si se sabe', async () => {
  const { maps, store, world, repos } = setup();
  const unknown = await saveSmallMap(store, { custom: null });
  const linked = await maps.link(world.id, unknown.id);
  assert.deepEqual([linked.realMap, linked.isCustomMap], [referenceOf(unknown, SIZE), false]);
  const byHand = await saveSmallMap(store, { custom: true });
  assert.equal((await maps.link(world.id, byHand.id)).isCustomMap, true);
  assert.equal((await maps.link(world.id, unknown.id)).isCustomMap, true, 'si no se sabe, no se toca');
  const normal = await saveSmallMap(store, { custom: false });
  assert.equal((await maps.link(world.id, normal.id)).isCustomMap, false);

  const before = repos.worlds.get(world.id);
  const half = await saveSmallMap(store);
  await store.remove(half.id);
  await store.write(half.id, 1, new Uint8Array(30));
  for (const bad of [half.id, smallIndex().id, 'nada', undefined]) await assert.rejects(maps.link(world.id, /** @type {any} */ (bad)), /ya no está en este dispositivo/);
  await assert.rejects(maps.link('nada', normal.id), /No existe ese mundo/);
  assert.deepEqual(repos.worlds.get(world.id), before);
  assert.deepEqual(await maps.link(world.id, null), { ...before, realMap: null });
});

test('los cuadros salen de la memoria: ni el índice se lee otra vez ni se mira qué archivos hay', async () => {
  const { maps, store, count } = setup();
  const index = await saveSmallMap(store);
  const copy = await maps.index(index.id);
  assert.deepEqual(copy, index);
  copy.dims.overworld.near.length = 0; // es una copia: no cambia lo de adentro
  const tiles = await Promise.all(Array.from({ length: 20 }, () => maps.tile(index.id, TILE)));
  for (const tile of tiles) assert.deepEqual(tile, TILE_BYTES);
  assert.deepEqual([count('read'), count('files'), count('readPiece')], [1, 1, 20]);

  const { near, far } = index.dims.overworld;
  for (const [level, areas] of Object.entries({ near, far })) for (const [tx, tz, , , length] of areas) assert.equal((await maps.tile(index.id, { dim: 'overworld', level, tx, tz })).length, length);
  for (const bad of [{ ...TILE, tx: 9 }, { ...TILE, tx: '-1' }, { ...TILE, tz: 0.5 }, { ...TILE, dim: 'nether' }, { ...TILE, level: 'constructor' }, {}, null, undefined]) {
    assert.equal(await maps.tile(index.id, /** @type {any} */ (bad)), null, JSON.stringify(bad));
  }
  for (const id of ['nada', '../..', null, smallIndex().id]) assert.deepEqual([await maps.tile(/** @type {any} */ (id), TILE), await maps.index(/** @type {any} */ (id))], [null, null]);
});

test('solo quedan en memoria los últimos cuatro mapas', async () => {
  const { maps, store, count } = setup();
  const ids = [];
  for (let i = 0; i < 5; i++) ids.push((await saveSmallMap(store)).id);
  for (const id of ids.slice(0, 4)) await maps.index(id);
  await maps.tile(ids[0], TILE); // el primero se volvió a usar
  await maps.index(ids[4]);
  assert.equal(count('read'), 5);
  await maps.tile(ids[0], TILE);
  assert.equal(count('read'), 5);
  await maps.tile(ids[1], TILE);
  assert.equal(count('read'), 6, 'el que llevaba más tiempo sin usarse se lee otra vez');
});

test('un mapa que todavía está llegando se ve en cuanto está completo; uno que se borró deja de estar', async () => {
  const { maps, store } = setup();
  const index = await saveSmallMap(store);
  const last = await store.read(index.id, 2);
  await store.remove(index.id);
  await store.write(index.id, 0, new TextEncoder().encode(JSON.stringify(index)));
  await store.write(index.id, 1, new Uint8Array(30));
  assert.equal(await maps.index(index.id), null);
  await store.write(index.id, 2, last);
  assert.deepEqual(await maps.index(index.id), index);

  await store.remove(index.id); // por fuera de la app
  assert.equal(await maps.tile(index.id, TILE), null);
  assert.equal(await maps.index(index.id), null);
});

test('un índice dañado se dice, y al llegar bien se vuelve a leer', async () => {
  const { maps, store } = setup();
  const index = await saveSmallMap(store);
  const good = await store.read(index.id, 0);
  await store.write(index.id, 0, new Uint8Array(4));
  await assert.rejects(maps.index(index.id), /dañado/);
  await store.write(index.id, 0, good);
  assert.deepEqual(await maps.index(index.id), index);
  await store.write(index.id, 0, new Uint8Array(4));
  assert.deepEqual(await maps.index(index.id), index);
  maps.forget(index.id);
  await assert.rejects(maps.index(index.id), /dañado/);
});

test('descartar borra lo que no se ligó y no toca lo que usa un mundo', async () => {
  const { maps, store, world } = setup();
  const used = await saveSmallMap(store);
  const loose = await saveSmallMap(store);
  await maps.link(world.id, used.id);
  await maps.index(loose.id);
  for (const id of [used.id, loose.id, loose.id, 'nada', undefined]) await maps.discard(/** @type {any} */ (id));
  assert.deepEqual(await store.list(), [used.id]);
  assert.deepEqual([await maps.index(loose.id), (await maps.index(used.id)).id], [null, used.id]);
});

test('la limpieza borra lo que ningún mundo usa desde hace más de 30 días', async () => {
  const { maps, store, world, clock, repos } = setup();
  const ids = () => store.list();
  const replaced = await saveSmallMap(store);
  const loose = await saveSmallMap(store);
  await maps.link(world.id, replaced.id);
  await maps.cleanUp();
  clock.advance(29 * DAY);
  await maps.cleanUp();
  assert.deepEqual(await ids(), [replaced.id, loose.id]);

  // Uno que se guardó hace mucho y se cambia hoy todavía le puede servir a un respaldo.
  const current = await saveSmallMap(store);
  await maps.link(world.id, current.id);
  clock.advance(2 * DAY);
  await maps.cleanUp();
  assert.deepEqual(await ids(), [replaced.id, current.id]);
  assert.equal(await maps.index(loose.id), null);

  // Si se vuelve a usar, la cuenta empieza otra vez.
  clock.advance(20 * DAY);
  await maps.link(world.id, replaced.id);
  await maps.cleanUp();
  await maps.link(world.id, current.id);
  clock.advance(20 * DAY);
  await maps.cleanUp();
  assert.deepEqual(await ids(), [replaced.id, current.id]);
  clock.advance(31 * DAY);
  await maps.cleanUp();
  assert.deepEqual(await ids(), [current.id]);

  repos.meta.set('real_maps.unused', '{dañado');
  await maps.cleanUp();
  assert.deepEqual(await ids(), [current.id]);
});
