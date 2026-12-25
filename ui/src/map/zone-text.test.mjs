import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canCount, zoneSummary, zoneTitle } from './zone-text.mjs';

const items = (type, n) => Array.from({ length: n }, () => ({ type }));
const zone = (list, far = [], markers = 0) => ({ items: list, markers: Array(markers).fill({}), farTypes: new Set(far), filtered: false });
const none = { checked: 0, total: 0 };

test('de cerca: cuántas hay y cuántas llevas', () => {
  const z = zone(items('village', 8), [], 2);
  assert.equal(zoneTitle(z), 'En esta zona: 8 estructuras y 2 marcadores');
  assert.equal(zoneTitle({ ...z, filtered: true }), 'En esta zona: 8 estructuras y 2 marcadores (con filtro)');
  assert.equal(zoneSummary({ ...z, progress: { checked: 3, total: 8 } }), 'En esta zona: 8 estructuras · 3 de 8 revisadas');
  assert.equal(zoneTitle(zone([])), 'En esta zona: 0 estructuras');
  assert.ok(canCount(none, new Set()), 'de cerca sí se sabe que no hay ninguna');
});

test('de lejos solo se ven las marcadas: se dice y no hay "0 de 0"', () => {
  const z = zone(items('village', 15), ['village']);
  assert.equal(zoneTitle(z), 'En esta zona: 15 estructuras que ya marcaste');
  assert.equal(zoneSummary({ ...z, progress: none }), 'En esta zona: 15 estructuras que ya marcaste');
  assert.equal(canCount(none, z.farTypes), false);
  assert.equal(zoneTitle(zone([], ['village'])), 'En esta zona: acércate para ver las estructuras');
  assert.equal(zoneSummary({ ...zone([], ['village']), progress: none }), 'En esta zona: acércate para ver las estructuras');
});

test('si unas se cuentan y otras no, no se suman', () => {
  const z = zone([...items('stronghold', 2), ...items('village', 1)], ['village'], 1);
  assert.equal(zoneTitle(z), 'En esta zona: 2 estructuras, 1 estructura que ya marcaste y 1 marcador');
  assert.equal(zoneSummary({ ...z, progress: { checked: 1, total: 2 } }), 'En esta zona: 2 estructuras · 1 de 2 revisadas');
});

test('en un mundo hecho a mano solo cuentan las que ya marcaste, sin progreso', () => {
  const z = { ...zone(items('village', 2), [], 1), onlyMarked: true };
  assert.equal(zoneTitle(z), 'En esta zona: 2 estructuras que ya marcaste y 1 marcador');
  assert.equal(zoneSummary({ ...z, progress: none }), 'En esta zona: 2 estructuras que ya marcaste');
  assert.equal(zoneTitle({ ...z, items: [], markers: [] }), 'En esta zona: todavía no marcas nada');
  assert.equal(zoneSummary({ ...z, items: [], progress: none }), 'En esta zona: todavía no marcas nada');
  assert.equal(canCount(none, new Set(), true), false);
});
