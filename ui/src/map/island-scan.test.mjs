// La isla donde empieza un mundo, con mapas dibujados: cada letra es un cuadro de 64 bloques.
// Con el motor real se prueba en seed-search.test.mjs.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ISLAND_CELL, islandAt, mayStartOnIsland } from './island-scan.mjs';

const SEA_ID = 1;
const LAND_ID = 2;
const RIVER_ID = 3;
const seas = new Set([SEA_ID]);
const any = { seas, min: 0, max: Infinity };

/** Un generador de mentira: `#` es tierra, `r` río y todo lo demás, mar. La `S` es el spawn, en el cuadro 0, 0. */
function drawn(rows, outside = SEA_ID) {
  const j0 = rows.findIndex((row) => row.includes('S'));
  const i0 = rows[j0].indexOf('S');
  const at = (x, z) => {
    const c = rows[z + j0]?.[x + i0];
    if (c === undefined) return outside;
    return c === '#' || c === 'S' ? LAND_ID : c === 'r' ? RIVER_ID : SEA_ID;
  };
  return { biomes: ({ x, z, w, h }) => Int32Array.from({ length: w * h }, (_, k) => at(x + (k % w), z + Math.floor(k / w))) };
}
const spawn = { x: 20, z: 40 };
const block = (i, j) => ({ x: i * ISLAND_CELL + 5, z: j * ISLAND_CELL + 5 });

test('mide la isla y sabe qué está en ella, también en diagonal y del otro lado de un río', () => {
  const gen = drawn([
    '.....#.',
    '.##r#..',
    '.#S#r..',
    '.......',
    '..#....',
  ]);
  const island = islandAt(gen, spawn, any);
  assert.equal(island.length, 5 * ISLAND_CELL);
  assert.deepEqual(island.rect, { x0: -64, z0: -128, x1: 4 * 64 - 1, z1: 63 });
  assert.ok(island.has(block(0, 0)) && island.has(block(3, -2)) && island.has(block(1, -1)));
  assert.ok(!island.has(block(0, 2)), 'el islote de abajo es otro');
  assert.ok(!island.has(block(-2, 0)) && !island.has(block(5000, 0)));
});

test('un continente no es una isla, aunque tenga mar cerca', () => {
  const coast = Array.from({ length: 61 }, (_, j) => (j === 30 ? `${'.'.repeat(27)}###S${'#'.repeat(40)}` : `${'.'.repeat(27)}${'#'.repeat(44)}`));
  assert.equal(islandAt(drawn(coast, LAND_ID), spawn, any), null);
  assert.equal(mayStartOnIsland(drawn(coast, LAND_ID), any), false);
  // Con mar hacia los cuatro lados, pero unido por una esquina a tierra que no se acaba.
  const bay = drawn(['######', '.....#', '..S..#', '..####', '......'].map((r) => r.padEnd(60, r.at(-1))), SEA_ID);
  assert.equal(islandAt(bay, spawn, any), null);
});

test('si el spawn está en el mar o casi todo alrededor es tierra, no cuenta', () => {
  assert.equal(islandAt(drawn(['...', '.S.', '...']), { x: 64, z: 0 }, any), null);
  const lake = Array.from({ length: 21 }, (_, j) => Array.from({ length: 21 }, (_, i) => (i === 10 && j === 10 ? 'S' : Math.max(Math.abs(i - 10), Math.abs(j - 10)) === 1 ? '.' : '#')).join(''));
  assert.equal(islandAt(drawn(lake), spawn, any), null, 'un islote pegado a la costa');
});

test('solo cuentan las del tamaño que se pide', () => {
  const gen = drawn(['...........', '.#####S###.', '...........']); // 9 cuadros: 576 bloques
  assert.equal(islandAt(gen, spawn, { seas, min: 0, max: 512 }), null);
  assert.equal(islandAt(gen, spawn, { seas, min: 512, max: 1024 }).length, 576);
  assert.equal(islandAt(gen, spawn, { seas, min: 1024, max: Infinity }), null);
});

test('con el origen en el mar todavía puede ser una isla: el spawn se mueve a tierra', () => {
  assert.equal(mayStartOnIsland(drawn(['.S.']), any), true);
  assert.equal(mayStartOnIsland({ biomes: ({ w, h }) => new Int32Array(w * h).fill(SEA_ID) }, any), true);
  assert.equal(mayStartOnIsland({ biomes: ({ w, h }) => new Int32Array(w * h).fill(LAND_ID) }, any), false);
});
