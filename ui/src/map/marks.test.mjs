import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  allStatuses,
  buildItems,
  coordsText,
  filterByStatus,
  filterHiddenMarkers,
  indexMarks,
  isStatusFiltered,
  markKey,
  markPayload,
  onlyUnchecked,
  orphanMarks,
  parseHiddenStatuses,
  progressOf,
  serializeHiddenStatuses,
  toItem,
  toggleStatus,
} from './marks.mjs';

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
  const marks = indexMarks([mark('village', -200, -856, 'found', { realX: -168, realZ: -904 })]);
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
  assert.equal(it.status, 'found', 'que esté en otro lado no es un estado');
  assert.equal(toItem('village', 1, 2, mark('village', 1, 2, 'found', { realX: 30 })).moved, false, 'falta una coordenada');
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

test('corregir su lugar no toca el estado, y cambiar el estado no toca su lugar', () => {
  const world = { dim: 'overworld', genVersion: '1.21.60' };
  const it = toItem('igloo', 72, 152, mark('igloo', 72, 152, 'completed'));
  const p = markPayload(it, { realX: 80, realZ: 140 }, world);
  assert.deepEqual([p.status, p.realX, p.realZ], ['completed', 80, 140]);
  const q = markPayload(toItem('igloo', 72, 152, p), { status: 'found' }, world);
  assert.deepEqual([q.status, q.realX, q.realZ], ['found', 80, 140]);
});

test('se sabe si tiene fotos, y solo se mandan si cambian', () => {
  const photos = [{ id: 'a'.repeat(32), width: 1, height: 1, sizeBytes: 1 }];
  const it = toItem('igloo', 72, 152, mark('igloo', 72, 152, 'unchecked', { photos }));
  assert.deepEqual([it.hasPhotos, toItem('igloo', 72, 152, null).hasPhotos, toItem('igloo', 72, 152, mark('igloo', 72, 152, 'found', { photos: [] })).hasPhotos], [true, false, false]);
  const world = { dim: 'overworld', genVersion: '1.21.60' };
  assert.equal('photos' in markPayload(it, { status: 'found' }, world), false);
  assert.deepEqual(markPayload(it, { photos: [] }, world).photos, []);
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
  assert.deepEqual([...onlyUnchecked()].sort(), ['completed', 'found', 'hidden', 'missing']);
  // Lo que ocultaste arranca sin verse, también con la lista que guardaban las versiones de antes.
  assert.deepEqual([...parseHiddenStatuses('["completed","otro",3]')], ['completed', 'hidden']);
  for (const nothing of ['no es json', null, '{}', '7']) assert.deepEqual([...parseHiddenStatuses(nothing)], ['hidden'], String(nothing));
  // Si lo prendes, se queda prendido.
  for (const hidden of [new Set(), new Set(['hidden']), onlyUnchecked()]) assert.deepEqual(parseHiddenStatuses(serializeHiddenStatuses(hidden)), hidden);
  assert.deepEqual([...parseHiddenStatuses('{"hidden":["found","otro"]}')], ['found']);
});

test('no ver lo que ocultaste no cuenta como un filtro, y "Mostrar todas" no lo prende', () => {
  assert.equal(isStatusFiltered(new Set()), false);
  assert.equal(isStatusFiltered(new Set(['hidden'])), false);
  assert.equal(isStatusFiltered(new Set(['hidden', 'found'])), true);
  assert.deepEqual([...allStatuses(onlyUnchecked())], ['hidden']);
  assert.deepEqual([...allStatuses(new Set(['found']))], []);
});

test('lo oculto: una huérfana que ocultaste tampoco se ve, y los marcadores siguen el mismo filtro', () => {
  const off = new Set(['hidden']);
  const items = [{ key: 'a', status: 'hidden' }, { key: 'b', status: 'hidden', orphan: true }, { key: 'c', status: 'found', orphan: true }, { key: 'd', status: 'found' }];
  assert.deepEqual(filterByStatus(items, off).map((i) => i.key), ['c', 'd']);
  assert.equal(filterByStatus(items, new Set()), items);
  const markers = [{ id: 'a', hidden: true }, { id: 'b', hidden: false }];
  assert.deepEqual(filterHiddenMarkers(markers, off).map((m) => m.id), ['b']);
  assert.equal(filterHiddenMarkers(markers, new Set(['found'])), markers);
});

test('una que agregaste se dibuja donde dijiste, sin ser movida ni huérfana', () => {
  const added = (extra) => mark('village', 10, 20, 'found', { added: true, realX: 10, realZ: 20, ...extra });
  const it = toItem('village', 10, 20, added({ realX: 40, realZ: 50 }), true);
  assert.deepEqual([it.x, it.z, it.added, it.moved, it.orphan], [40, 50, true, false, false]);
  assert.deepEqual([toItem('village', 10, 20, added({ realX: null, realZ: null })).x, toItem('village', 1, 2, null).added], [10, false]);
  // Sale en el mapa aunque el motor no la prediga, y cuenta en el progreso; las que ocultaste, no.
  const items = buildItems({ predictions: [], marks: indexMarks([added()]), orphanKeys: new Set(), predictedTypes: all, markedTypes: all, rect });
  assert.deepEqual(items.map((i) => [i.x, i.added]), [[10, true]]);
  const p = progressOf([...items, toItem('igloo', 0, 0, mark('igloo', 0, 0, 'hidden')), toItem('igloo', 5, 5, null)], rect);
  assert.deepEqual([p.total, p.checked], [2, 1]);
});

test('una ciudad con barco conserva la seña, y las demás no la llevan', () => {
  const items = buildItems({
    predictions: [{ type: 'end_city', x: 0, z: 0, ship: true }, { type: 'end_city', x: 500, z: 0 }],
    marks: new Map(), orphanKeys: new Set(), predictedTypes: new Set(['end_city']), markedTypes: new Set(), rect: { x0: -10, z0: -10, x1: 600, z1: 10 },
  });
  assert.deepEqual(items.map((i) => i.ship), [true, undefined]);
});
