import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ITEMS } from './data.mjs';
import { anvilPlan, booksFor, booksNeeded, enchantLabel, joinNames, maxMade } from './plan.mjs';

test('los pasos de un pico: el objeto a la izquierda y los libros a la derecha', () => {
  const plan = anvilPlan({ efficiency: 5, fortune: 3, unbreaking: 3, mending: 1 });
  assert.equal(plan.possible, true);
  assert.equal(plan.total, plan.steps.reduce((sum, s) => sum + s.cost, 0));
  assert.equal(plan.maxStep, Math.max(...plan.steps.map((s) => s.cost)));
  assert.equal(plan.steps.length, 4);
  assert.deepEqual(plan.drop, []);
  plan.steps.forEach((s, i) => {
    assert.equal(s.right.kind, 'book');
    for (const p of [s.left, s.right]) assert.ok(p.from === null || p.from <= i, 'usa algo que ya se hizo');
  });
  const last = plan.steps.at(-1);
  assert.equal(last.left.kind, 'item');
  assert.deepEqual(Object.fromEntries(last.result.enchants), { efficiency: 5, fortune: 3, unbreaking: 3, mending: 1 });
});

test('sin nada elegido no hay plan; con uno es un solo paso', () => {
  assert.equal(anvilPlan({}), null);
  const { steps, total } = anvilPlan({ mending: 1 });
  assert.equal(total, 2);
  const enchants = [['mending', 1]];
  assert.deepEqual(steps, [{ left: { kind: 'item', enchants: [], from: null }, right: { kind: 'book', enchants, from: null }, result: { kind: 'item', enchants, from: 1 }, cost: 2, over: false }]);
});

test('los usos previos del objeto encarecen el primer paso', () => {
  assert.equal(anvilPlan({ mending: 1 }, 3).total, 9);
  assert.equal(anvilPlan({ mending: 1 }, 5).total, 33);
});

test('si algo pasa de 39 lo marca y dice qué quitar', () => {
  // Con 5 usos el objeto ya cobra 31: caben 8 niveles más, con cargos y todo.
  const plan = anvilPlan({ protection: 4, unbreaking: 3, thorns: 3 }, 5);
  assert.equal(plan.possible, false);
  assert.ok(plan.steps.some((s) => s.over));
  assert.deepEqual(plan.drop, [{ ids: ['thorns'], total: 42 }]);
  // Si quitar uno no basta, dice cuáles dos, empezando por las maldiciones.
  const two = anvilPlan({ thorns: 3, soul_speed: 3, protection: 4, vanishing: 1 }, 5);
  assert.ok(two.drop.length > 0 && two.drop.every((d) => d.ids.length === two.drop[0].ids.length));
  assert.ok(two.drop[0].ids.includes('vanishing'));
  // Con 6 usos ya no le cabe nada.
  const full = anvilPlan({ mending: 1 }, 6);
  assert.equal(full.possible, false);
  assert.deepEqual(full.drop, []);
});

test('con todo lo que acepta cada objeto, en un objeto nuevo, se puede', () => {
  for (const [id, item] of Object.entries(ITEMS)) {
    for (const { picks } of item.combos) assert.equal(anvilPlan(picks).possible, true, id);
  }
});

test('Ráfaga de viento II y III: con libros de nivel I, por partes si sale más barato', () => {
  assert.deepEqual(booksFor('wind_burst', 3), { level: 1, amount: 4 });
  assert.deepEqual(booksFor('wind_burst', 1), { level: 1, amount: 1 });
  assert.deepEqual(booksFor('sharpness', 5), { level: 5, amount: 1 });
  const { steps, total } = anvilPlan({ wind_burst: 3 });
  // Armar antes el libro III costaría 17. Poniendo dos I en la maza y luego un II, 13.
  assert.deepEqual(steps.map((s) => s.cost), [2, 3, 2, 6]);
  assert.equal(total, 13);
  assert.deepEqual(steps[1].result, { kind: 'item', enchants: [['wind_burst', 2]], from: 2 });
  assert.deepEqual(steps[2].result, { kind: 'book', enchants: [['wind_burst', 2]], from: 3 });
  assert.deepEqual(steps[3].result, { kind: 'item', enchants: [['wind_burst', 3]], from: 4 });
  assert.equal(anvilPlan({ wind_burst: 2 }).total, 5);
  assert.equal(anvilPlan({ density: 5, wind_burst: 2 }).total, 13);
  assert.equal(anvilPlan({ density: 5, wind_burst: 3 }).total, 21);
});

test('al quitar algo caro, los libros iguales se quitan juntos', () => {
  const plan = anvilPlan({ wind_burst: 3, mending: 1 }, 5);
  assert.equal(plan.possible, false);
  assert.deepEqual(plan.drop, [{ ids: ['wind_burst'], total: 33 }]);
});

test('un libro que ya se unió cobra más', () => {
  assert.equal(maxMade('sharpness', 5), 4);
  assert.equal(maxMade('mending', 1), 0);
  assert.equal(maxMade('wind_burst', 3), 0, 'esos los juntan los pasos');
  const sword = { sharpness: 5, looting: 3, fire_aspect: 2, unbreaking: 3, mending: 1 };
  const total = (made) => anvilPlan(sword, 0, made).total;
  assert.equal(total({}), 31);
  assert.equal(total({ sharpness: 1, looting: 1, unbreaking: 1 }), 39);
  assert.equal(total({ sharpness: 1, looting: 1, fire_aspect: 1, unbreaking: 1 }), 41);
  // Con 3 uniones en cada uno, el cargo de los libros ya no deja juntar todo.
  const worn = anvilPlan({ sharpness: 5, power: 5, efficiency: 5, impaling: 5, density: 5 }, 0, { sharpness: 4, power: 4, efficiency: 4, impaling: 4, density: 4 });
  assert.equal(worn.possible, false);
  assert.ok(worn.drop.length > 0);
});

test('de dónde sale cada libro', () => {
  const [sharp, mend, wind, quick] = booksNeeded({ sharpness: 5, mending: 1, wind_burst: 2, quick_charge: 3 }, '26.60');
  assert.equal(sharp.label, 'Filo V');
  assert.deepEqual(sharp.places, []);
  assert.match(mend.note, /No sale en la mesa/);
  assert.deepEqual(mend.places.map((p) => p.id), ['village', 'stronghold']);
  assert.deepEqual([wind.label, wind.amount, wind.places[0].id], ['Ráfaga de viento I', 2, 'trial_chambers']);
  assert.match(quick.note, /juntando iguales/);
  assert.doesNotMatch(booksNeeded({ silk_touch: 1 }, '26.60')[0].note, /iguales/);
});

test('antes de la 1.19.40 los bibliotecarios no vendían las maldiciones', () => {
  const [old] = booksNeeded({ vanishing: 1 }, '1.19.30');
  assert.match(old.note, /tampoco lo venden/);
  assert.deepEqual(old.places.map((p) => p.id), ['stronghold']);
  const [now] = booksNeeded({ vanishing: 1 }, '1.19.40');
  assert.match(now.note, /Lo vende un bibliotecario/);
  assert.deepEqual(now.places.map((p) => p.id), ['village', 'stronghold']);
  assert.match(booksNeeded({ mending: 1 }, '1.19.30')[0].note, /Lo vende un bibliotecario/);
});

test('un lugar que no existe en esa versión no se ofrece', () => {
  assert.deepEqual(booksNeeded({ swift_sneak: 3 }, '1.18')[0].places, []);
  assert.equal(booksNeeded({ swift_sneak: 3 }, '1.19')[0].places.length, 1);
});

test('nombres', () => {
  assert.equal(enchantLabel('mending', 1), 'Reparación');
  assert.equal(enchantLabel('sharpness', 4), 'Filo IV');
  assert.equal(joinNames(['Filo V']), 'Filo V');
  assert.equal(joinNames(['Reparación', 'Irrompible III']), 'Reparación e Irrompible III');
  assert.equal(joinNames(['Filo V', 'Saqueo III', 'Reparación']), 'Filo V, Saqueo III y Reparación');
});
