import assert from 'node:assert/strict';
import test from 'node:test';
import { loadEngine } from '../../../engine/index.mjs';
import { createMapService, renderBiomeTile, renderTerrainTile } from './tiles.mjs';
import { COAST_REACH, WATER_Y, coastKinds, fixCoasts, innerHeights, shade } from './terrain.mjs';
import { SCALES, TILE_CELLS } from './view.mjs';

const engine = await loadEngine();
const nameOf = (id) => engine.biomeName('26.60', id);
const world = { seed: '4242', genVersion: '26.60' };

const id = (name) => Array.from({ length: 256 }, (_, i) => i).find((i) => nameOf(i) === name);
/** Una celda rodeada de `around`, con la altura que se diga. */
function coast(name, around, y) {
  const row = 2 * COAST_REACH + 1;
  const ids = new Int32Array(row * row).fill(id(around));
  ids[COAST_REACH * row + COAST_REACH] = id(name);
  return nameOf(fixCoasts(ids, [y], { w: 1, h: 1, scale: 4 }, coastKinds(nameOf))[0]);
}

test('las costas: la tierra inundada toma el agua de al lado, y el océano en seco, la tierra', () => {
  assert.equal(coast('forest', 'frozen_ocean', 40), 'frozen_ocean');
  assert.equal(coast('ocean', 'forest', 80), 'forest');
  assert.equal(coast('forest', 'ocean', 80), 'forest', 'lo que sí coincide no cambia');
  assert.equal(coast('river', 'forest', 40), 'river');
  assert.equal(coast('forest', 'forest', 40), 'river', 'sin agua cerca');
  assert.equal(coast('frozen_ocean', 'frozen_ocean', 80), 'snowy_beach', 'sin tierra cerca');
  for (const name of ['mangrove_swamp', 'cherry_grove']) assert.equal(coast(name, name, 40), 'river', `${name} no es frío`);
  for (const name of ['grove', 'snowy_taiga', 'jagged_peaks', 'ice_spikes']) assert.equal(coast(name, name, 40), 'frozen_river', name);
});

test('la luz viene del noroeste, y lo plano se queda igual', () => {
  const size = { w: 3, h: 3, scale: 4 };
  const lit = (heightAt) => {
    const pixels = new Uint8ClampedArray(3 * 3 * 4).fill(100);
    shade(pixels, Float32Array.from({ length: 25 }, (_, i) => heightAt(i % 5, Math.floor(i / 5))), size);
    return pixels[4 * 4];
  };
  assert.equal(lit(() => 90), 100);
  assert.ok(lit((x, z) => 90 + 3 * (x + z)) > 105, 'la ladera que mira al noroeste se aclara');
  assert.ok(lit((x, z) => 90 - 3 * (x + z)) < 95, 'la otra se oscurece');
});

test('un cuadro con relieve trae sus alturas y casa con el de al lado', () => {
  const service = createMapService(engine);
  const { result } = service.handle('tile', { world, dim: 'overworld', scale: 16, tx: 0, tz: 0, terrain: true });
  assert.equal(result.heights.length, result.width * result.height);
  assert.ok(result.heights.some((y) => y < WATER_Y) && result.heights.some((y) => y > 80));

  const g = engine.world({ version: '26.60', seed: '4242' });
  const whole = innerHeights(g.heights({ scale: 16, x: -1, z: -1, w: 258, h: 130 }), 256, 128);
  const right = service.handle('tile', { world, dim: 'overworld', scale: 16, tx: 1, tz: 0, terrain: true }).result;
  assert.equal(right.heights[0], whole[128]);
  g.dispose();
  service.dispose();
});

test('hay relieve en todos los acercamientos del mapa', () => {
  const service = createMapService(engine);
  for (const scale of SCALES) {
    const ask = (terrain) => service.handle('tile', { world, dim: 'overworld', scale, tx: 0, tz: -1, terrain }).result;
    const { heights, pixels } = ask(true);
    assert.ok(heights, `escala ${scale}: sin alturas`);
    const plain = ask(false).pixels;
    let changed = 0;
    for (let i = 0; i < pixels.length; i += 4) if (Math.abs(pixels[i + 1] - plain[i + 1]) > 2) changed++;
    assert.ok(changed > TILE_CELLS * TILE_CELLS * 0.2, `escala ${scale}: solo cambian ${changed} celdas`);
  }
  service.dispose();
});

test('las costas son las mismas bloque por bloque que un acercamiento antes', () => {
  const service = createMapService(engine);
  const g = engine.world({ version: '26.60', seed: '4242' });
  const kinds = coastKinds(nameOf);
  const wet = (scale) => {
    const { ids } = renderTerrainTile(g, service.palette, kinds, { scale, tx: 0, tz: -1 });
    return (bx, bz) => kinds.water[ids[(Math.floor(bz / scale) + TILE_CELLS) * TILE_CELLS + Math.floor(bx / scale)]];
  };
  const [near, far] = [wet(1), wet(4)];
  let differ = 0;
  let water = 0;
  for (let z = -128; z < 0; z++) {
    for (let x = 0; x < 128; x++) {
      water += near(x, z);
      if (near(x, z) !== far(x, z)) differ++;
    }
  }
  assert.ok(water > 200, 'el cuadro de prueba tiene agua y tierra');
  assert.ok(differ < 128 * 128 * 0.03, `${differ} bloques distintos`);
  g.dispose();
  service.dispose();
});

test('sin relieve, o donde no hay superficie, el cuadro es el de siempre', () => {
  const service = createMapService(engine);
  const g = engine.world({ version: '26.60', seed: '4242', dim: -1 });
  const plain = renderBiomeTile(g, service.palette, { scale: 16, tx: 0, tz: 0 });
  const asked = service.handle('tile', { world, dim: 'nether', scale: 16, tx: 0, tz: 0, terrain: true }).result;
  assert.deepEqual(asked.pixels, plain.pixels);
  assert.equal(asked.heights, null);
  g.dispose();
  service.dispose();
});
