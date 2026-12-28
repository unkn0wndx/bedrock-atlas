import assert from 'node:assert/strict';
import { test } from 'node:test';
import { useLanguage } from '../../../core/i18n/index.mjs';
import { INTENT_TYPES } from './map-intent.mjs';
import { findBiomes, findCommands, findInside } from './map-finds.mjs';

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
  assert.deepEqual(findCommands('agregar estructura').map((c) => [c.id, c.intent]), [['structure', { type: 'structure' }]]);
  assert.deepEqual(ids(findCommands('slime')).sort(), ['slime', 'slime-chunks']);
  assert.deepEqual(ids(findCommands('medir')), ['measure']);
  for (const text of ['mori', 'spawn', 'slime', 'medir']) for (const c of findCommands(text)) assert.ok(INTENT_TYPES.includes(c.intent.type), c.id);
});

test('por otras palabras solo si se pide', () => {
  assert.deepEqual(findCommands('casa'), []);
  assert.deepEqual(ids(findCommands('limo', { byWords: true })).sort(), ['slime', 'slime-chunks']);
});

test('una estructura se busca por lo que tiene adentro', () => {
  const wants = (text, gen = '1.21.60') => findInside(text, gen).map((w) => w.want);
  assert.deepEqual(wants('elytra'), ['ship']);
  assert.deepEqual(wants('barco'), ['ship']);
  assert.deepEqual(wants('herrero'), ['weaponsmith']);
  assert.equal(wants('bastión del tesoro')[0], 'treasure');
  assert.deepEqual(wants('iglú con sótano'), ['basement']);
  assert.deepEqual(wants('aldea'), [], 'quien escribe solo el tipo busca cualquiera');
  assert.deepEqual(wants('elytra', '1.17'), [], 'ahí no se sabe');
  const [ship] = findInside('elytra', '1.21.60');
  assert.deepEqual(ship.intent, { type: 'tool', tool: 'nearest', dim: 'end', target: { kind: 'structure', id: 'end_city', want: 'ship' } });
});

test('también en los otros idiomas', async () => {
  const cases = {
    en: { elytra: 'ship', ship: 'ship', blacksmith: 'weaponsmith', 'treasure bastion': 'treasure', 'zombie village': 'zombie' },
    'pt-BR': { élitros: 'ship', navio: 'ship', barco: 'ship', ferreiro: 'weaponsmith', 'bastião do tesouro': 'treasure' },
    fr: { élytres: 'ship', navire: 'ship', bateau: 'ship', forgeron: 'weaponsmith', 'bastion au trésor': 'treasure' },
  };
  try {
    for (const [language, words] of Object.entries(cases)) {
      await useLanguage(language);
      for (const [text, want] of Object.entries(words)) assert.equal(findInside(text, '1.21.60')[0]?.want, want, `${language}: ${text}`);
    }
  } finally {
    await useLanguage('es');
  }
});
