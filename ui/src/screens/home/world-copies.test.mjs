import assert from 'node:assert/strict';
import { test } from 'node:test';
import { needsWorldCopy, worldPrint } from './world-copies.js';

const at = (day) => `2026-12-${String(day).padStart(2, '0')}T10:00:00.000Z`;
let ids = 0;
const marker = (day) => ({ id: `m${++ids}`, updatedAt: at(day) });
const mark = (day, status = 'found') => ({ dim: 'overworld', type: 'village', predX: ++ids, predZ: 0, updatedAt: at(day), status, note: null, realX: null, realY: null, realZ: null });
const now = new Date(at(20));
const five = { marks: [mark(1), mark(2)], markers: [marker(3), marker(4), marker(5)] };
const copied = { copied: worldPrint(five) };
const needs = (notes, note = copied) => needsWorldCopy({ ...notes, note, now });

test('ofrece una copia cuando ya hay algo que perder', () => {
  assert.equal(needs(five, {}), true);
  assert.equal(needs({ ...five, markers: [] }, {}), false);
  assert.equal(needs({ marks: Array.from({ length: 9 }, () => mark(1, 'unchecked')), markers: [] }, {}), false, 'las marcas vacías no cuentan');
});

test('después de una copia cuenta solo lo que cambió', () => {
  assert.equal(needs(five), false);
  const edited = { marks: five.marks.map((m) => ({ ...m, updatedAt: at(7) })), markers: five.markers.map((m) => ({ ...m, updatedAt: at(8) })) };
  assert.equal(needs(edited), true);
  assert.equal(needs({ ...edited, marks: five.marks }), false, 'cambiar algo cuenta una vez');
});

test('cuenta lo que llegó al unir un archivo, aunque sea de antes de la copia', () => {
  assert.equal(needs({ ...five, markers: [...five.markers, ...[1, 1, 1, 1, 1].map(marker)] }), true);
});

test('cuenta lo borrado', () => {
  assert.equal(needs({ marks: [], markers: [] }), true);
  assert.equal(needs({ marks: five.marks.map((m) => ({ ...m, status: 'unchecked' })), markers: [] }), true, 'una marca limpia es una menos');
  assert.equal(needs({ ...five, marks: [] }), false, 'dos no son bastantes');
});

test('una fecha del futuro no lo deja encendido', () => {
  const future = { marks: [], markers: [21, 22, 23, 24, 25].map(marker) };
  assert.equal(needs(future, {}), true);
  assert.equal(needs(future, { copied: worldPrint(future) }), false);
});

test('«Ahora no» lo calla una semana', () => {
  assert.equal(needs(five, { snoozedAt: at(15) }), false);
  assert.equal(needs(five, { snoozedAt: at(10) }), true);
});
