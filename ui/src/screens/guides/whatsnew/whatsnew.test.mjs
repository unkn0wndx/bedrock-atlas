import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NEW_THINGS } from '../../../../../core/guides/whatsnew/updates.mjs';
import { BIOMES } from '../../../map/biomes.mjs';
import { targetLabel } from '../../../map/nearest-tool.mjs';

test('cada bioma de la lista es del mapa, y se puede buscar desde la generación que dice', () => {
  for (const item of NEW_THINGS) assert.ok(targetLabel(item), item.id);
  for (const { id, dim, gen } of NEW_THINGS.filter((n) => n.kind === 'biome')) {
    assert.deepEqual([BIOMES()[id]?.dim, BIOMES()[id]?.since], [dim, gen], id);
  }
});
