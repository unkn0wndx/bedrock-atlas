import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isSlimeChunk } from '../../../core/tools/slime.mjs';
import { REGION_CHUNKS, SLIME_REGIONS, createSlimeChunks } from './slime-chunks.mjs';

/** Lo que hacía el mapa antes: preguntar chunk por chunk. */
function oneByOne(rect) {
  const out = [];
  for (let cx = Math.floor(rect.x0 / 16); cx <= Math.floor(rect.x1 / 16); cx++) {
    for (let cz = Math.floor(rect.z0 / 16); cz <= Math.floor(rect.z1 / 16); cz++) if (isSlimeChunk(cx, cz)) out.push(`${cx},${cz}`);
  }
  return out.sort();
}

function remembered(chunks, rect) {
  const out = [];
  chunks.forEachIn(rect, (cx, cz) => out.push(`${cx},${cz}`));
  return out.sort();
}

test('da los mismos chunks que preguntar uno por uno, también en coordenadas negativas', () => {
  const chunks = createSlimeChunks();
  for (const rect of [
    { x0: -900, z0: -700, x1: 850, z1: 640 },
    { x0: 5000.5, z0: -9000.25, x1: 5700.75, z1: -8300 },
    { x0: -16, z0: -16, x1: -1, z1: -1 },
    { x0: 100000, z0: 100000, x1: 100400, z1: 100300 },
  ]) {
    assert.deepEqual(remembered(chunks, rect), oneByOne(rect), JSON.stringify(rect));
    assert.deepEqual(remembered(chunks, rect), oneByOne(rect), 'igual la segunda vez, ya recordados');
  }
});

test('un chunk ya calculado no se vuelve a calcular al mover el mapa', () => {
  let asked = 0;
  const chunks = createSlimeChunks({ isSlime: () => ((asked += 1), false) });
  const side = REGION_CHUNKS * 16;
  chunks.forEachIn({ x0: 0, z0: 0, x1: side * 2 - 1, z1: side - 1 }, () => {});
  assert.equal(asked, 2 * REGION_CHUNKS ** 2);
  chunks.forEachIn({ x0: 40, z0: 30, x1: side * 2 - 1, z1: side - 1 }, () => {});
  assert.equal(asked, 2 * REGION_CHUNKS ** 2);
});

test('la memoria tiene límite: se olvidan las regiones que hace más que no se ven', () => {
  const chunks = createSlimeChunks({ regions: 4, isSlime: () => true });
  const side = REGION_CHUNKS * 16;
  for (let i = 0; i < 20; i++) chunks.forEachIn({ x0: i * side, z0: 0, x1: i * side + 1, z1: 1 }, () => {});
  assert.equal(chunks.size, 4);
  // El límite de la app cubre de sobra una pantalla 4K en lo más lejos que se dibuja la capa.
  assert.ok(SLIME_REGIONS >= 2 * (Math.ceil((3840 * 2) / side) + 1) * (Math.ceil((2160 * 2) / side) + 1));
});
