import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addPoint,
  formatBlocks,
  measureRoute,
  measureSummary,
  movePoint,
  otherDimension,
  removeLastPoint,
  segmentBlocks,
  segmentMidpoint,
  toBlock,
} from './measure.mjs';

test('toBlock redondea hacia abajo, también en negativos', () => {
  assert.deepEqual(toBlock({ x: 10.9, z: -0.1 }), { x: 10, z: -1 });
  assert.deepEqual(toBlock({ x: -0.5, z: 0 }), { x: -1, z: 0 });
  assert.ok(Object.is(toBlock({ x: -0, z: 0.4 }).x, 0), 'sin -0');
});

test('addPoint agrega al final y no repite el mismo bloque seguido', () => {
  let pts = addPoint([], { x: 0, z: 0 });
  pts = addPoint(pts, { x: 3.7, z: 4.2 });
  assert.deepEqual(pts, [{ x: 0, z: 0 }, { x: 3, z: 4 }]);
  assert.equal(addPoint(pts, { x: 3.1, z: 4.9 }), pts, 'un doble clic no deja dos puntos encimados');
  assert.equal(addPoint(pts, { x: 0, z: 0 }).length, 3, 'volver al inicio sí cuenta');
});

test('quitar y mover puntos', () => {
  const pts = [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 10 }];
  assert.deepEqual(removeLastPoint(pts), pts.slice(0, 2));
  assert.deepEqual(removeLastPoint([]), []);
  assert.deepEqual(movePoint(pts, 1, { x: 20.5, z: -3.2 })[1], { x: 20, z: -4 });
  assert.equal(movePoint(pts, 5, { x: 1, z: 1 }), pts, 'un índice que no existe no cambia nada');
  assert.equal(movePoint(pts, 0, { x: 0.9, z: 0.2 }), pts, 'el mismo bloque no cambia nada');
});

test('cada tramo es la distancia horizontal redondeada y el total suma los tramos', () => {
  assert.equal(segmentBlocks({ x: 0, z: 0 }, { x: 3, z: 4 }), 5);
  assert.equal(segmentBlocks({ x: 0, z: 0 }, { x: 1, z: 1 }), 1);
  const r = measureRoute([{ x: 0, z: 0 }, { x: 3, z: 4 }, { x: 3, z: 104 }, { x: 4, z: 105 }]);
  assert.deepEqual(r.segments.map((s) => s.blocks), [5, 100, 1]);
  assert.equal(r.total, 106);
  assert.deepEqual(measureRoute([{ x: 1, z: 1 }]), { segments: [], total: 0 });
  assert.deepEqual(measureRoute([]), { segments: [], total: 0 });
});

test('equivalente en la otra dimensión: Nether ÷ 8 y superficie × 8', () => {
  assert.deepEqual(otherDimension(800, 'overworld'), { label: 'Por el Nether', blocks: 100 });
  assert.deepEqual(otherDimension(803, 'overworld'), { label: 'Por el Nether', blocks: 100 });
  assert.deepEqual(otherDimension(805, 'overworld'), { label: 'Por el Nether', blocks: 101 });
  assert.deepEqual(otherDimension(125, 'nether'), { label: 'En la superficie', blocks: 1000 });
  assert.equal(otherDimension(500, 'end'), null);
});

test('textos de distancia', () => {
  assert.equal(formatBlocks(1), '1\u00a0bloque');
  assert.equal(formatBlocks(0), '0\u00a0bloques');
  assert.equal(formatBlocks(12345), '12,345\u00a0bloques');
  assert.deepEqual(segmentMidpoint({ from: { x: 0, z: 0 }, to: { x: 10, z: -5 } }), { x: 5, z: -2.5 });
  assert.match(measureSummary([], 'overworld'), /toca el mapa/);
  assert.match(measureSummary([{ x: 0, z: 0 }], 'overworld'), /otro punto/);
  assert.equal(measureSummary([{ x: 0, z: 0 }, { x: 0, z: 1600 }], 'overworld'), 'Medir: 1,600\u00a0bloques · 1 tramo · por el Nether: 200');
  assert.equal(measureSummary([{ x: 0, z: 0 }, { x: 0, z: 10 }, { x: 10, z: 10 }], 'nether'), 'Medir: 20\u00a0bloques · 2 tramos · en la superficie: 160');
  assert.equal(measureSummary([{ x: 0, z: 0 }, { x: 0, z: 10 }, { x: 10, z: 10 }], 'end'), 'Medir: 20\u00a0bloques · 2 tramos');
});
