// "Buscar una semilla" con el motor real: lo que da se vuelve a revisar por otro camino.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadEngine } from '../../../engine/index.mjs';
import { distance } from '../../../core/tools/index.mjs';
import { SEA } from './base-tool.mjs';
import { MAX_WISHES } from './map-tools.mjs';
import { ROUND_MS, addSeedWish, randomSeeds, searchSeeds, seedOptions, seedRequest } from './seed-search.mjs';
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
  const options = seedOptions({ genVersion: GEN, types: ['village', 'amethyst_geode'] });
  assert.ok(options.some((o) => o.id === SEA) && options.some((o) => o.want === 'zombie'));
  assert.ok(!options.some((o) => o.id === 'amethyst_geode'), 'los poco confiables no se ofrecen');
});
