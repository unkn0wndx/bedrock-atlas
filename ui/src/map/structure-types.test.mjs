import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadEngine } from '../../../engine/index.mjs';
import { LAYER_GROUPS, STRUCTURE_TYPES, groupOf, typeInfo } from './structure-types.mjs';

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
});

test('solo las capas de minas y de poco confiables arrancan apagadas', () => {
  const off = LAYER_GROUPS.filter((g) => !g.defaultOn).map((g) => g.id);
  assert.deepEqual(off, ['numerous', 'unreliable']);
  const unreliable = LAYER_GROUPS.find((g) => g.unreliable);
  assert.deepEqual([...unreliable.types].sort(), ['amethyst_geode', 'lavalake', 'ravine']);
  assert.equal(groupOf('mineshaft').id, groupOf('buried_treasure').id);
});

test('las capas numerosas se dejan de pedir antes al alejarse', () => {
  assert.ok(groupOf('mineshaft').maxBpp < groupOf('village').maxBpp);
  assert.ok(groupOf('ravine').maxBpp <= groupOf('mineshaft').maxBpp);
});
