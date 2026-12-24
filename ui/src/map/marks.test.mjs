import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildItems, coordsText, filterByStatus, indexMarks, markKey, markPayload, onlyUnchecked, orphanMarks, parseHiddenStatuses, progressOf, toItem, toggleStatus } from './marks.mjs';

const mark = (type, predX, predZ, status, extra = {}) => ({
  dim: 'overworld',
  type,
  predX,
  predZ,
  status,
  realX: null,
  realY: null,
  realZ: null,
  note: null,
  genVersion: '1.21.60',
  updatedAt: '2026-12-21T12:00:00.000Z',
  ...extra,
});

const rect = { x0: -1000, z0: -1000, x1: 1000, z1: 1000 };
const all = new Set(['village', 'igloo', 'mineshaft']);

test('la llave es tipo + posición predicha', () => {
  assert.equal(markKey('village', 136, -264), 'village|136|-264');
  const idx = indexMarks([mark('village', 136, -264, 'found')]);
  assert.equal(idx.get('village|136|-264').status, 'found');
});

test('las predicciones toman el estado de su marca', () => {
  const marks = indexMarks([mark('village', 136, -264, 'completed')]);
  const items = buildItems({
    predictions: [{ type: 'village', x: 136, z: -264 }, { type: 'igloo', x: 72, z: 152 }],
    marks,
    orphanKeys: new Set(),
    predictedTypes: all,
    markedTypes: all,
    rect,
  });
  assert.equal(items.length, 2);
  assert.equal(items.find((i) => i.type === 'village').status, 'completed');
  assert.equal(items.find((i) => i.type === 'igloo').status, 'unchecked');
});

test('una estructura movida se dibuja en su posición real y guarda la predicha', () => {
  const marks = indexMarks([mark('village', -200, -856, 'moved', { realX: -168, realZ: -904 })]);
  const [it] = buildItems({
    predictions: [{ type: 'village', x: -200, z: -856 }],
    marks,
    orphanKeys: new Set(),
    predictedTypes: all,
    markedTypes: all,
    rect,
  });
  assert.equal(it.moved, true);
  assert.deepEqual([it.x, it.z, it.predX, it.predZ], [-168, -904, -200, -856]);
  // "Movida" sin coordenadas reales todavía se dibuja en la predicha.
  assert.equal(toItem('village', 1, 2, mark('village', 1, 2, 'moved')).moved, false);
  // Completarla (o cualquier otro estado) no la regresa a donde se predijo.
  for (const status of ['unchecked', 'found', 'completed', 'missing']) {
    const it = toItem('village', 1, 2, mark('village', 1, 2, status, { realX: 30, realZ: 40 }));
    assert.deepEqual([it.x, it.z, it.moved, it.status], [30, 40, true, status]);
  }
  // Sin cambio de lugar no hay nada corregido.
  assert.equal(toItem('village', 1, 2, mark('village', 1, 2, 'found', { realX: 1, realZ: 2 })).moved, false);
});

test('las marcas salen aunque esa capa esté demasiado lejos para predecir', () => {
  const marks = indexMarks([mark('mineshaft', 40, 40, 'found')]);
  const items = buildItems({ predictions: [], marks, orphanKeys: new Set(), predictedTypes: new Set(), markedTypes: all, rect });
  assert.equal(items.length, 1);
  assert.equal(items[0].orphan, false);
  const off = buildItems({ predictions: [], marks, orphanKeys: new Set(), predictedTypes: new Set(), markedTypes: new Set(['village']), rect });
  assert.equal(off.length, 0, 'con la capa apagada no sale');
});

test('las huérfanas siempre se listan y nunca se pierden', () => {
  const m = mark('village', 152, -248, 'found', { genVersion: '1.21.50', note: 'vieja' });
  const marks = indexMarks([m, mark('igloo', 72, 152, 'found')]);
  const orphanKeys = new Set([markKey('village', 152, -248)]);
  const items = buildItems({ predictions: [{ type: 'igloo', x: 72, z: 152 }], marks, orphanKeys, predictedTypes: all, markedTypes: new Set(), rect });
  const orphan = items.find((i) => i.type === 'village');
  assert.equal(orphan.orphan, true);
  assert.equal(orphan.mark.note, 'vieja');
  assert.deepEqual(orphanMarks(marks, orphanKeys), [m]);
});

test('el progreso cuenta las predichas del área, no las huérfanas', () => {
  const items = [
    toItem('village', 0, 0, mark('village', 0, 0, 'completed')),
    toItem('igloo', 10, 10, null),
    toItem('igloo', 20, 20, mark('igloo', 20, 20, 'missing')),
    toItem('village', 30, 30, mark('village', 30, 30, 'found'), true),
    toItem('village', 5000, 0, mark('village', 5000, 0, 'found')),
  ];
  const p = progressOf(items, rect);
  assert.equal(p.total, 3);
  assert.equal(p.checked, 2);
  assert.equal(p.counts.completed, 1);
  assert.equal(p.counts.missing, 1);
  assert.equal(p.counts.unchecked, 1);
  assert.equal(p.pct, 67);
  assert.equal(progressOf([], rect).pct, 0);
});

test('markPayload conserva la nota al cambiar el estado y usa la generación del mundo', () => {
  const it = { ...toItem('village', 136, -264, mark('village', 136, -264, 'found', { note: 'herrero', genVersion: '1.21.50' })), predicted: true };
  const p = markPayload(it, { status: 'completed' }, { dim: 'overworld', genVersion: '1.21.60' });
  assert.equal(p.status, 'completed');
  assert.equal(p.note, 'herrero');
  assert.equal(p.genVersion, '1.21.60');
  assert.equal(p.predX, 136);
  assert.equal(p.dim, 'overworld');
});

test('una huérfana conserva la generación con la que se hizo', () => {
  const it = toItem('village', 152, -248, mark('village', 152, -248, 'found', { genVersion: '1.21.50' }), true);
  const p = markPayload(it, { note: 'sigo sin encontrarla' }, { dim: 'overworld', genVersion: '1.21.60' });
  assert.equal(p.genVersion, '1.21.50');
});

test('mientras no se sabe si una marca es huérfana, conserva su generación', () => {
  const world = { dim: 'overworld', genVersion: '1.21.60' };
  const it = toItem('village', 152, -248, mark('village', 152, -248, 'found', { genVersion: '1.21.50' }));
  assert.equal(markPayload(it, { status: 'missing' }, world).genVersion, '1.21.50');
  assert.equal(markPayload(toItem('village', 152, -248, null), { status: 'found' }, world).genVersion, '1.21.60', 'una marca nueva es de la generación del mundo');
});

test('pasar a "Movida" parte de la posición predicha', () => {
  const it = toItem('igloo', 72, 152, null);
  const p = markPayload(it, { status: 'moved' }, { dim: 'overworld', genVersion: '1.21.60' });
  assert.deepEqual([p.realX, p.realY, p.realZ], [72, null, 152]);
  const q = markPayload(it, { status: 'moved', realX: 80, realZ: 140 }, { dim: 'overworld', genVersion: '1.21.60' });
  assert.deepEqual([q.realX, q.realZ], [80, 140]);
});

test('coordenadas: texto para copiar', () => {
  assert.equal(coordsText(136, null, -264), '136 ~ -264');
  assert.equal(coordsText(136, 64, -264), '136 64 -264');
});

test('el filtro por estado oculta lo pedido y nunca las huérfanas', () => {
  const items = [
    { key: 'a', status: 'unchecked' },
    { key: 'b', status: 'completed' },
    { key: 'c', status: 'found' },
    { key: 'd', status: 'completed', orphan: true },
  ];
  assert.equal(filterByStatus(items, new Set()), items);
  assert.deepEqual(filterByStatus(items, new Set(['completed'])).map((i) => i.key), ['a', 'c', 'd']);
  assert.deepEqual(filterByStatus(items, onlyUnchecked()).map((i) => i.key), ['a', 'd']);
});

test('alternar un estado y leer lo guardado', () => {
  const one = toggleStatus(new Set(), 'found');
  assert.deepEqual([...one], ['found']);
  assert.deepEqual([...toggleStatus(one, 'found')], []);
  assert.deepEqual([...parseHiddenStatuses('["completed","otro",3]')], ['completed']);
  assert.deepEqual([...parseHiddenStatuses('no es json')], []);
  assert.deepEqual([...parseHiddenStatuses(null)], []);
  assert.deepEqual([...onlyUnchecked()].sort(), ['completed', 'found', 'missing', 'moved']);
});

test('una ciudad con barco conserva la seña, y las demás no la llevan', () => {
  const items = buildItems({
    predictions: [{ type: 'end_city', x: 0, z: 0, ship: true }, { type: 'end_city', x: 500, z: 0 }],
    marks: new Map(), orphanKeys: new Set(), predictedTypes: new Set(['end_city']), markedTypes: new Set(), rect: { x0: -10, z0: -10, x1: 600, z1: 10 },
  });
  assert.deepEqual(items.map((i) => i.ship), [true, undefined]);
});
