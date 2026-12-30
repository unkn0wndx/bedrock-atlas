import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inVersion } from '../version.mjs';
import { ARMORS, COLORS, FOODS, HORSE_MILESTONES, KIN, MARKS, STATS } from './data.mjs';
import { MEASURES, STAT_IDS, cleanHorses, colorOdds, foalLooks, foalQuality, foalsFor, jumpBlocks, likelyFoals, markOdds, newBreeding, openHorses, quality, seenFor, speedOf, strengthFor, trackSeconds, wantChance } from './plan.mjs';

const NOW = '26.70';
const sum = (list) => list.reduce((a, b) => a + b, 0);
const near = (actual, expected, margin = 0.001) => assert.ok(Math.abs(actual - expected) <= margin, `${actual} no es ${expected}`);

test('los datos están completos y no se repiten', () => {
  assert.equal(COLORS().length * MARKS().length, 35);
  for (const list of [COLORS(), MARKS(), FOODS(), ARMORS(), KIN()]) {
    assert.equal(new Set(list.map((x) => x.id)).size, list.length);
    assert.ok(list.every((x) => x.label));
  }
  assert.deepEqual(FOODS().filter((f) => f.breeds).map((f) => f.id), ['golden_carrot', 'golden_apple', 'enchanted_golden_apple']);
  const points = ARMORS().map((a) => a.points);
  assert.deepEqual(points, [...points].sort((a, b) => a - b));
});

test('el color y las manchas suman 100 % con cualquier pareja', () => {
  for (const version of [NOW, '1.19.60']) {
    for (const a of COLORS()) for (const b of COLORS()) near(sum([...colorOdds(a.id, b.id, version).values()]), 1);
    for (const a of MARKS()) for (const b of MARKS()) near(sum([...markOdds(a.id, b.id, version).values()]), 1);
  }
});

test('de dos padres distintos, uno u otro; a veces, algo nuevo', () => {
  const colors = colorOdds('white', 'black', NOW);
  near(colors.get('white'), 0.46);
  near(colors.get('black'), 0.46);
  near(colors.get('gray'), 0.0159, 0.0002); // blanco con negro no da gris: es tan raro como cualquier otro
  const marks = markOdds('none', 'white_dots', NOW);
  near(marks.get('none'), 0.44);
  near(marks.get('black_dots'), 0.04);
});

test('antes de la 1.19.70 nunca salía algo que no tuvieran los padres', () => {
  assert.equal(newBreeding('1.19.60'), false);
  assert.equal(newBreeding('1.19.70'), true);
  const a = { color: 'white', mark: 'none' };
  const b = { color: 'black', mark: 'white' };
  assert.deepEqual(foalLooks(a, b, '1.19.60').map((x) => x.chance), [0.25, 0.25, 0.25, 0.25]);
  assert.equal(foalLooks(a, a, '1.19.60').length, 1);
  assert.equal(foalLooks(a, b, NOW).length, 35);
  assert.equal(wantChance({ color: 'gray', mark: null }, a, b, '1.19.60'), 0);
});

test('lo más probable y lo demás junto', () => {
  const same = { color: 'brown', mark: 'white' };
  const { looks, rest } = likelyFoals(same, same, NOW);
  assert.equal(looks.length, 1);
  near(looks[0].chance, 0.76);
  near(rest, 0.24);
  const mixed = likelyFoals(same, { color: 'gray', mark: 'none' }, NOW);
  assert.equal(mixed.looks.length, 4);
  near(sum(mixed.looks.map((x) => x.chance)) + mixed.rest, 1);
});

test('cuántas crías hacen falta', () => {
  const a = { color: 'white', mark: 'none' };
  const b = { color: 'black', mark: 'white_dots' };
  const both = wantChance({ color: 'white', mark: 'white_dots' }, a, b, NOW);
  near(both, 0.2024);
  assert.equal(foalsFor(both, 0.5), 4);
  assert.equal(foalsFor(both, 0.9), 11);
  assert.equal(foalsFor(wantChance({ color: 'gray', mark: null }, a, b, NOW), 0.5), 44);
  assert.equal(foalsFor(wantChance({ color: null, mark: null }, a, b, NOW), 0.9), 1);
  assert.equal(foalsFor(0, 0.5), Infinity);
});

test('las medidas coinciden con las que se conocen', () => {
  near(jumpBlocks(0.4), 1.153);
  near(jumpBlocks(0.7), 3.124);
  near(jumpBlocks(1), 5.92, 0.002);
  near(strengthFor(5), 0.91);
  near(speedOf(STATS.speed.max), 14.57, 0.01);
  near(speedOf(STATS.speed.min), 4.86, 0.01);
  near(trackSeconds(0.225), 10.3, 0.05);
});

test('las orillas de cada medida son el peor y el mejor caballo', () => {
  for (const id of STAT_IDS) {
    const { min, max, best, step, usual } = MEASURES[id];
    const [worst, top] = best === 'high' ? [min, max] : [max, min];
    assert.ok(quality(id, worst) < 0.01 && quality(id, top) > 0.92, id);
    assert.ok(quality(id, usual) > 0.4 && quality(id, usual) < 0.6, id);
    assert.ok(step > 0);
    near(quality(id, seenFor(id, 0.5)), 0.5);
  }
});

test('dos buenos y parecidos mejoran; uno bueno con uno malo casi nunca', () => {
  const seen = (q) => seenFor('speed', q);
  const better = (a, b) => foalQuality('speed', seen(a), seen(b)).better;
  near(better(0.5, 0.5), 0.5, 0.005);
  near(better(0.8, 0.8), 0.5, 0.005);
  near(better(0.9, 0.8), 0.24, 0.01);
  near(better(0.8, 0.5), 0.07, 0.01);
  near(better(1, 0.5), 0, 0.001);
  near(better(0.95, 0.95), 0.48, 0.01);
  near(better(1, 1), 0, 0.001);
  const foal = foalQuality('speed', seen(0.9), seen(0.8));
  near(foal.usual, 0.85);
  near(foal.from, 0.65);
  assert.equal(foal.to, 1);
});

test('en cada versión de la lista cambia algo', () => {
  const listed = [...FOODS(), ...ARMORS()].map((x) => x.since).filter(Boolean);
  for (const since of listed) assert.ok(HORSE_MILESTONES.includes(since), since);
  assert.ok(!inVersion(ARMORS().find((a) => a.id === 'copper'), '1.21.100'), 'llegó después que el pico');
});

test('lo guardado y con lo que se abre', () => {
  const clean = cleanHorses(null);
  assert.equal(clean.view, 'cross');
  for (const bad of [undefined, 'x', 7, [], { a: 3, want: 'x' }, { a: { color: '__proto__', speed: NaN }, view: 'nada' }]) assert.deepEqual(cleanHorses(bad), clean);
  const saved = { view: 'stats', a: { color: 'gray', mark: 'none', health: 14, speed: 8, jump: 4 }, b: clean.b, want: { color: 'black', mark: null } };
  assert.deepEqual(cleanHorses(saved), saved);
  assert.equal(cleanHorses({ ...saved, a: { ...saved.a, speed: 2 } }).a.speed, MEASURES.speed.usual, 'fuera de lo posible');
  assert.deepEqual(openHorses(clean, { color: 'white' }).want, { color: 'white', mark: null });
  assert.equal(openHorses(clean, { kin: 'mule' }).view, 'kin');
  assert.equal(openHorses(clean, { view: 'care' }).view, 'care');
  assert.equal(openHorses(clean, { view: 'nada' }), clean);
});
