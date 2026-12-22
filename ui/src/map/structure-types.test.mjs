import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DIM, loadEngine } from '../../../engine/index.mjs';
import { LAYER_GROUPS, STRUCTURE_TYPES, activeTypes, defaultLayers, groupOf, groupsForTypes, typeInfo } from './structure-types.mjs';

const engine = await loadEngine();

test('cada tipo del motor tiene nombre en español, ícono y una sola capa', () => {
  for (const { name } of engine.structureTypes) {
    assert.ok(STRUCTURE_TYPES[name], `falta el nombre de "${name}"`);
    assert.match(STRUCTURE_TYPES[name].glyph, /^M/);
    const groups = LAYER_GROUPS.filter((g) => g.types.includes(name));
    assert.equal(groups.length, 1, `"${name}" debe estar en una sola capa`);
  }
});

test('un tipo nuevo del motor sale con ícono genérico en "Otras estructuras"', () => {
  assert.equal(typeInfo('cueva_de_hielo').label, 'cueva_de_hielo');
  assert.equal(groupOf('cueva_de_hielo').id, 'other');
  const groups = groupsForTypes(['village', 'cueva_de_hielo']);
  assert.deepEqual(groups.find((g) => g.id === 'other').types, ['cueva_de_hielo']);
});

test('geodas, lagos de lava y barrancos van apagados salvo que el ajuste los pida', () => {
  const unreliable = LAYER_GROUPS.find((g) => g.unreliable);
  assert.deepEqual([...unreliable.types].sort(), ['amethyst_geode', 'lavalake', 'ravine']);
  assert.equal(defaultLayers({ showUnreliable: false }).unreliable, false);
  assert.equal(defaultLayers(undefined).unreliable, false);
  assert.equal(defaultLayers({ showUnreliable: true }).unreliable, true);
});

test('minas y tesoros enterrados van apagados por defecto en su propia capa', () => {
  const layers = defaultLayers({});
  assert.equal(groupOf('mineshaft').id, groupOf('buried_treasure').id);
  assert.equal(layers[groupOf('mineshaft').id], false);
  assert.equal(layers.villages, true);
  assert.equal(layers.markers, true);
});

test('cada dimensión muestra solo las capas que tienen algo', () => {
  for (const [dimName, dim] of Object.entries(DIM)) {
    const w = engine.world({ version: '1.21.60', seed: '4242', dim });
    try {
      const here = w.structureTypesHere();
      const groups = groupsForTypes(here);
      const covered = groups.flatMap((g) => g.types).sort();
      assert.deepEqual(covered, [...here].sort(), `capas de ${dimName}`);
      if (dimName === 'nether') assert.deepEqual(groups.map((g) => g.id).sort(), ['nether', 'portals']);
    } finally {
      w.dispose();
    }
  }
});

test('alejado de más, una capa deja de pedir predicciones pero sigue mostrando tus marcas', () => {
  const groups = groupsForTypes(['village', 'mineshaft']);
  const layers = { ...defaultLayers({}), numerous: true };
  const near = activeTypes(groups, layers, 1);
  assert.deepEqual([...near.predicted].sort(), ['mineshaft', 'village']);
  assert.equal(near.tooFar, false);
  const far = activeTypes(groups, layers, 4);
  assert.deepEqual([...far.predicted], ['village']);
  assert.ok(far.marked.has('mineshaft'));
  assert.equal(far.tooFar, true);
  const off = activeTypes(groups, { ...layers, villages: false }, 1);
  assert.equal(off.predicted.has('village'), false);
  assert.equal(off.marked.has('village'), false);
});
