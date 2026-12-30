import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FARMS } from '../../../../../core/guides/farms/data.mjs';
import { PLANS } from '../../../../../core/guides/farms/plans.mjs';
import { BIOMES } from '../../../map/biomes.mjs';
import { WANTS } from '../../../map/inside.mjs';
import { STRUCTURE_TYPES } from '../../../map/structure-types.mjs';
import { toolDef } from '../../../map/map-tools.mjs';
import { TILE, planGrid } from './plan-image.mjs';

test('cada plano se dibuja completo: sin huecos más que afuera', () => {
  for (const [farm, plans] of Object.entries(PLANS())) {
    for (const { id, rows } of plans) {
      const grid = planGrid(rows);
      assert.equal(grid.length, rows.length * TILE, `${farm} ${id}`);
      rows.forEach((row, y) => [...row].forEach((c, x) => {
        const cell = grid.slice(y * TILE, (y + 1) * TILE).flatMap((line) => line.slice(x * TILE, (x + 1) * TILE));
        assert.equal(cell.length, TILE * TILE);
        assert.equal(cell.every((color) => /^#[0-9A-F]{6}$/i.test(color ?? '')), c !== ' ', `${farm} ${id}: "${c}" en ${x},${y}`);
      }));
    }
  }
});

test('lo que manda a buscar existe en el mapa', () => {
  for (const f of FARMS()) {
    for (const p of f.places) {
      assert.ok(p.kind === 'biome' ? BIOMES()[p.id] : STRUCTURE_TYPES()[p.id], p.id);
      if (p.want) assert.equal(WANTS()[p.want]?.type, p.id);
    }
    if (f.tool) assert.ok(toolDef(f.tool), f.tool);
  }
});
