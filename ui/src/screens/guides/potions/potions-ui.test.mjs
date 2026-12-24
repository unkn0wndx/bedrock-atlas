import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DIM, loadEngine } from '../../../../../engine/index.mjs';
import { BASES, EFFECTS, FORMS, INGREDIENTS, INGREDIENT_IDS } from '../../../../../core/guides/potions/index.mjs';
import { BIOMES } from '../../../map/biomes.mjs';
import { STRUCTURE_TYPES, isListedType } from '../../../map/structure-types.mjs';
import { ITEM_ICONS, bottleIcon } from './icons.mjs';

test('cada lugar que se manda a buscar existe en el mapa y en esa dimensión', async () => {
  const engine = await loadEngine();
  const here = Object.fromEntries(
    Object.entries(DIM).map(([dim, id]) => {
      const w = engine.world({ version: '26.60', seed: '4242', dim: id });
      try {
        return [dim, w.structureTypesHere()];
      } finally {
        w.dispose();
      }
    }),
  );
  for (const [id, { places = [] }] of Object.entries(INGREDIENTS())) {
    for (const p of places) {
      const where = `${id}: ${p.id}`;
      if (p.kind === 'biome') {
        assert.equal(BIOMES()[p.id]?.dim, p.dim, where);
      } else {
        assert.ok(STRUCTURE_TYPES()[p.id] && isListedType(p.id), where);
        assert.ok(here[p.dim].includes(p.id), where);
      }
    }
  }
});

test('todo tiene dibujo', () => {
  for (const id of [...INGREDIENT_IDS(), 'brewing_stand', 'glass_bottle', 'water']) assert.ok(ITEM_ICONS[id], id);
  for (const id of [...Object.keys(BASES()), ...EFFECTS().map((e) => e.id)]) for (const form of FORMS) assert.ok(bottleIcon(id, form), `${form} ${id}`);
});

test('dos efectos no comparten dibujo', () => {
  const seen = new Set(EFFECTS().map((e) => JSON.stringify(bottleIcon(e.id))));
  assert.equal(seen.size, EFFECTS().length);
});
