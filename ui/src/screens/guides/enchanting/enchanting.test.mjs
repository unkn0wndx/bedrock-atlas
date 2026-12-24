import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DIM, loadEngine } from '../../../../../engine/index.mjs';
import { BOOK_CHESTS, BOOK_SOURCES, ITEMS } from '../../../../../core/guides/enchanting/data.mjs';
import { STRUCTURE_TYPES } from '../../../map/structure-types.mjs';
import { anvilPlan } from '../../../../../core/guides/enchanting/plan.mjs';
import { ITEM_ICONS } from './icons.mjs';
import { enchantNames, levels, planSummary, resultText, stepText, waysText } from './text.js';

test('cada objeto tiene su ícono', () => {
  assert.deepEqual(Object.keys(ITEM_ICONS()).sort(), Object.keys(ITEMS()).sort());
});

test('los lugares que se buscan en el mapa existen en esa dimensión', async () => {
  const engine = await loadEngine();
  const here = {};
  for (const [name, dim] of Object.entries(DIM)) {
    const world = engine.world({ version: '26.60', seed: '1', dim });
    here[name] = world.structureTypesHere();
    world.dispose();
  }
  for (const place of [...BOOK_CHESTS, ...Object.values(BOOK_SOURCES()).flatMap((s) => s.places)]) {
    assert.equal(place.kind, 'structure');
    assert.ok(STRUCTURE_TYPES()[place.id], place.id);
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
  assert.equal(enchantNames([['sharpness', 5]]), 'Filo V');
  assert.equal(enchantNames([['mending', 1], ['unbreaking', 3]]), 'Reparación e Irrompible III');
  assert.equal(enchantNames([['sharpness', 5], ['looting', 3], ['mending', 1]]), 'Filo V, Saqueo III y Reparación');
  assert.equal(levels(1), '1 nivel');
  assert.equal(levels(12), '12 niveles');
});

test('si sale demasiado caro, solo se ofrece lo que aplica', () => {
  assert.equal(waysText({ used: true, made: true, drop: true }), 'Empieza con un objeto nuevo, usa libros que no hayas juntado o quita algo:');
  assert.equal(waysText({ used: true, made: false, drop: false }), 'Empieza con un objeto nuevo.');
  assert.equal(waysText({ used: false, made: false, drop: true }), 'Quita algo:');
  assert.equal(waysText({ used: false, made: false, drop: false }), '');
});

test('el resumen que sigue a la vista dice cuánto cuesta, o que no se puede', () => {
  assert.equal(planSummary({ possible: true, steps: [{}], total: 1 }), 'En el yunque: 1 paso, 1 nivel');
  assert.equal(planSummary({ possible: true, steps: [{}, {}], total: 12 }), 'En el yunque: 2 pasos, 12 niveles');
  assert.equal(planSummary({ possible: false, steps: [], total: 0 }), 'Es demasiado caro para el yunque');
});
