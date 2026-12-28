import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pngBytes } from './pixel-art.mjs';
import { sceneryGrid } from './view-scenery.mjs';

const look = { id: 'app-main', dim: 'overworld' };
const colors = (grid) => new Set(grid.flat());

test('mide lo que se pide, sin huecos, y cabe en una imagen', () => {
  for (const dim of ['overworld', 'nether', 'end']) {
    const grid = sceneryGrid({ id: 'x', dim, grid: true, slimes: true }, 30, 14);
    assert.deepEqual([grid.length, grid[0].length], [14, 30]);
    assert.ok(grid.flat().every((c) => /^#[0-9A-F]{6}$/.test(c)), dim);
    assert.ok(pngBytes(grid).length > 0);
  }
});

test('la misma vista tiene siempre el mismo paisaje, y otra vista, otro', () => {
  assert.equal(sceneryGrid(look, 30, 14), sceneryGrid({ ...look }, 30, 14));
  assert.notDeepEqual(sceneryGrid(look, 30, 14), sceneryGrid({ ...look, id: 'app-loot' }, 30, 14));
  assert.notDeepEqual(sceneryGrid(look, 30, 14), sceneryGrid({ ...look, dim: 'end' }, 30, 14));
});

test('los slimes solo se pintan en la superficie', () => {
  const slime = [...colors(sceneryGrid({ ...look, slimes: true }, 60, 60))].filter((c) => !colors(sceneryGrid(look, 60, 60)).has(c));
  assert.ok(slime.length > 0);
  const nether = { id: 'app-main', dim: 'nether' };
  assert.deepEqual(sceneryGrid({ ...nether, slimes: true }, 30, 14), sceneryGrid(nether, 30, 14));
});
