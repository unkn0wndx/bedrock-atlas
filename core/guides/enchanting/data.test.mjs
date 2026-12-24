import assert from 'node:assert/strict';
import { test } from 'node:test';
import { guideVersion } from '../version.mjs';
import { conflicts } from './anvil.mjs';
import { BOOK_SOURCES, ENCHANTMENTS, EXCLUSIVE, ITEMS, ITEM_GROUPS, TRADE_EXPERIMENT_UNSOLD } from './data.mjs';

test('cada objeto acepta encantamientos que existen y está en un solo grupo', () => {
  for (const [id, item] of Object.entries(ITEMS())) {
    assert.equal(new Set(item.accepts).size, item.accepts.length, id);
    for (const e of item.accepts) assert.ok(ENCHANTMENTS()[e], `${id}: ${e}`);
    // Las maldiciones van al final.
    const curses = item.accepts.map((e) => Boolean(ENCHANTMENTS()[e].curse));
    assert.deepEqual(curses, [...curses].sort(), id);
  }
  assert.deepEqual(ITEM_GROUPS().flatMap((g) => g.items).sort(), Object.keys(ITEMS()).sort());
});

test('cada encantamiento va en algún objeto y sus números tienen sentido', () => {
  for (const [id, e] of Object.entries(ENCHANTMENTS())) {
    assert.ok(Object.values(ITEMS()).some((i) => i.accepts.includes(id)), id);
    assert.ok(e.max >= 1 && e.max <= 5, id);
    // Con un libro se cobra la mitad que con otro objeto, y nunca menos de 1.
    assert.equal(e.book, Math.max(1, e.item / 2), id);
    assert.ok(BOOK_SOURCES()[e.source], id);
    if (e.since) assert.ok(guideVersion(e.since), id);
    if (e.bookMax) assert.equal(e.bookMax, 1, id);
    if (e.soldSince) assert.ok(guideVersion(e.soldSince) && BOOK_SOURCES()[e.source].unsold, id);
  }
  // El cálculo del yunque junta libros iguales de un solo encantamiento a la vez.
  for (const [id, item] of Object.entries(ITEMS())) assert.ok(item.accepts.filter((e) => ENCHANTMENTS()[e].bookMax).length <= 1, id);
  for (const id of TRADE_EXPERIMENT_UNSOLD) assert.ok(ITEMS()[id], id);
  for (const id of EXCLUSIVE.flat()) assert.ok(ENCHANTMENTS()[id], id);
});

test('las combinaciones recomendadas caben en el objeto y no chocan', () => {
  for (const [id, item] of Object.entries(ITEMS())) {
    assert.ok(item.combos.length >= 1 && item.combos.length <= 2, id);
    for (const { picks } of item.combos) {
      const ids = Object.keys(picks);
      for (const e of ids) {
        assert.ok(item.accepts.includes(e), `${id}: ${e}`);
        assert.ok(picks[e] >= 1 && picks[e] <= ENCHANTMENTS()[e].max, `${id}: ${e}`);
        assert.ok(!ENCHANTMENTS()[e].curse, `${id}: ${e}`);
        assert.ok(!ids.some((o) => conflicts(e, o)), `${id}: ${e}`);
      }
    }
  }
});

test('en Bedrock: el hacha y la maza', () => {
  assert.ok(!ITEMS().axe.accepts.includes('looting'));
  assert.ok(!ITEMS().mace.accepts.includes('sharpness'));
  assert.ok(ITEMS().shears.accepts.includes('silk_touch'), 'en Java las tijeras no lo aceptan');
});
