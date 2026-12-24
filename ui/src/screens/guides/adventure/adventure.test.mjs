import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DIM, loadEngine } from '../../../../../engine/index.mjs';
import { ITEMS } from '../../../../../core/guides/adventure/items.mjs';
import { tripPlan } from '../../../../../core/guides/adventure/plan.mjs';
import { TRIPS } from '../../../../../core/guides/adventure/trips.mjs';
import { BIOMES } from '../../../map/biomes.mjs';
import { WANTS } from '../../../map/inside.mjs';
import { STRUCTURE_TYPES, isListedType } from '../../../map/structure-types.mjs';
import { ITEM_ICONS, TRIP_ICONS } from './icons.mjs';
import { linkText, partyNote } from './text.js';
import { perLanguage } from '../../../../../core/i18n/index.mjs';

const places = perLanguage(() => TRIPS().flatMap((t) => t.stages.flatMap((s) => [...(s.places ?? []), ...s.pack.flatMap((p) => p.places ?? [])].map((p) => ({ ...p, trip: t.id })))));

test('cada lugar existe en el motor y en esa dimensión', async () => {
  const engine = await loadEngine();
  const here = {};
  for (const dim of Object.keys(DIM)) here[dim] = engine.world({ version: engine.versionForGame('26.60').name, seed: '0', dim: DIM[dim] }).structureTypesHere();
  assert.ok(places().length > 10);
  for (const p of places()) {
    if (p.kind === 'biome') {
      assert.equal(BIOMES()[p.id]?.dim, p.dim, `${p.trip}: ${p.id}`);
    } else {
      assert.ok(STRUCTURE_TYPES()[p.id] && isListedType(p.id), `${p.trip}: ${p.id}`);
      assert.ok(here[p.dim].includes(p.id), `${p.trip}: ${p.id} no está en ${p.dim}`);
      if (p.want) assert.equal(WANTS()[p.want]?.type, p.id, `${p.trip}: ${p.want}`);
    }
  }
});

test('todos los destinos y todas las cosas de la lista tienen su dibujo', () => {
  assert.deepEqual(Object.keys(TRIP_ICONS).sort(), TRIPS().map((t) => t.id).sort());
  assert.deepEqual(Object.keys(ITEM_ICONS).sort(), Object.keys(ITEMS()).sort());
});

test('cada enlace a otra guía dice qué abre', () => {
  for (const { link, label } of Object.values(ITEMS())) {
    if (!link) continue;
    const { text, name } = linkText(link, label);
    assert.doesNotMatch(`${text} ${name}`, /undefined/, label);
    assert.ok(name.includes(label));
  }
});

test('si van varios, dice qué cambia, o que no cambia nada', () => {
  const note = (id, party) => {
    const plan = tripPlan(id, '26.70', party);
    return partyNote(plan, plan.stages[0], party);
  };
  assert.equal(note('end', 'solo'), null);
  assert.match(note('end', 'team'), /ojos/);
  assert.match(note('nether', 'team'), /para todos/);
  assert.match(note('mansion', 'team'), /lo mismo/);
});
