import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DIM, loadEngine } from '../../../engine/index.mjs';
import { LAYER_GROUPS, STRUCTURE_TYPES, UNLISTED_TYPES, groupOf, isListedType, typeInfo } from './structure-types.mjs';

const engine = await loadEngine();

test('cada tipo del motor tiene nombre en español, ícono y una sola capa', () => {
  for (const { name } of engine.structureTypes) {
    assert.ok(STRUCTURE_TYPES()[name], `falta el nombre de "${name}"`);
    assert.match(STRUCTURE_TYPES()[name].glyph, /^M/);
    const groups = LAYER_GROUPS().filter((g) => g.types.includes(name));
    assert.equal(groups.length, 1, `"${name}" debe estar en una sola capa`);
  }
});

test('un tipo nuevo del motor sale con ícono genérico en "Otras estructuras"', () => {
  assert.equal(typeInfo('cueva_de_hielo').label, 'cueva_de_hielo');
  assert.equal(groupOf('cueva_de_hielo').id, 'other');
});

test('solo las capas de minas y de poco confiables arrancan apagadas', () => {
  const off = LAYER_GROUPS().filter((g) => !g.defaultOn).map((g) => g.id);
  assert.deepEqual(off, ['numerous', 'unreliable']);
  const unreliable = LAYER_GROUPS().find((g) => g.unreliable);
  assert.deepEqual([...unreliable.types].sort(), ['amethyst_geode', 'lavalake', 'ravine']);
  assert.equal(groupOf('mineshaft').id, groupOf('buried_treasure').id);
});

test('las capas numerosas se dejan de pedir antes al alejarse', () => {
  assert.ok(groupOf('mineshaft').maxBpp < groupOf('village').maxBpp);
  assert.ok(groupOf('ravine').maxBpp <= groupOf('mineshaft').maxBpp);
});

test('los tipos escondidos son los que el motor nombra pero no calcula', () => {
  assert.deepEqual([...UNLISTED_TYPES], ['dungeon', 'end_gateway']);
  const area = { x0: -4096, z0: -4096, x1: 4096, z1: 4096 };
  for (const [type, dim] of [['dungeon', DIM.overworld], ['end_gateway', DIM.end]]) {
    const w = engine.world({ version: '1.21.60', seed: '4242', dim });
    try {
      assert.ok(w.structureTypesHere().includes(type), `${type} está en la lista del motor`);
      assert.equal(w.structures(type, area).length, 0, `el motor ya calcula "${type}": quítalo de UNLISTED_TYPES`);
    } finally {
      w.dispose();
    }
    assert.equal(isListedType(type), false);
    assert.notEqual(typeInfo(type).label, type, 'conserva su nombre para las marcas que ya existan');
  }
  assert.equal(isListedType('village'), true);
  assert.equal(isListedType('cueva_de_hielo'), true, 'un tipo nuevo del motor sí se ofrece');
});
