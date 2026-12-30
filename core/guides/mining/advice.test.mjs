import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inVersion } from '../version.mjs';
import { biomeText, cleanMining, dropText, enchantText, flatLand, fortuneWorks, miningSteps, pickNote, pickText, picksForOre, rangeText, startForAll, startHeight, whyText, yText } from './advice.mjs';
import { aboveLava, amountAt, bestHeights, shareAt } from './distribution.mjs';
import { MINING_MILESTONES, ORES, ORE_BIOMES, oreById } from './ores.mjs';

const VERSIONS = [null, '26.70', ...MINING_MILESTONES, '1.12'];
const plain = (text) => text.replaceAll('\u00a0', ' ');

test('cada mineral tiene sus textos en todas las versiones donde existe', () => {
  for (const version of VERSIONS) {
    for (const ore of ORES().filter((o) => inVersion(o, version))) {
      const where = `${ore.id} en ${version}`;
      for (const text of [whyText(ore, version), pickText(ore, version), dropText(ore, version), enchantText(ore, version)]) assert.ok(text, where);
      const steps = miningSteps(ore, version);
      assert.ok(steps.length >= 2 && steps.length <= 4, where);
      assert.ok(steps.every((s) => s.length <= 170), where);
    }
  }
});

test('las alturas escritas a mano son las que da la función', () => {
  const says = (id, version) => plain(whyText(oreById(id), version));
  for (const [id, version] of [['coal', '26.70'], ['copper', '26.70'], ['iron', '26.70'], ['gold', '26.70'], ['lapis', '26.70'], ['lapis', '1.16'], ['diamond', '1.16'], ['redstone', '1.16']]) {
    const { main, others } = bestHeights(oreById(id), version);
    assert.match(says(id, version), new RegExp(`Y ${main.y}(?!\\d)`), `${id} en ${version}`);
    if (id === 'coal') assert.match(says(id, version), new RegExp(`Y ${others[0].y}(?!\\d)`));
    if (id === 'gold') assert.match(says(id, version), new RegExp(`Y ${others[0].y}(?!\\d)`));
  }
  // Los límites de los que salían parejos antes de la 1.18.
  for (const id of ['coal', 'copper', 'iron', 'gold', 'lapis', 'emerald']) {
    const y = Number(/(?:hasta|arriba de) Y (\d+)/.exec(says(id, '1.17'))[1]);
    const ore = oreById(id);
    assert.ok(amountAt(ore, y, '1.17') > 0 && amountAt(ore, y + 1, '1.17') === 0, id);
  }
  assert.equal(shareAt(oreById('ancient_debris'), 8, '26.70'), 1);
  assert.equal(shareAt(oreById('ancient_debris'), 23, '26.70'), 1);
  assert.ok(shareAt(oreById('ancient_debris'), 24, '26.70') < 0.25);
});

test('el oro en las tierras baldías se explica aparte', () => {
  const gold = oreById('gold');
  assert.notEqual(whyText(gold, '26.70', 'badlands'), whyText(gold, '26.70'));
  assert.match(plain(whyText(gold, '1.16', 'badlands')), /Y 32 a 79/);
  assert.equal(whyText(oreById('copper'), '26.70', 'dripstone'), whyText(oreById('copper'), '26.70'), 'ahí la altura es la misma');
  assert.match(biomeText(gold, '1.16'), /tierras baldías/);
  assert.equal(biomeText(oreById('copper'), '1.17'), null, 'las cuevas de espeleotemas llegaron en la 1.18');
  for (const id of Object.keys(ORE_BIOMES)) assert.ok(biomeText(oreById(id), '26.70'), id);
});

test('Fortuna, picos y lo que suelta cambian con la versión', () => {
  assert.equal(fortuneWorks(oreById('iron'), '1.16'), false);
  assert.equal(fortuneWorks(oreById('iron'), '1.17'), true);
  assert.equal(fortuneWorks(oreById('ancient_debris'), '26.70'), false);
  assert.match(pickText(oreById('diamond'), '1.15'), /hierro o de diamante/);
  assert.match(pickText(oreById('ancient_debris'), '1.16'), /Netherita/);
  assert.match(pickText(oreById('iron'), '26.70'), /de cobre/);
  assert.doesNotMatch(pickText(oreById('iron'), '1.21.90'), /cobre/, 'todavía no había pico de cobre');
  assert.match(dropText(oreById('lapis'), '1.20.50'), /4 a 8/);
  assert.match(dropText(oreById('lapis'), '1.20.60'), /4 a 9/);
  assert.match(dropText(oreById('copper'), '1.17'), /2 a 3/);
});

test('todos los picos que sirven, no solo el más sencillo', () => {
  const picks = (id, version = '26.70') => picksForOre(oreById(id), version).map((p) => p.id);
  assert.deepEqual(picks('coal'), ['wood', 'stone', 'copper', 'gold', 'iron', 'diamond', 'netherite']);
  assert.deepEqual(picks('iron'), ['stone', 'copper', 'iron', 'diamond', 'netherite'], 'el de oro no');
  assert.deepEqual(picks('diamond'), ['iron', 'diamond', 'netherite']);
  assert.deepEqual(picks('ancient_debris'), ['diamond', 'netherite']);
  assert.deepEqual(picks('iron', '1.12'), ['stone', 'iron', 'diamond'], 'antes del cobre y la Netherita');
  for (const version of VERSIONS) for (const ore of ORES().filter((o) => inVersion(o, version))) assert.equal(picks(ore.id, version)[0], ore.pick, `${ore.id} en ${version}`);
  assert.match(pickNote('26.70'), /cobre/);
  assert.doesNotMatch(pickNote('1.21.90'), /cobre/);
});

test('con dónde empieza el dibujo: si sale parejo, donde además haya otros', () => {
  assert.equal(startHeight(oreById('iron'), '1.16'), 11);
  assert.equal(startHeight(oreById('iron'), '26.70'), 16);
  assert.equal(startHeight(oreById('quartz'), '26.70'), 15);
  assert.notEqual(startHeight(oreById('quartz'), '1.15'), 15, 'todavía no había escombros');
  assert.equal(startHeight(oreById('gold'), '1.16', 'badlands'), bestHeights(oreById('gold'), '1.16', 'badlands').main.y);
});

test('los pasos mandan arriba de la lava', () => {
  const first = (id, version) => plain(miningSteps(oreById(id), version)[0]);
  assert.match(first('diamond', '26.70'), /hasta Y -54.*De Y -55 para abajo/);
  assert.equal(aboveLava(oreById('diamond'), '26.70').y, -54);
  assert.match(first('diamond', '1.16'), /hasta Y 11.*De Y 10 para abajo/);
  assert.match(first('iron', '26.70'), /hasta Y 16/);
  assert.match(first('gold', '26.70'), /hasta Y -16/);
});

test('sin cerros cerca: solo si la mejor altura los pide', () => {
  const coal = flatLand(oreById('coal'), '26.70');
  assert.equal(coal.y, 62);
  assert.ok(coal.share > 0.5 && coal.share < 0.8);
  assert.equal(flatLand(oreById('iron'), '26.70'), null);
  assert.equal(flatLand(oreById('emerald'), '26.70'), null, 'las esmeraldas no salen en terreno plano');
  assert.equal(flatLand(oreById('coal'), '1.16'), null);
});

test('cómo se escriben las alturas', () => {
  assert.equal(plain(yText(-59)), 'Y -59');
  assert.equal(plain(rangeText({ from: 10, to: 117 })), 'Y 10 a 117');
  assert.equal(plain(rangeText({ from: 16, to: 16 })), 'Y 16');
});

test('lo guardado dañado o viejo vuelve al diamante', () => {
  assert.deepEqual(cleanMining({ ore: 'iron', extra: 1 }), { ore: 'iron' });
  assert.deepEqual(cleanMining({ ore: 'all' }), { ore: 'all' }, 'todos juntos');
  for (const bad of [null, undefined, 'iron', 7, [], { ore: 'nether_gold' }, { ore: {} }, { ore: '__proto__' }]) assert.deepEqual(cleanMining(bad), { ore: 'diamond' });
});

test('con dónde empieza el dibujo de todos: diamantes sin lava, o escombros ancestrales', () => {
  assert.deepEqual(['26.70', '1.18', '1.17', '1.12'].map((v) => startForAll('overworld', v)), [-54, -54, 11, 11]);
  assert.deepEqual(['26.70', '1.16'].map((v) => startForAll('nether', v)), [15, 15]);
  assert.ok(startForAll('nether', '1.12') > 10, 'sin escombros, donde hay cuarzo');
});
