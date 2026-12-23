import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ITEMS } from './data.mjs';
import { anvilPlan, booksFor, booksNeeded, enchantLabel, joinNames } from './plan.mjs';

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
  assert.deepEqual([...last.left.enchants, ...last.right.enchants].map(([id]) => id).sort(), ['efficiency', 'fortune', 'mending', 'unbreaking']);
});

test('sin nada elegido no hay plan; con uno es un solo paso', () => {
  assert.equal(anvilPlan({}), null);
  const { steps, total } = anvilPlan({ mending: 1 });
  assert.equal(total, 2);
  assert.deepEqual(steps, [{ left: { kind: 'item', enchants: [], from: null }, right: { kind: 'book', enchants: [['mending', 1]], from: null }, cost: 2, over: false }]);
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

test('Ráfaga de viento III: se arma con 4 libros de nivel I', () => {
  assert.deepEqual(booksFor('wind_burst', 3), { level: 1, amount: 4 });
  assert.deepEqual(booksFor('wind_burst', 1), { level: 1, amount: 1 });
  assert.deepEqual(booksFor('sharpness', 5), { level: 5, amount: 1 });
  const { steps, total } = anvilPlan({ wind_burst: 3 });
  // I+I dos veces (2 y 2), II+II (2 más los usos de los dos) y al final a la maza (6 más 3 de usos).
  assert.deepEqual(steps.map((s) => s.cost), [2, 2, 4, 9]);
  assert.equal(total, 17);
  assert.deepEqual(steps[2].left, { kind: 'book', enchants: [['wind_burst', 2]], from: 1 });
  assert.deepEqual(steps[2].right, { kind: 'book', enchants: [['wind_burst', 2]], from: 2 });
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
