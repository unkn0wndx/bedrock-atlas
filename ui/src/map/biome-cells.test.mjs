import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DIM_COLOR, biomeInCell, dimPixels, packBiomes } from './biome-cells.mjs';

const NAMES = { 1: 'plains', 2: 'desert', 17: 'desert_hills', 9: 'the_void' };
const biomes = packBiomes(Int32Array.from([1, 2, 17, 1, 9, 2]), (id) => NAMES[id] ?? null);

test('los biomas de un cuadro van con su nombre, no con su id', () => {
  assert.deepEqual(biomes.names, ['plains', 'desert', 'desert_hills', 'the_void']);
  assert.deepEqual([...biomes.cells], [0, 1, 2, 0, 3, 1]);
  assert.deepEqual(packBiomes([5], () => undefined).names, [null]);
});

test('el bioma de una celda es el de la tabla, o nada si no se conoce', () => {
  assert.equal(biomeInCell(biomes, 3, 0, 0), 'plains');
  assert.equal(biomeInCell(biomes, 3, 2, 0), 'desert');
  assert.equal(biomeInCell(biomes, 3, 1, 1), null);
});

test('al resaltar uno se tapa lo demás, y sus variantes de antes cuentan', () => {
  const alpha = [...dimPixels(biomes, 'desert')].filter((_, i) => i % 4 === 3);
  const on = DIM_COLOR[3];
  assert.deepEqual(alpha, [on, 0, 0, on, on, 0]);
});
