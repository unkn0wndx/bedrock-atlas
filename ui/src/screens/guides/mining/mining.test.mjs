import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { miningSteps } from '../../../../../core/guides/mining/advice.mjs';
import { bestHeights, oresAt, worldShape } from '../../../../../core/guides/mining/distribution.mjs';
import { MINING_MILESTONES, NETHER_GOLD, ORES, ORE_BIOMES, oreById } from '../../../../../core/guides/mining/ores.mjs';
import { inVersion } from '../../../../../core/guides/version.mjs';
import { BIOMES, biomesFor } from '../../../map/biomes.mjs';
import { ORE_ICONS, PICKAXE_ICONS } from './icons.mjs';
import { LEVELS, axisTicks, bestMarks, compareAmount, goodHereText, heightNote, missingText, oldWorldText, onlyInText, otherSpots, rangeRows, rowStep } from './mining-text.mjs';

const plain = (text) => text.replaceAll('\u00a0', ' ');

test('los biomas que se ofrecen existen en el mapa y en esa dimensión', () => {
  for (const [id, { find }] of Object.entries(ORE_BIOMES)) {
    assert.ok(find.length, id);
    for (const biome of find) {
      assert.equal(BIOMES()[biome]?.dim, oreById(id).dim, `${id}: ${biome}`);
      assert.ok(biomesFor('overworld', '26.60').includes(biome), biome);
    }
  }
});

test('cada mineral y cada pico tienen su dibujo', () => {
  for (const o of [...ORES(), NETHER_GOLD()]) {
    assert.ok(ORE_ICONS[o.id], o.id);
    assert.ok(PICKAXE_ICONS[o.pick], o.pick);
  }
});

test('cada mineral tiene su color en el dibujo de todos', () => {
  const css = readFileSync(new URL('./mining.css', import.meta.url), 'utf8');
  for (const o of [...ORES(), NETHER_GOLD()]) assert.ok(css.includes(`[data-ore='${o.id}']`), `Agrega el color de ${o.id} en mining.css`);
});

test('los números sobre cada silueta', () => {
  const marks = (id, version = '26.70') => bestMarks(oreById(id), version).map((m) => m.text);
  assert.deepEqual(marks('diamond'), ['-59']);
  assert.deepEqual(marks('iron'), ['16', '232'], 'la de las montañas, aparte');
  assert.deepEqual(marks('coal'), ['96', '136']);
  assert.deepEqual(marks('gold'), ['-16'], 'donde hay menos no se escribe');
  assert.deepEqual(marks('quartz'), ['10 a 117']);
  assert.deepEqual(marks('copper', '1.16'), []);
  assert.match(onlyInText(['badlands', 'mountains']), /oro.*esmeralda/);
  assert.match(onlyInText(['mountains']), /montañas/);
});

test('las otras alturas: arriba de la lava, en montañas o en terreno plano', () => {
  const spots = (id, version = '26.70', biome = oreById(id).home ?? null) => otherSpots(oreById(id), version, biome).map((s) => `${s.y}: ${s.text}`);
  assert.deepEqual(spots('diamond'), ['-54: Arriba de la lava: más seguro y hay casi lo mismo.']);
  assert.deepEqual(spots('iron'), ['232: En una montaña alta: hay más del doble.']);
  assert.deepEqual(spots('coal'), ['62: Si no hay cerros cerca: hay un poco menos.', '136: En una montaña alta: hay más.']);
  assert.deepEqual(spots('gold'), ['-48: Ahí hay un poco menos.']);
  assert.deepEqual(spots('gold', '26.70', 'badlands'), [], 'las de menos de la mitad no se ofrecen');
  assert.deepEqual(spots('emerald'), []);
  assert.deepEqual(spots('copper', '1.16'), [], 'todavía no hay cobre');
  for (const version of MINING_MILESTONES) for (const ore of ORES()) for (const biome of [null, ORE_BIOMES[ore.id]?.biome]) assert.ok(otherSpots(ore, version, biome).every((s) => s.text), `${ore.id} en ${version}`);
});

test('comparar dos alturas', () => {
  assert.deepEqual([2.3, 1.4, 1, 0.7, 0.3].map(compareAmount), ['double', 'more', 'same', 'less', 'half']);
});

test('lo que sale a una altura, en una frase', () => {
  const list = oresAt(15, 'overworld', '26.70');
  assert.equal(goodHereText(list), 'Van bien: hierro y lapislázuli.');
  assert.equal(missingText(list), null);
  const high = oresAt(100, 'overworld', '26.70');
  assert.equal(goodHereText(high), 'Van bien: carbón.');
  assert.equal(missingText(high), 'No sale: oro, redstone, lapislázuli y diamante.');
  assert.equal(goodHereText(oresAt(-30, 'overworld', '26.70').filter((o) => o.ore.id === 'iron')), 'Aquí ninguno va muy bien.');
});

test('los avisos de cada altura', () => {
  assert.match(heightNote(-59, 'overworld', '26.70'), /lava/);
  assert.equal(heightNote(-54, 'overworld', '26.70'), null);
  assert.match(heightNote(11, 'overworld', '1.16') ?? '', /^$/);
  assert.match(heightNote(100, 'overworld', '26.70'), /montañas/);
  assert.match(heightNote(15, 'nether', '26.70'), /mar de lava/);
  assert.equal(heightNote(60, 'nether', '26.70'), null);
});

test('las alturas en texto', () => {
  const rows = Object.fromEntries(rangeRows(oreById('iron'), '26.70', null).map((r) => [r.level, plain(r.text)]));
  assert.match(rows.best, /^Y 12 a 20, Y 141 a 256$/);
  assert.deepEqual(Object.keys(rows), Object.keys(LEVELS()));
  assert.deepEqual(rangeRows(oreById('quartz'), '26.70', null).map((r) => plain(r.text)), ['Y 10 a 117']);
  assert.match(oldWorldText('26.70'), /zonas nuevas/);
  assert.match(oldWorldText('1.17'), /más hondo/);
});

test('los números de la orilla caben en el dibujo', () => {
  for (const [dim, version] of [['overworld', '26.70'], ['overworld', '1.16'], ['nether', '26.70']]) {
    const shape = worldShape(dim, version);
    const ticks = axisTicks(shape);
    assert.ok(ticks.length >= 4 && ticks.length <= 7);
    assert.ok(ticks.every((t) => t <= shape.top && t >= shape.bottom));
    assert.ok((shape.top - shape.bottom) / rowStep(shape) <= 82);
  }
});

test('los pasos no nombran algo que todavía no existe', () => {
  for (const version of [...MINING_MILESTONES, '1.12']) {
    for (const ore of ORES().filter((o) => inVersion(o, version) && bestHeights(o, version).main)) {
      const text = miningSteps(ore, version).join(' ');
      if (!inVersion({ since: '1.16' }, version)) assert.doesNotMatch(text, /escombros/, `${ore.id} en ${version}`);
      if (!inVersion({ since: '1.18' }, version)) assert.doesNotMatch(text, /[Tt]oba|veta/, `${ore.id} en ${version}`);
    }
  }
});
