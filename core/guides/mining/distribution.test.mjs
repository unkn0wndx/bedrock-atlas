import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aboveLava, allColumns, amountAt, bestHeights, chanceAt, columnRows, hasOldHeights, levelOf, levelRanges, oreRanges, oresAt, oresIn, peaks, shareAt, worldShape } from './distribution.mjs';
import { MINING_MILESTONES, NETHER_GOLD, ORES, ORE_BIOMES, oreById } from './ores.mjs';

const VERSIONS = ['26.70', ...MINING_MILESTONES, '1.12'];
const heights = (dim, version) => {
  const { rockFrom, rockTo } = worldShape(dim, version);
  return Array.from({ length: rockTo - rockFrom + 1 }, (_, i) => rockFrom + i);
};
/** Todas las combinaciones de mineral, versión y bioma que se pueden ver. */
function* cases() {
  for (const version of VERSIONS) {
    for (const ore of [...ORES(), NETHER_GOLD()]) {
      for (const biome of new Set([ore.home ?? null, ORE_BIOMES[ore.id]?.biome ?? null])) {
        if (!ore.home || biome) yield { ore, version, biome, where: `${ore.id} en ${version}${biome ? ` (${biome})` : ''}` };
      }
    }
  }
}

test('cada tanda reparte todos sus intentos entre sus alturas', () => {
  for (const { batches, id } of [...ORES(), NETHER_GOLD()]) {
    for (const b of batches) {
      let sum = 0;
      for (let y = b.min - 5; y <= b.max + 5; y++) sum += chanceAt(b, y);
      // Si hay más hasta abajo, la otra mitad cae bajo el mundo, donde no hay nada que cambiar.
      const lost = b.center === b.min ? (1 - chanceAt(b, b.center)) / 2 : 0;
      assert.ok(Math.abs(sum + lost - 1) < 1e-9, `${id}: ${sum}`);
    }
  }
});

test('la forma: pareja, o con más en el centro y menos hacia las orillas', () => {
  const even = { min: 10, max: 117, shape: 'even' };
  assert.equal(chanceAt(even, 10), chanceAt(even, 117));
  assert.equal(chanceAt(even, 9), 0);
  assert.equal(chanceAt(even, 118), 0);
  const peak = { min: -24, max: 56, shape: 'peak' };
  assert.ok(chanceAt(peak, 16) > chanceAt(peak, 15) && chanceAt(peak, 15) > chanceAt(peak, 0));
  assert.ok(Math.abs(chanceAt(peak, 6) - chanceAt(peak, 26)) < 1e-12);
  assert.ok(chanceAt(peak, -24) > 0);
  assert.equal(chanceAt(peak, 57), 0);
});

test('la altura que se anuncia es la que da la función, en todas las versiones y biomas', () => {
  for (const { ore, version, biome, where } of cases()) {
    const { main, others } = bestHeights(ore, version, biome);
    const all = heights(ore.dim, version).map((y) => ({ y, amount: amountAt(ore, y, version, biome) }));
    const most = Math.max(...all.map((p) => p.amount));
    if (!most) {
      assert.equal(main, null, where);
      continue;
    }
    // La mejor de todas está entre las que se dicen.
    assert.ok([main, ...others].some((p) => p.amount >= most * 0.97), where);
    // Y la principal es la mejor de las que están bajo el nivel del mar, si ahí hay una.
    const { sea } = worldShape(ore.dim, version);
    if (sea === null || main.from <= sea) {
      const low = [main, ...others].filter((p) => sea === null || p.from <= sea);
      assert.equal(Math.max(...low.map((p) => p.amount)), main.amount, where);
    }
    for (const p of [main, ...others]) {
      assert.ok(p.from <= p.y && p.y <= p.to, where);
      assert.equal(p.amount, amountAt(ore, p.y, version, biome), where);
      // Ninguna altura del tramo tiene de verdad más que la que se dice, ni la de junto al tramo.
      for (let y = p.from - 1; y <= p.to + 1; y++) assert.ok(amountAt(ore, y, version, biome) <= p.amount * 1.03, `${where}: Y ${y}`);
    }
  }
});

test('las mejores alturas de hoy, contra lo que dice la página de cada mineral', () => {
  const expected = { coal: 96, copper: 48, iron: 16, gold: -16, redstone: -59, lapis: 0, diamond: -59, emerald: 232, ancient_debris: 15 };
  for (const [id, y] of Object.entries(expected)) assert.equal(bestHeights(oreById(id), '26.70').main.y, y, id);
  assert.deepEqual(bestHeights(oreById('coal'), '26.70').others.map((p) => p.y), [136]);
  assert.deepEqual(bestHeights(oreById('iron'), '26.70').others.map((p) => p.y), [232]);
  const quartz = bestHeights(oreById('quartz'), '26.70').main;
  assert.deepEqual([quartz.from, quartz.to, quartz.wide], [10, 117, true]);
});

test('antes de la 1.18 el mundo empezaba en Y 0 y las alturas eran otras', () => {
  assert.equal(hasOldHeights('1.17.41'), true);
  assert.equal(hasOldHeights('1.18'), false);
  assert.equal(hasOldHeights(null), false);
  for (const v of ['1.17.41', '1.16.220', '1.12']) {
    for (const ore of ORES().filter((o) => o.dim === 'overworld')) {
      assert.equal(amountAt(ore, 4, v), 0, `${ore.id}: ahí es roca madre`);
      assert.ok(oreRanges(ore, v).every((r) => r.from >= 5 && r.to <= 127), ore.id);
    }
    const diamond = bestHeights(oreById('diamond'), v).main;
    assert.deepEqual([diamond.from, diamond.to, diamond.y], [5, 15, 11], 'arriba de la lava, que llega a Y 10');
    assert.equal(bestHeights(oreById('lapis'), v).main.y, 15);
  }
  assert.ok(amountAt(oreById('diamond'), -59, '1.18') > 0);
});

test('lo que todavía no existe en esa versión no sale', () => {
  assert.equal(peaks(oreById('copper'), '1.16.220').length, 0);
  assert.ok(peaks(oreById('copper'), '1.17').length > 0);
  assert.equal(bestHeights(oreById('ancient_debris'), '1.15').main, null);
  assert.deepEqual(oresAt(15, 'nether', '1.15').map((o) => o.ore.id), ['quartz']);
  assert.ok(oresAt(15, 'nether', '1.16').some((o) => o.ore.id === 'nether_gold'));
});

test('la 1.20.30 agregó diamantes abajo, sin mover la mejor altura', () => {
  const diamond = oreById('diamond');
  assert.ok(amountAt(diamond, -40, '1.20.30') > amountAt(diamond, -40, '1.20.10'));
  assert.equal(amountAt(diamond, 5, '1.20.30'), amountAt(diamond, 5, '1.20.10'));
  assert.equal(bestHeights(diamond, '1.20.10').main.y, bestHeights(diamond, '1.20.30').main.y);
});

test('en las tierras baldías el oro sale parejo hasta arriba, y en las cuevas de espeleotemas hay más cobre', () => {
  const gold = oreById('gold');
  const bad = bestHeights(gold, '26.70', 'badlands').main;
  assert.deepEqual([bad.from, bad.to, bad.wide], [32, 256, true]);
  assert.ok(amountAt(gold, 100, '26.70', 'badlands') > amountAt(gold, -16, '26.70'));
  assert.equal(amountAt(gold, 100, '26.70'), 0);
  const copper = oreById('copper');
  assert.ok(amountAt(copper, 48, '26.70', 'dripstone') > 2 * amountAt(copper, 48, '26.70'));
  assert.equal(amountAt(oreById('emerald'), 100, '26.70', 'badlands'), 0, 'las esmeraldas solo en las montañas');
});

test('arriba de la lava: solo si la mejor altura queda dentro', () => {
  const diamond = aboveLava(oreById('diamond'), '26.70');
  assert.equal(diamond.y, -54);
  assert.ok(diamond.share > 0.9 && diamond.share < 1);
  assert.equal(aboveLava(oreById('iron'), '26.70'), null);
  assert.equal(aboveLava(oreById('diamond'), '1.16'), null, 'la que se anuncia ya está arriba');
  assert.equal(aboveLava(oreById('ancient_debris'), '26.70'), null, 'en el Nether es otra cosa');
});

test('qué hay a una altura: ordenado, sin pasarse de 1 y con su nivel', () => {
  for (const [y, dim, version] of [[15, 'overworld', '26.70'], [-59, 'overworld', '26.70'], [11, 'overworld', '1.16'], [15, 'nether', '26.70'], [300, 'overworld', '26.70']]) {
    const list = oresAt(y, dim, version);
    assert.ok(list.every((o, i) => o.share <= 1 && o.share >= 0 && o.level === levelOf(o.share) && (!i || list[i - 1].share >= o.share)));
  }
  const at15 = Object.fromEntries(oresAt(15, 'overworld', '26.70').map((o) => [o.ore.id, o.level]));
  assert.equal(at15.iron, 'best');
  assert.equal(at15.diamond, 'few');
  const deep = oresAt(-59, 'overworld', '26.70').filter((o) => o.level === 'best').map((o) => o.ore.id);
  assert.deepEqual(deep.sort(), ['diamond', 'redstone']);
  assert.equal(oresAt(100, 'overworld', '26.70', 'badlands').find((o) => o.ore.id === 'gold').level, 'best');
});

test('los tramos en texto cubren todas las alturas, sin huecos, y dicen lo mismo que la función', () => {
  for (const { ore, version, biome, where } of cases()) {
    const ranges = levelRanges(ore, version, biome);
    const { rockFrom, rockTo } = worldShape(ore.dim, version);
    assert.equal(ranges[0].from, rockFrom, where);
    assert.equal(ranges.at(-1).to, rockTo, where);
    ranges.forEach((r, i) => i && assert.equal(r.from, ranges[i - 1].to + 1, where));
    for (const r of ranges) for (const y of [r.from, r.to]) assert.equal(levelOf(shareAt(ore, y, version, biome)), r.level, `${where}: Y ${y}`);
  }
  assert.deepEqual(oreRanges(oreById('iron'), '26.70'), [{ from: -59, to: 72 }, { from: 80, to: 256 }]);
});

test('el dibujo: la altura con más llena el renglón y la roca madre queda vacía', () => {
  for (const { ore, version, biome, where } of cases()) {
    const rows = columnRows(ore, version, biome, 4);
    const { top, bottom } = worldShape(ore.dim, version);
    assert.equal(rows[0].y, top, where);
    assert.ok(rows.at(-1).y - 4 < bottom + 1, where);
    const most = Math.max(...rows.map((r) => r.share));
    assert.equal(most, bestHeights(ore, version, biome).main ? 1 : 0, where);
  }
});

test('todos juntos: cada mineral de la dimensión, con su propia medida o con la misma', () => {
  const widest = (rows) => Math.max(...rows.map((r) => r.share));
  for (const version of VERSIONS) {
    for (const dim of ['overworld', 'nether']) {
      const where = allColumns(dim, version, 4, 'where');
      assert.deepEqual(where.map((c) => c.ore), oresIn(dim, version));
      for (const { ore, parts } of where) for (const p of parts) assert.equal(widest(p.rows), 1, `${ore.id} en ${version}`);
      const amounts = allColumns(dim, version, 4, 'amount').flatMap((c) => c.parts.map((p) => widest(p.rows)));
      assert.equal(Math.max(...amounts), 1, version);
      assert.ok(amounts.every((a) => a > 0), version);
    }
  }
  const amount = Object.fromEntries(allColumns('overworld', '26.70', 4, 'amount').map((c) => [c.ore.id, widest(c.parts.at(-1).rows)]));
  assert.ok(amount.coal === 1 && amount.iron > 0.7 && amount.diamond > 0.05 && amount.diamond < 0.15);
});

test('todos juntos: lo que solo vale en un bioma va aparte', () => {
  const only = Object.fromEntries(allColumns('overworld', '26.70', 4, 'where').map((c) => [c.ore.id, c.parts.map((p) => p.onlyIn)]));
  assert.deepEqual(only.gold, ['badlands', null]);
  assert.deepEqual(only.emerald, ['mountains']);
  for (const id of ['coal', 'copper', 'iron', 'diamond']) assert.deepEqual(only[id], [null], id);
});
