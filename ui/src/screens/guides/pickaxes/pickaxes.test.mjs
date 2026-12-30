import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BLOCKS, PICKAXE_MILESTONES, TIERS, pickById } from '../../../../../core/guides/pickaxes/data.mjs';
import { blocksIn, picksIn } from '../../../../../core/guides/pickaxes/plan.mjs';
import { NEEDS, TIER_TITLES, blockAnswer, nextPick, secondsText } from './pickaxes-text.mjs';

test('cada nivel tiene sus textos', () => {
  for (const tier of TIERS) assert.ok(TIER_TITLES()[tier], tier);
  for (const tier of TIERS.slice(1)) assert.ok(NEEDS()[tier], tier);
});

test('con qué pico sale un bloque', () => {
  assert.deepEqual(blockAnswer('obsidian', '26.70'), {
    text: 'Obsidiana: solo con el de diamante o el de Netherita.',
    fastest: 'El más rápido: Pico de Netherita, en 5.85 segundos.',
  });
  assert.deepEqual(blockAnswer('obsidian', '1.12'), { text: 'Obsidiana: solo con el de diamante.', fastest: null }, 'antes de la Netherita');
  assert.match(blockAnswer('coal_ore', '26.70').fastest, /Pico de oro/);
  assert.match(blockAnswer('iron_ore', '26.70').text, /de piedra o uno mejor/);
  assert.equal(blockAnswer('ancient_debris', '1.12'), null, 'todavía no existe');
  assert.equal(blockAnswer('nada', '26.70'), null);
  for (const version of ['26.70', ...PICKAXE_MILESTONES, '1.12']) for (const b of blocksIn(version)) assert.ok(blockAnswer(b.id, version).text.startsWith(b.label), b.id);
  assert.equal(BLOCKS().length, blocksIn('26.70').length);
});

test('el pico que sigue es el que saca algo más', () => {
  const next = (id, version = '26.70') => nextPick(pickById(id), version)?.id ?? null;
  assert.deepEqual(picksIn('26.70').map((p) => next(p.id)), ['stone', 'iron', 'iron', 'stone', 'diamond', null, null]);
});

test('los segundos, sin ceros de más', () => {
  assert.deepEqual([0.4, 1.15, 0.05, 5].map(secondsText), ['0.4', '1.15', '0.05', '5']);
});
