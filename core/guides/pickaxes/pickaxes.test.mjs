import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ORES, NETHER_GOLD } from '../mining/ores.mjs';
import { NEWEST_GUIDE_VERSION, inVersion } from '../version.mjs';
import { BLOCKS, NO_PICK, PICKAXE_MILESTONES, PICKS, TIERS, blockById, pickById } from './data.mjs';
import { blocksByTier, blocksIn, canMine, cleanPickaxes, noPickIn, openPickaxes, picksFor, picksIn, secondsToMine, whatItMines } from './plan.mjs';

const ids = (list) => list.map((x) => x.id);

test('los datos están completos y no se repiten', () => {
  for (const list of [PICKS(), [...BLOCKS(), ...NO_PICK()]]) assert.equal(new Set(ids(list)).size, list.length);
  for (const x of [...PICKS(), ...BLOCKS()]) assert.ok(TIERS.includes(x.tier) && x.label, x.id);
  for (const b of BLOCKS()) assert.ok(b.hardness > 0, b.id);
  // Las llaves de los niveles son también las de su pico más sencillo.
  for (const tier of TIERS) assert.equal(pickById(tier).tier, tier);
});

test('pide el mismo pico que la guía de alturas', () => {
  const blockOf = { quartz: 'quartz_ore', ancient_debris: 'ancient_debris', nether_gold: 'nether_gold_ore' };
  for (const ore of [...ORES(), NETHER_GOLD()]) {
    const block = blockById(blockOf[ore.id] ?? `${ore.id}_ore`);
    assert.equal(block?.tier, ore.pick, ore.id);
    assert.equal(block.since, ore.since, ore.id);
  }
});

test('qué saca cada pico', () => {
  const can = (pick, block) => canMine(pickById(pick), blockById(block));
  assert.ok(can('wood', 'coal_ore') && !can('wood', 'iron_ore'));
  assert.ok(can('gold', 'quartz_ore') && !can('gold', 'gold_ore'), 'el de oro es como el de madera');
  assert.ok(can('stone', 'iron_ore') && can('copper', 'lapis_ore') && !can('copper', 'diamond_ore'));
  assert.ok(can('iron', 'diamond_ore') && !can('iron', 'obsidian') && !can('iron', 'ancient_debris'));
  for (const b of BLOCKS()) assert.ok(can('diamond', b.id) && can('netherite', b.id), b.id);
  assert.deepEqual(ids(picksFor(blockById('obsidian'), '26.70')), ['diamond', 'netherite']);
  assert.deepEqual(ids(picksFor(blockById('iron_ore'), '26.70')), ['stone', 'copper', 'iron', 'diamond', 'netherite']);
});

test('los segundos coinciden con la tabla de la wiki para Bedrock', () => {
  const expected = [
    ['wood', 'stone', 1.15], ['stone', 'stone', 0.6], ['copper', 'stone', 0.45], ['iron', 'stone', 0.4], ['diamond', 'stone', 0.3], ['netherite', 'stone', 0.25], ['gold', 'stone', 0.2],
    ['wood', 'deepslate', 2.25], ['stone', 'iron_ore', 1.15], ['iron', 'diamond_ore', 0.75], ['diamond', 'diamond_ore', 0.6],
    ['iron', 'furnace', 0.9], ['diamond', 'furnace', 0.7], ['stone', 'raw_iron_block', 1.9], ['iron', 'emerald_block', 1.25],
    ['diamond', 'obsidian', 6.6], ['netherite', 'obsidian', 5.85], ['diamond', 'ancient_debris', 5.65], ['diamond', 'netherite_block', 9.4],
  ];
  for (const [pick, block, seconds] of expected) assert.equal(secondsToMine(pickById(pick), blockById(block)), seconds, `${pick}, ${block}`);
});

test('cada bloque sale una sola vez en lo que saca y lo que no', () => {
  for (const version of [NEWEST_GUIDE_VERSION, ...PICKAXE_MILESTONES, '1.12']) {
    for (const pick of picksIn(version)) {
      const { own, easier, missing } = whatItMines(pick, version);
      const lost = missing.flatMap((g) => g.blocks);
      assert.deepEqual(ids([...easier, ...own, ...lost]), ids(blocksByTier(version).flatMap((g) => g.blocks)));
      assert.ok([...own, ...easier].every((b) => canMine(pick, b)) && lost.every((b) => !canMine(pick, b)), pick.id);
    }
  }
});

test('cada versión ve solo lo que tiene', () => {
  assert.ok(!ids(picksIn('1.21.90')).includes('copper'));
  assert.ok(ids(picksIn('1.21.100')).includes('copper'), 'con su experimento');
  assert.ok(!ids(picksIn('1.12')).includes('netherite'));
  assert.deepEqual(ids(blocksIn('1.12').filter((b) => b.tier === 'diamond')), ['obsidian']);
  assert.ok(!ids(noPickIn('1.16')).includes('budding_amethyst'));
  for (const v of PICKAXE_MILESTONES) assert.ok([...PICKS(), ...BLOCKS(), ...NO_PICK()].some((x) => x.since === v), `en la ${v} no cambia nada`);
  assert.ok(blocksIn('1.16').every((b) => inVersion(b, '1.16')));
});

test('lo guardado y con lo que se abre', () => {
  assert.deepEqual(cleanPickaxes({ pick: 'gold', extra: 1 }), { pick: 'gold' });
  for (const bad of [null, undefined, 'gold', 7, [], { pick: {} }, { pick: '__proto__' }]) assert.deepEqual(cleanPickaxes(bad), { pick: 'iron' });
  const saved = { pick: 'wood' };
  assert.deepEqual(openPickaxes(saved, { pick: 'copper' }), { pick: 'copper' });
  assert.deepEqual(openPickaxes(saved, { block: 'obsidian' }), { pick: 'diamond' });
  assert.deepEqual(openPickaxes(saved, { block: 'nada' }), saved);
  assert.deepEqual(openPickaxes(saved, undefined), saved);
});
