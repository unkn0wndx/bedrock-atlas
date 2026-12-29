// "Buscar una semilla" con el motor real: lo que da se vuelve a revisar por otro camino.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadEngine } from '../../../engine/index.mjs';
import { distance } from '../../../core/tools/index.mjs';
import { SEA } from './base-tool.mjs';
import { MAX_WISHES } from './map-tools.mjs';
import { ROUND_MS, addSeedWish, inSea, islandSize, previewView, randomSeeds, searchSeeds, seedIdeas, seedOptions, seedRequest } from './seed-search.mjs';
import { createMapService } from './tiles.mjs';

const engine = await loadEngine();
const service = createMapService(engine);
const call = async (op, args) => service.handle(op, args).result;
const GEN = '26.60';
const village = { kind: 'structure', id: 'village' };
const cherry = { kind: 'biome', id: 'cherry_grove' };
const sea = { kind: 'biome', id: SEA };

/** Siempre las mismas semillas "al azar". */
function randomFrom(seed) {
  let s = seed;
  return () => (s = (s * 48271) % 2147483647) / 2147483647;
}
const scan = (query, seeds) => call('seedScan', { ...seedRequest({ genVersion: GEN, near: 500, ...query }), seeds });

test('una semilla sale si, y solo si, tiene la aldea cerca del spawn', async () => {
  const seeds = randomSeeds(150, randomFrom(7));
  const { checked, found } = await scan({ wishes: [village] }, seeds);
  assert.equal(checked, seeds.length);
  const expected = seeds.flatMap((seed) => {
    const gen = engine.world({ version: GEN, seed });
    const spawn = gen.estimateSpawn();
    const near = gen.structures('village', { x0: -3000, z0: -3000, x1: 3000, z1: 3000 }).map((p) => distance(p, spawn));
    gen.dispose();
    const best = Math.min(...near);
    return best <= 500 ? [[seed, Math.round(best)]] : [];
  });
  assert.ok(expected.length > 10 && expected.length < seeds.length);
  assert.deepEqual(found.map((f) => [f.seed, Math.round(f.near[0].distance)]), expected);
});

test('con biomas: el punto que da es de ese bioma y queda donde dice', async () => {
  const { found } = await scan({ near: 1000, wishes: [cherry, village, sea] }, randomSeeds(400, randomFrom(3)));
  assert.ok(found.length > 0);
  for (const { seed, spawn, near } of found) {
    const gen = engine.world({ version: GEN, seed });
    const [c, v, s] = near;
    assert.equal(engine.biomeName(GEN, gen.biomeAt(c.x, c.z, 256)), 'cherry_grove', seed);
    assert.match(engine.biomeName(GEN, gen.biomeAt(s.x, s.z, 256)), /ocean$/, seed);
    assert.equal(gen.structures('village', { x0: v.x, z0: v.z, x1: v.x, z1: v.z }).length, 1, seed);
    for (const hit of near) assert.ok(Math.abs(hit.distance - distance(hit, spawn)) < 1e-6 && hit.distance <= 1050, seed);
    gen.dispose();
  }
});

test('con una condición de adentro, la aldea la cumple', async () => {
  const seeds = randomSeeds(300, randomFrom(11));
  const { found } = await scan({ wishes: [{ ...village, want: 'zombie' }] }, seeds);
  assert.ok(found.length > 0);
  for (const { seed, near } of found) {
    const gen = engine.world({ version: GEN, seed });
    assert.equal(gen.structureDetails('village', [near[0]])[0].zombie, true, seed);
    gen.dispose();
  }
});

/** Semillas que empiezan en una isla con aldea, y otras al azar. */
const ISLANDS = ['1293808378', '1079717204', '371379657', '522370785', '186684599', '1799264951', '844886248'];

/** La tierra que rodea al spawn, leída de una vez y sin atajos: Set de cuadros "cx,cz", o null si llega a la orilla de lo leído. */
function landAround(gen, spawn, reach = 24) {
  const [cx, cz] = [Math.floor(spawn.x / 64), Math.floor(spawn.z / 64)];
  const side = 2 * reach + 1;
  const ids = gen.biomes({ scale: 64, x: cx - reach, z: cz - reach, w: side, h: side, y: 256 });
  const isLand = Array.from(ids, (id) => !engine.biomeName(GEN, id).endsWith('ocean'));
  const seen = new Set([reach * side + reach]);
  if (!isLand[reach * side + reach]) return null;
  for (const k of seen) {
    const [i, j] = [k % side, Math.floor(k / side)];
    if (!i || !j || i === side - 1 || j === side - 1) return null;
    for (const n of [k - 1, k + 1, k - side, k + side, k - side - 1, k - side + 1, k + side - 1, k + side + 1]) if (isLand[n]) seen.add(n);
  }
  return new Set([...seen].map((k) => `${cx - reach + (k % side)},${cz - reach + Math.floor(k / side)}`));
}

test('empezar en una isla: tiene mar por todos lados y la aldea está en ella', async () => {
  const seeds = [...ISLANDS, ...randomSeeds(120, randomFrom(3))];
  const { found } = await scan({ wishes: [village], near: 1000, island: 'any' }, seeds);
  assert.ok(ISLANDS.every((seed) => found.some((f) => f.seed === seed)));
  for (const { seed, spawn, near, island } of found) {
    const gen = engine.world({ version: GEN, seed });
    const land = landAround(gen, spawn);
    gen.dispose();
    assert.ok(land, `${seed}: no es una isla`);
    assert.ok(land.has(`${Math.floor(near[0].x / 64)},${Math.floor(near[0].z / 64)}`), `${seed}: la aldea no está en la isla`);
    const xs = [...land].map((c) => Number(c.split(',')[0]));
    assert.equal(island.rect.x0, Math.min(...xs) * 64, seed);
    assert.equal(island.rect.x1, Math.max(...xs) * 64 + 63, seed);
  }
});

test('una isla sale con su tamaño, y se puede pedir sola', async () => {
  const lengths = async (island) => (await scan({ wishes: [], island }, ISLANDS)).found.map((f) => [f.seed, f.island.length]);
  const all = await lengths('any');
  assert.equal(all.length, ISLANDS.length);
  for (const size of ['small', 'medium', 'large']) {
    assert.deepEqual(await lengths(size), all.filter(([, length]) => islandSize({ length }) === size), size);
  }
  assert.ok(new Set(all.map(([, length]) => islandSize({ length }))).size === 3, 'hay de los tres tamaños');
});

test('en una isla, lo del mar se busca alrededor y lo demás, en ella', () => {
  const wishes = [village, sea, cherry, { kind: 'structure', id: 'monument' }, { kind: 'structure', id: 'shipwreck' }];
  assert.deepEqual(wishes.map(inSea), [false, true, false, true, true]);
  const request = seedRequest({ genVersion: GEN, near: 500, wishes, island: 'small' });
  assert.deepEqual(request.wishes.map((w) => w.onIsland), [true, false, true, false, false]);
  assert.ok(request.island.seas.includes('deep_ocean') && !request.island.seas.includes('river'));
  assert.equal(seedRequest({ genVersion: GEN, near: 500, wishes }).island, undefined);
});

test('las ideas: con isla, solo las de islas; sin ella, una de esas y las de siempre', () => {
  const options = seedOptions({ genVersion: GEN, types: ['village', 'trial_chambers', 'monument'] });
  const anywhere = seedIdeas(options);
  assert.deepEqual(anywhere.filter((i) => i.island).map((i) => i.id), ['island-village']);
  assert.ok(anywhere.length > 1);
  assert.deepEqual(seedIdeas(options, 'small').map((i) => i.id), ['island-village', 'island-trials', 'island-monument']);
});

test('en la miniatura cabe la isla entera, el spawn y lo que se pidió', () => {
  const size = { width: 400, height: 225 };
  const found = { spawn: { x: 10, z: 20 }, near: [{ x: 900, z: -40, distance: 892 }], island: { length: 640, rect: { x0: -320, z0: -256, x1: 319, z1: 127 } } };
  const { cx, cz, bpp } = previewView(found, { near: 1000 }, size);
  for (const [x, z] of [[-320, -256], [319, 127], [10, 20], [900, -40]]) {
    assert.ok(Math.abs(x - cx) / bpp < size.width / 2 && Math.abs(z - cz) / bpp < size.height / 2, `${x}, ${z}`);
  }
  assert.deepEqual(previewView({ ...found, island: null }, { near: 500 }, size), { dim: 'overworld', cx: 10.5, cz: 20.5, bpp: 1100 / 225 });
});

test('al acabarse el tiempo del pedido deja las que falten', async () => {
  const { checked } = await call('seedScan', { ...seedRequest({ genVersion: GEN, near: 500, wishes: [village] }), seeds: randomSeeds(500), budget: 0 });
  assert.ok(checked > 0 && checked < 500);
});

test('la búsqueda junta las que se piden, sin pasarse, y se puede parar', async () => {
  const got = [];
  const options = { call, lanes: 3, want: 4, live: () => true, onProgress: (s) => got.push(...s.found), random: randomFrom(5) };
  assert.equal(await searchSeeds({ genVersion: GEN, near: 500, wishes: [village] }, options), 'found');
  assert.equal(got.length, 4);
  let calls = 0;
  const nothing = async () => (calls++, { checked: 10, found: [] });
  assert.equal(await searchSeeds({ genVersion: GEN, near: 500, wishes: [village] }, { ...options, call: nothing, live: () => calls < 6 }), 'stopped');
  let clock = 0;
  assert.equal(await searchSeeds({ genVersion: GEN, near: 500, wishes: [village] }, { ...options, call: nothing, now: () => (clock += ROUND_MS / 5) }), 'time');
  assert.equal(await searchSeeds({ genVersion: GEN, near: 500, wishes: [village] }, { ...options, call: async () => null }), 'stopped');
});

test('las semillas son cortas y positivas', () => {
  for (const seed of [...randomSeeds(200), ...randomSeeds(1, () => 0), ...randomSeeds(1, () => 0.9999999999)]) {
    assert.ok(Number(seed) >= 1 && Number(seed) <= 2147483647, seed);
  }
});

test('lo que se pide: sin repetir, con su condición y hasta donde cabe', () => {
  let wishes = addSeedWish([], { ...village, label: 'Aldea' });
  assert.deepEqual(wishes, [village]);
  assert.equal(addSeedWish(wishes, village), wishes);
  wishes = addSeedWish(wishes, { ...village, want: 'zombie' });
  assert.equal(wishes.length, 2);
  for (const id of ['igloo', 'mansion', 'monument', 'stronghold']) wishes = addSeedWish(wishes, { kind: 'structure', id });
  assert.equal(wishes.length, MAX_WISHES);
  const options = seedOptions({ genVersion: GEN, types: ['village', 'amethyst_geode', 'dungeon'] });
  assert.ok(options.some((o) => o.id === SEA) && options.some((o) => o.want === 'zombie'));
  assert.ok(!options.some((o) => o.id === 'amethyst_geode'), 'los poco confiables no se ofrecen');
});
