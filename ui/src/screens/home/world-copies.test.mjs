import assert from 'node:assert/strict';
import { test } from 'node:test';
import { needsWorldCopy } from './world-copies.js';

const at = (day) => `2026-12-${String(day).padStart(2, '0')}T10:00:00.000Z`;
const marker = (day) => ({ updatedAt: at(day) });
const mark = (day, status = 'found') => ({ updatedAt: at(day), status, note: null, realX: null, realY: null, realZ: null });
const now = new Date(at(20));
const five = { marks: [mark(1), mark(2)], markers: [marker(3), marker(4), marker(5)] };

test('ofrece una copia cuando ya hay algo que perder', () => {
  assert.equal(needsWorldCopy({ ...five, note: {}, now }), true);
  assert.equal(needsWorldCopy({ ...five, markers: [], note: {}, now }), false);
  assert.equal(needsWorldCopy({ marks: Array.from({ length: 9 }, () => mark(1, 'unchecked')), markers: [], note: {}, now }), false, 'las marcas vacías no cuentan');
});

test('después de una copia cuenta solo lo que cambió', () => {
  assert.equal(needsWorldCopy({ ...five, note: { copiedAt: at(6) }, now }), false);
  assert.equal(needsWorldCopy({ ...five, markers: [7, 8, 9, 10, 11].map(marker), note: { copiedAt: at(6) }, now }), true);
});

test('«Ahora no» lo calla una semana', () => {
  assert.equal(needsWorldCopy({ ...five, note: { snoozedAt: at(15) }, now }), false);
  assert.equal(needsWorldCopy({ ...five, note: { snoozedAt: at(10) }, now }), true);
});
