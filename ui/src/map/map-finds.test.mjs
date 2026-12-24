import assert from 'node:assert/strict';
import { test } from 'node:test';
import { INTENT_TYPES } from './map-intent.mjs';
import { findBiomes, findCommands } from './map-finds.mjs';

const ids = (list) => list.map((r) => r.id);

test('un bioma se busca por su nombre, en la dimensión donde está', () => {
  const [cherry] = findBiomes('cerezo', { dim: 'nether', genVersion: '1.21.60' });
  assert.deepEqual([cherry.id, cherry.dim], ['cherry_grove', 'overworld']);
  assert.deepEqual(cherry.intent, { type: 'tool', tool: 'nearest', dim: 'overworld', target: { kind: 'biome', id: 'cherry_grove' } });
  assert.deepEqual(findBiomes('cerezo', { dim: 'overworld', genVersion: '1.16' }), [], 'esa generación no lo tiene');
  assert.deepEqual(findBiomes('ce', { dim: 'overworld', genVersion: '1.21.60' }), [], 'muy corto');
});

test('las herramientas, el spawn y los slimes se abren por su nombre', () => {
  assert.deepEqual(ids(findCommands('mori')), ['death']);
  assert.deepEqual(ids(findCommands('spawn')), ['spawn']);
  assert.deepEqual(ids(findCommands('slime')).sort(), ['slime', 'slime-chunks']);
  assert.deepEqual(ids(findCommands('medir')), ['measure']);
  for (const text of ['mori', 'spawn', 'slime', 'medir']) for (const c of findCommands(text)) assert.ok(INTENT_TYPES.includes(c.intent.type), c.id);
});

test('por otras palabras solo si se pide', () => {
  assert.deepEqual(findCommands('casa'), []);
  assert.deepEqual(ids(findCommands('limo', { byWords: true })).sort(), ['slime', 'slime-chunks']);
});
