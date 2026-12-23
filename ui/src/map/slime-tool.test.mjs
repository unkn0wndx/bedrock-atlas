import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isSlimeChunk, nearestSlimeChunk } from '../../../core/tools/slime.mjs';
import { chunkRangeText, slimeCopyText, slimeDistanceText, slimeResult, slimeShapes, slimeSummary } from './slime-tool.mjs';

test('sin punto no hay resultado', () => {
  assert.equal(slimeResult(null), null);
  assert.deepEqual(slimeShapes(null, null), []);
  assert.deepEqual(slimeShapes({ origin: null }, null), []);
});

test('dentro de un chunk de slimes: distancia 0 y sin rumbo', () => {
  // El chunk (-1, 0) tiene slimes (lo prueba core/tools/slime.test.mjs): X -16 a -1, Z 0 a 15.
  const r = slimeResult({ x: -8, z: 8 });
  assert.equal(r.found, true);
  assert.deepEqual([r.cx, r.cz, r.x0, r.x1, r.z0, r.z1], [-1, 0, -16, -1, 0, 15]);
  assert.equal(r.distance, 0);
  assert.equal(r.inside, true);
  assert.equal(r.direction, null);
  assert.equal(slimeDistanceText(r), 'Estás dentro de este chunk.');
  assert.equal(slimeSummary({ origin: { x: -8, z: 8 }, waiting: null }, r), 'Chunk de slimes: estás dentro de uno');
});

test('afuera: el mismo chunk que nearestSlimeChunk, la distancia hasta su borde y el rumbo', () => {
  const origin = { x: -400, z: -384 };
  const r = slimeResult(origin);
  const core = nearestSlimeChunk(origin);
  assert.deepEqual([r.cx, r.cz], [core.cx, core.cz]);
  assert.ok(isSlimeChunk(r.cx, r.cz));
  assert.equal(chunkRangeText(r), 'X -416 a -401, Z -352 a -337');
  assert.deepEqual(r.nearest, { x: -401, z: -352 }, 'el bloque del chunk más cercano');
  assert.equal(r.distance, 32);
  assert.equal(r.direction, 'S');
  assert.equal(slimeDistanceText(r), 'A unos 32 bloques hacia el sur, hasta su borde.');
  assert.equal(slimeSummary({ origin, waiting: null }, r), 'Chunk de slimes: a unos 32 bloques hacia el sur');
  assert.equal(slimeCopyText(r), 'Chunk de slimes: X -416 a -401, Z -352 a -337 (debajo de Y 40)');
});

test('a un bloque del borde', () => {
  const r = slimeResult({ x: 0, z: 8 });
  assert.deepEqual([r.cx, r.cz], [-1, 0]);
  assert.equal(r.distance, 1);
  assert.equal(r.direction, 'W');
  assert.equal(slimeDistanceText(r), 'A 1 bloque hacia el oeste, hasta su borde.');
});

test('lo que se dibuja: el borde del chunk, el punto y la línea hasta el chunk si estás afuera', () => {
  const origin = { x: -400, z: -384 };
  const shapes = slimeShapes({ origin }, slimeResult(origin));
  assert.deepEqual(shapes.map((s) => [s.kind, s.id, s.variant]), [
    ['area', 'chunk', 'slime'],
    ['line', 'walk', 'guide'],
    ['point', 'origin', 'origin'],
  ]);
  assert.deepEqual([shapes[0].x0, shapes[0].z0, shapes[0].x1, shapes[0].z1], [-416, -352, -401, -337]);
  assert.deepEqual(shapes[1].to, { x: -401, z: -352 });
  assert.equal(shapes[1].label, '32\u00a0bloques');
  const inside = slimeShapes({ origin: { x: -8, z: 8 } }, slimeResult({ x: -8, z: 8 }));
  assert.deepEqual(inside.map((s) => s.id), ['chunk', 'origin'], 'adentro no hay línea');
  assert.deepEqual(slimeShapes({ origin }, { found: false }).map((s) => s.id), ['origin']);
});

test('resumen mientras se espera el punto o si no hay ninguno cerca', () => {
  assert.equal(slimeSummary({ origin: null, waiting: 'origin' }, null), 'Chunk de slimes: toca o escribe un punto');
  assert.equal(slimeSummary({ origin: { x: 0, z: 0 }, waiting: 'origin' }, null), 'Chunk de slimes: toca o escribe un punto');
  assert.equal(slimeSummary({ origin: { x: 0, z: 0 }, waiting: null }, { found: false }), 'Chunk de slimes: no hay uno cerca');
});
