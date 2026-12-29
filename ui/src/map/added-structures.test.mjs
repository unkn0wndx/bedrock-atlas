import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SAME_BLOCKS, addableTypes, addedItem, addedPatch, markFields, newStatuses, sameNearby, samePatch } from './added-structures.mjs';
import { indexMarks, markKey, markPayload, toItem } from './marks.mjs';
import { STRUCTURE_TYPES, statusChoices } from './structure-types.mjs';
import { NOTE_MAX } from './text-limits.mjs';

const mark = (predX, predZ, status, extra = {}) => ({ dim: 'overworld', type: 'village', predX, predZ, status, realX: null, realY: null, realZ: null, note: null, genVersion: '1.21.60', added: false, ...extra });
const known = (marks = [], orphans = [], predicted = []) => ({ predicted, marks: indexMarks(marks), orphanKeys: new Set(orphans.map((m) => markKey(m.type, m.predX, m.predZ))) });
const at = (x, z) => ({ type: 'village', x, z });

test('cada tipo que la app conoce se puede agregar en su dimensión, también los que el motor no calcula', () => {
  const byDim = ['overworld', 'nether', 'end'].map((dim) => addableTypes(dim).map((o) => o.type));
  assert.deepEqual(byDim.flat().sort(), Object.keys(STRUCTURE_TYPES()).sort());
  assert.ok(byDim[0].includes('dungeon') && byDim[0].includes('abandoned_camp'));
  assert.deepEqual([...byDim[1]].sort(), ['bastion_remnant', 'fortress', 'ruined_portal_nether']);
  assert.deepEqual([...byDim[2]].sort(), ['end_city', 'end_gateway']);
  const labels = addableTypes('overworld').map((o) => o.label);
  assert.deepEqual(labels, [...labels].sort((a, b) => a.localeCompare(b, 'es')));
});

test('los estados de una que agregaste: no puede "no existir"', () => {
  assert.deepEqual(newStatuses().map((s) => s.key), ['unchecked', 'found', 'completed']);
  assert.deepEqual(statusChoices({ added: true, status: 'found' }).map((s) => s.key), ['unchecked', 'found', 'completed', 'hidden']);
  assert.ok(statusChoices({ added: true, status: 'missing' }).some((s) => s.key === 'missing'), 'el que ya tiene se ve');
  assert.equal(statusChoices({ added: false }).length, 5);
});

test('avisa si el mapa ya tiene una igual cerca, donde está de verdad', () => {
  assert.equal(sameNearby(at(0, 0), known()), null);
  const near = sameNearby(at(0, 0), known([], [], [{ x: 40, z: 30 }, { x: 60, z: 0 }]));
  assert.deepEqual([near.item.predX, near.distance, near.item.predicted], [40, 50, true]);
  assert.equal(sameNearby(at(0, 0), known([], [], [{ x: SAME_BLOCKS + 1, z: 0 }])), null, 'más lejos ya es otra');
  // Una que corregiste a otro lado no está donde se predijo.
  const moved = mark(10, 0, 'found', { realX: 900, realZ: 0 });
  assert.equal(sameNearby(at(10, 0), known([moved], [], [{ x: 10, z: 0 }])), null);
  assert.equal(sameNearby(at(890, 0), known([moved])).distance, 10);
  // Las que ya agregaste cuentan; una huérfana no: el mapa ya no marca nada ahí.
  assert.equal(sameNearby(at(5, 0), known([mark(5, 0, 'found', { added: true })])).distance, 0);
  const orphan = mark(5, 0, 'found');
  assert.equal(sameNearby(at(5, 0), known([orphan], [orphan])), null);
  assert.equal(sameNearby(at(0, 0), known([{ ...mark(1, 0, 'found'), type: 'igloo' }])), null, 'otro tipo no');
});

test('la llave de la nueva nunca pisa la marca de otra', () => {
  assert.equal(addedItem(at(100, 7), known()).key, 'village|100|7');
  // En ese bloque se predijo una que está en otro lado, y en el de junto ya hay una agregada.
  const marks = [mark(100, 7, 'found', { realX: 900, realZ: 7 }), mark(99, 7, 'found', { added: true, realX: 50, realZ: 50 })];
  assert.equal(addedItem(at(100, 7), known(marks)).key, 'village|98|7');
  assert.equal(addedItem(at(-100, 7), known([{ ...marks[0], predX: -100 }])).key, 'village|-99|7');
  // Una huérfana en el mismo bloque se aprovecha: no se pierde su nota.
  const orphan = mark(100, 7, 'unchecked', { note: 'Aquí había algo' });
  assert.equal(addedItem(at(100, 7), known([orphan], [orphan])).mark, orphan);
});

test('lo que se guarda la deja donde dijiste, aunque su llave sea otra', () => {
  const values = { x: 100, y: 64, z: 7, status: 'found', note: null };
  const item = addedItem(at(100, 7), known([mark(100, 7, 'found', { realX: 900, realZ: 7 })]));
  const payload = markPayload(item, addedPatch(values), { dim: 'overworld', genVersion: '1.21.60' });
  assert.equal(payload.added, true);
  const saved = toItem('village', payload.predX, payload.predZ, payload);
  assert.deepEqual([saved.x, saved.z, saved.added, saved.moved, payload.realY], [100, 7, true, false, 64]);
  // Sin nota no se borra la que hubiera.
  assert.equal('note' in addedPatch(values), false);
  assert.equal(addedPatch({ ...values, note: 'Con herrero' }).note, 'Con herrero');
});

test('"Es esa": lo escrito pasa a la que ya estaba, sin quitarle nada', () => {
  const values = { y: null, status: 'found', note: null };
  assert.deepEqual(samePatch(toItem('village', 0, 0, null), values), { status: 'found' });
  assert.deepEqual(samePatch(toItem('village', 0, 0, mark(0, 0, 'missing')), values), { status: 'found' }, 'sí existía');
  assert.deepEqual(samePatch(toItem('village', 0, 0, mark(0, 0, 'completed')), values), {}, 'no baja de Completada a Encontrada');
  assert.deepEqual(samePatch(toItem('village', 0, 0, mark(0, 0, 'found', { note: 'Uno' })), { ...values, note: 'Dos' }), { note: 'Uno\nDos' });
  assert.equal(samePatch(toItem('village', 0, 0, mark(0, 0, 'found', { note: 'x'.repeat(NOTE_MAX) })), { ...values, note: 'Dos' }).note.length, NOTE_MAX);
  assert.deepEqual(samePatch(toItem('village', 4, 8, null), { ...values, y: 70 }), { status: 'found', realX: 4, realY: 70, realZ: 8 });
});

test('al deshacer vuelve con todo lo que tenía', () => {
  const before = mark(1, 2, 'completed', { note: 'Ya', realX: 1, realY: 60, realZ: 2, added: true, photos: [{ id: 'a' }], updatedAt: '2026-12-01' });
  assert.deepEqual(markFields(before), { status: 'completed', note: 'Ya', realX: 1, realY: 60, realZ: 2, photos: [{ id: 'a' }], genVersion: '1.21.60', added: true });
  assert.equal('added' in markFields(mark(1, 2, 'found')), false);
});
