// Pruebas de las funciones del worker con el motor real, contra la fixture
// comparada con Chunkbase (engine/test/fixtures).

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DIM, loadEngine } from '../../../engine/index.mjs';
import { paintIds } from './palette.mjs';
import { createMapService, isPredicted, mapY } from './tiles.mjs';
import { TILE_CELLS, structureTilesForRect, tileRect } from './view.mjs';

const fixture = JSON.parse(readFileSync(new URL('../../../engine/test/fixtures/seed-899768065723880815.json', import.meta.url), 'utf8'));
const engine = await loadEngine();
const service = createMapService(engine);
const world = { seed: fixture.seed, genVersion: fixture.engineVersion };

test('un mosaico de 2×2 cuadros es idéntico a una sola llamada al motor (sin corrimientos)', () => {
  for (const [dim, scale] of [['overworld', 4], ['overworld', 16], ['nether', 4], ['overworld', 1]]) {
    const gen = engine.world({ version: world.genVersion, seed: world.seed, dim: DIM[dim] });
    try {
      const T = TILE_CELLS;
      // Cuadros (-1,-1) a (0,0): cruzan el origen, donde suelen aparecer los errores de redondeo.
      const direct = paintIds(gen.biomes({ scale, x: -T, z: -T, w: 2 * T, h: 2 * T, y: mapY(gen) }), service.palette);
      for (const tz of [-1, 0]) {
        for (const tx of [-1, 0]) {
          const { result } = service.handle('tile', { world, dim, scale, tx, tz });
          const r = tileRect(scale, tx, tz);
          const ox = r.x0 / scale + T;
          const oz = r.z0 / scale + T;
          for (let j = 0; j < T; j += 7) {
            for (let i = 0; i < T; i += 5) {
              const a = (j * T + i) * 4;
              const b = ((oz + j) * 2 * T + ox + i) * 4;
              assert.equal(result.pixels[a], direct[b], `${dim} 1:${scale} cuadro ${tx},${tz} celda ${i},${j}`);
              assert.equal(result.pixels[a + 1], direct[b + 1]);
              assert.equal(result.pixels[a + 2], direct[b + 2]);
            }
          }
        }
      }
    } finally {
      gen.dispose();
    }
  }
});

test('el cuadro viaja como buffer transferible', () => {
  const { result, transfer } = service.handle('tile', { world, dim: 'overworld', scale: 64, tx: 0, tz: 0 });
  assert.ok(result.pixels instanceof Uint8ClampedArray);
  assert.equal(result.pixels.length, TILE_CELLS * TILE_CELLS * 4);
  assert.equal(result.width, TILE_CELLS);
  assert.deepEqual(transfer, [result.pixels.buffer, result.biomes.cells.buffer]);
});

test('cada cuadro dice qué bioma hay en cada celda, por su nombre', () => {
  const gen = engine.world({ version: world.genVersion, seed: world.seed });
  try {
    for (const terrain of [false, true]) {
      const { biomes } = service.handle('tile', { world, dim: 'overworld', scale: 4, tx: 1, tz: -2, terrain }).result;
      assert.equal(biomes.cells.length, TILE_CELLS * TILE_CELLS);
      const name = biomes.names[biomes.cells[40 * TILE_CELLS + 90]];
      const [x, z] = [(TILE_CELLS + 90) * 4 + 2, (-2 * TILE_CELLS + 40) * 4 + 2];
      if (!terrain) assert.equal(name, engine.biomeName(world.genVersion, gen.biomeAt(x, z, mapY(gen))));
      assert.equal(new Set(biomes.names).size, biomes.names.length);
    }
  } finally {
    gen.dispose();
  }
});

test('en las montañas se pinta el bioma de arriba, no la cueva de adentro', () => {
  // Montañas con cerezos: a la altura del mar, la mayor parte de este cuadro es de cuevas de espeleotemas.
  const at = { world: { seed: '31337', genVersion: '26.60' }, dim: 'overworld', scale: 16, tx: -6, tz: 4 };
  const deep = service.handle('biomesAt', { ...at, y: 64 }).result;
  const cave = deep.names.indexOf('dripstone_caves');
  assert.ok(cave >= 0 && deep.cells.filter((c) => c === cave).length > 500, 'el cuadro de prueba tiene cuevas a la altura del mar');
  for (const terrain of [false, true]) {
    const { names } = service.handle('tile', { ...at, terrain }).result.biomes;
    assert.ok(names.includes('cherry_grove'));
    assert.deepEqual(names.filter((name) => /caves|deep_dark/.test(name)), []);
  }
});

test('los biomas de un cuadro a otra altura traen las cuevas', () => {
  const { result } = service.handle('biomesAt', { world, dim: 'overworld', scale: 64, tx: 0, tz: 0, y: 0 });
  assert.equal(result.cells.length, TILE_CELLS * TILE_CELLS);
  assert.ok(result.names.includes('lush_caves') && result.names.includes('dripstone_caves'));
});

for (const c of fixture.cases) {
  test(`las estructuras por cuadros coinciden con la fixture · ${c.dim}`, () => {
    const types = Object.keys(c.expect);
    const got = {};
    for (const st of structureTilesForRect({ x0: c.area.x0, z0: c.area.z0, x1: c.area.x1 + 1, z1: c.area.z1 + 1 })) {
      const res = service.handle('structures', { world, dim: c.dim, types, rect: st }).result;
      for (const [type, list] of Object.entries(res)) for (const p of list) (got[type] ??= new Set()).add(`${p.x},${p.z}`);
    }
    for (const [type, list] of Object.entries(c.expect)) {
      for (const [x, z] of list) assert.ok(got[type]?.has(`${x},${z}`), `${type} esperado en ${x},${z}`);
    }
    if (c.spawn) assert.deepEqual(service.handle('spawn', { world }).result, c.spawn);
  });
}

test('las estructuras de cuadros vecinos no se repiten', () => {
  const tiles = structureTilesForRect({ x0: -3000, z0: -3000, x1: 3000, z1: 3000 });
  const seen = new Set();
  for (const st of tiles) {
    const { village } = service.handle('structures', { world, dim: 'overworld', types: ['village'], rect: st }).result;
    for (const p of village) {
      const k = `${p.x},${p.z}`;
      assert.ok(!seen.has(k), `aldea repetida en ${k}`);
      seen.add(k);
    }
  }
  assert.ok(seen.size > 4);
});

test('las fortalezas incluyen las que Bedrock pone junto a aldeas', () => {
  const gen = engine.world({ version: '1.21.60', seed: '4242' });
  try {
    const [first] = gen.villageStrongholds();
    const rect = { x0: first.x - 10, z0: first.z - 10, x1: first.x + 10, z1: first.z + 10 };
    const res = service.handle('structures', { world: { seed: '4242', genVersion: '1.21.60' }, dim: 'overworld', types: ['stronghold'], rect }).result;
    assert.deepEqual(res.stronghold, [{ x: first.x, z: first.z }]);
    assert.equal(isPredicted(gen, 'stronghold', first.x, first.z), true);
  } finally {
    gen.dispose();
  }
});

test('checkMarks reconoce las marcas vigentes y detecta las huérfanas', () => {
  const [vx, vz] = fixture.cases[0].expect.village[0];
  const ok = service.handle('checkMarks', {
    world,
    dim: 'overworld',
    marks: [
      { type: 'village', predX: vx, predZ: vz },
      { type: 'village', predX: vx + 16, predZ: vz },
      { type: 'tipo_que_ya_no_existe', predX: vx, predZ: vz },
      { type: 'fortress', predX: -328, predZ: 280 },
    ],
  }).result;
  assert.deepEqual(ok, [true, false, false, false]);
  const nether = service.handle('checkMarks', { world, dim: 'nether', marks: [{ type: 'fortress', predX: -328, predZ: 280 }] }).result;
  assert.deepEqual(nether, [true]);
});

test('el mapa se calcula con la generación pedida, no con la más nueva', () => {
  const newest = engine.versions.at(-1).name;
  assert.notEqual(newest, '1.21.60');
  const types = service.handle('typesHere', { world: { seed: '4242', genVersion: '1.21.50' }, dim: 'overworld' }).result;
  assert.ok(Array.isArray(types) && types.includes('village'));
  assert.throws(() => service.handle('tile', { world: { seed: '4242', genVersion: '0.0.1' }, dim: 'overworld', scale: 4, tx: 0, tz: 0 }), /no conoce la versión/);
});

test('una mazmorra llega con su monstruo, y su marca se reconoce', () => {
  const at = { world: { seed: '4242', genVersion: '26.60' }, dim: 'overworld' };
  const { dungeon } = service.handle('structures', { ...at, types: ['dungeon'], rect: { x0: 0, z0: 192, x1: 63, z1: 255 } }).result;
  assert.deepEqual(dungeon, [{ x: 10, z: 247, mob: 'zombie' }]);
  const marks = [{ type: 'dungeon', predX: 10, predZ: 247 }, { type: 'dungeon', predX: 11, predZ: 247 }];
  assert.deepEqual(service.handle('checkMarks', { ...at, marks }).result, [true, false]);
});

test('las ciudades con barco solo se calculan si se piden, y son las que dice el motor', () => {
  const world = { seed: '4242', genVersion: '1.21.60' };
  const args = { world, dim: 'end', types: ['end_city'], rect: { x0: -4000, z0: -4000, x1: 4000, z1: 4000 } };
  const plain = service.handle('structures', args).result.end_city;
  const marked = service.handle('structures', { ...args, ships: true }).result.end_city;
  const details = service.handle('details', { world, dim: 'end', type: 'end_city', positions: plain }).result;
  assert.ok(plain.length > 5 && plain.every((p) => !('ship' in p)));
  assert.deepEqual(marked.map((p) => Boolean(p.ship)), details.map((d) => Boolean(d.ship)));
  assert.ok(marked.some((p) => p.ship) && marked.some((p) => !p.ship));
});
