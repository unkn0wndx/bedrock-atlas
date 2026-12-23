import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DIM, loadEngine } from '../../../../../engine/index.mjs';
import { BOOK_CHESTS, BOOK_SOURCES, ITEMS } from '../../../../../core/guides/enchanting/data.mjs';
import { STRUCTURE_TYPES } from '../../../map/structure-types.mjs';
import { anvilPlan } from '../../../../../core/guides/enchanting/plan.mjs';
import { ITEM_ICONS } from './icons.mjs';
import { joinOr, levels, resultText, stepText } from './text.js';

test('cada objeto tiene su ícono', () => {
  assert.deepEqual(Object.keys(ITEM_ICONS).sort(), Object.keys(ITEMS).sort());
});

test('los lugares que se buscan en el mapa existen en esa dimensión', async () => {
  const engine = await loadEngine();
  const here = {};
  for (const [name, dim] of Object.entries(DIM)) {
    const world = engine.world({ version: '26.60', seed: '1', dim });
    here[name] = world.structureTypesHere();
    world.dispose();
  }
  for (const place of [...BOOK_CHESTS, ...Object.values(BOOK_SOURCES).flatMap((s) => s.places)]) {
    assert.equal(place.kind, 'structure');
    assert.ok(STRUCTURE_TYPES[place.id], place.id);
    assert.ok(here[place.dim].includes(place.id), `${place.id} en ${place.dim}`);
  }
});

test('los pasos se leen bien', () => {
  const texts = (picks, item) => anvilPlan(picks).steps.map((s) => stepText(s, item));
  assert.deepEqual(texts({ mending: 1 }, 'elytra'), ['Une la elytra con el libro de Reparación']);
  assert.deepEqual(texts({ density: 5, unbreaking: 3, mending: 1 }, 'mace'), [
    'Une la maza con el libro de Densidad V',
    'Une el libro de Irrompible III con el libro de Reparación',
    'Une la maza con el libro del paso 2',
  ]);
  assert.deepEqual(texts({ wind_burst: 3 }, 'mace'), [
    'Une la maza con el libro de Ráfaga de viento I',
    'Une la maza con otro libro de Ráfaga de viento I',
    'Une dos libros de Ráfaga de viento I',
    'Une la maza con el libro del paso 3',
  ]);
  assert.deepEqual(anvilPlan({ wind_burst: 3 }).steps.map(resultText), [
    null,
    'Ráfaga de viento sube a nivel II.',
    'Queda un libro con Ráfaga de viento II.',
    'Ráfaga de viento sube a nivel III.',
  ]);
  assert.equal(joinOr(['a']), 'a');
  assert.equal(joinOr(['a', 'b', 'c']), 'a, b o c');
  assert.equal(levels(1), '1 nivel');
  assert.equal(levels(12), '12 niveles');
});
