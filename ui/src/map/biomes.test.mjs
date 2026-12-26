// La tabla de biomas contra el motor real: que no falte ninguno ni se ofrezca uno que no sale.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DIM, loadEngine } from '../../../engine/index.mjs';
import { BIOMES as SAVED } from '../../../core/real-map/index.mjs';
import { BIOMES, CAVE_Y, DEEP_DARK_Y, SURFACE_Y, biomeLabel, biomeSearchY, biomesFor, drawnBiomes, shownBiome } from './biomes.mjs';

const engine = await loadEngine();
const SEEDS = ['4242', '-899768065723880815', '1', '777'];

const cache = new Map();

/** Los nombres de los biomas que da el motor en un área grande de varias semillas. */
function generated(version, dim, heights) {
  const key = `${version}|${dim}`;
  if (cache.has(key)) return cache.get(key);
  const names = new Set();
  for (const seed of SEEDS) {
    const gen = engine.world({ version, seed, dim: DIM[dim] });
    try {
      for (const y of heights) for (const id of gen.biomes({ scale: 256, x: -40, z: -40, w: 80, h: 80, y })) names.add(engine.biomeName(version, id));
    } finally {
      gen.dispose?.();
    }
  }
  cache.set(key, names);
  return names;
}

for (const version of ['1.18', '1.21.60', '26.60']) {
  test(`${version}: lo que genera el motor tiene nombre en la tabla y está ofrecido`, () => {
    for (const [dim, heights] of [['overworld', [SURFACE_Y, CAVE_Y, DEEP_DARK_Y]], ['nether', [64]], ['end', [64]]]) {
      const offered = new Set(biomesFor(dim, version));
      const missing = [...generated(version, dim, heights)].filter((name) => !offered.has(name));
      assert.deepEqual(missing, [], dim);
    }
  });
}

test('lo que se ofrece sí sale en el motor (1.21.60)', () => {
  const made = { overworld: generated('1.21.60', 'overworld', [SURFACE_Y, CAVE_Y, DEEP_DARK_Y]), nether: generated('1.21.60', 'nether', [64]), end: generated('1.21.60', 'end', [64]) };
  for (const dim of ['overworld', 'nether', 'end']) {
    assert.deepEqual(biomesFor(dim, '1.21.60').filter((b) => !made[dim].has(b)), [], dim);
  }
});

test('un bioma nuevo no se ofrece en una generación anterior', () => {
  assert.ok(!biomesFor('overworld', '1.19').includes('cherry_grove'));
  assert.ok(biomesFor('overworld', '1.20').includes('cherry_grove'));
  assert.ok(!biomesFor('overworld', '1.21.40').includes('pale_garden'));
  assert.ok(!biomesFor('overworld', '26.50').includes('ice_caves'));
  assert.ok(biomesFor('overworld', '26.60').includes('ice_caves'));
  assert.ok(!biomesFor('nether', '1.21.60').includes('plains'));
});

test('a qué altura se busca: superficie, cueva u Oscuridad profunda', () => {
  assert.equal(biomeSearchY('desert'), SURFACE_Y);
  assert.equal(biomeSearchY('lush_caves'), CAVE_Y);
  assert.equal(biomeSearchY('deep_dark'), DEEP_DARK_Y);
  assert.equal(biomeSearchY('warped_forest'), 64);
});

test('los nombres no se repiten y uno desconocido no rompe nada', () => {
  const labels = Object.values(BIOMES()).map((b) => b.label);
  assert.equal(new Set(labels).size, labels.length);
  assert.equal(biomeLabel('bioma_del_futuro'), 'bioma_del_futuro');
});

test('todo lo que pinta el mapa tiene nombre y se puede resaltar, también en versiones viejas', () => {
  for (const version of ['1.7', '1.12', '1.16', '1.17.30', '1.18', '26.60']) {
    for (const dim of ['overworld', 'nether', 'end']) {
      const offered = new Set(drawnBiomes(dim, version));
      const missing = [...generated(version, dim, [64])].filter((name) => !offered.has(shownBiome(name)));
      assert.deepEqual(missing, [], `${version} ${dim}`);
    }
  }
});

test('un nombre de antes es el del bioma de ahora, y uno desconocido no se inventa', () => {
  assert.equal(shownBiome('desert_hills'), 'desert');
  assert.equal(shownBiome('cherry_grove'), 'cherry_grove');
  for (const name of [null, undefined, '', 'the_void', 'toString']) assert.equal(shownBiome(name), null);
  // Los que guarda el juego en un mundo real.
  assert.deepEqual(SAVED.filter((name) => name && !shownBiome(name)), []);
});
