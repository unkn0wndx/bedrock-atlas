import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BIOMES } from '../../../map/biomes.mjs';
import { STRUCTURE_TYPES } from '../../../map/structure-types.mjs';
import { EXPERIMENT_BIOMES, IGLOO, VILLAGE } from '../../../../../core/guides/villagers/how-to.mjs';
import { ITEMS } from '../../../../../core/guides/villagers/items.mjs';
import { JOBS, WANDERING_TRADER } from '../../../../../core/guides/villagers/jobs.mjs';
import { GOALS } from '../../../../../core/guides/villagers/search.mjs';
import { ITEM_ICONS, JOB_ICONS } from './icons.mjs';

test('cada objeto, meta y bloque de trabajo tiene su dibujo', () => {
  for (const [id, item] of Object.entries(ITEMS())) assert.ok(Object.hasOwn(ITEM_ICONS(), item.icon), `${id}: ${item.icon}`);
  for (const g of GOALS()) assert.ok(Object.hasOwn(ITEM_ICONS(), g.icon), g.id);
  for (const j of JOBS()) assert.ok(Object.hasOwn(JOB_ICONS, j.block.id), j.id);
  assert.ok(Object.hasOwn(JOB_ICONS, WANDERING_TRADER().id));
});

test('lo que se busca en el mapa existe en el motor y en la superficie', () => {
  for (const place of [VILLAGE, IGLOO]) assert.ok(Object.hasOwn(STRUCTURE_TYPES(), place.id) && place.dim === 'overworld', place.id);
  for (const place of EXPERIMENT_BIOMES) assert.equal(BIOMES()[place.id]?.dim, place.dim, place.id);
});
