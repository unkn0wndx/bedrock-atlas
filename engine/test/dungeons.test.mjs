// Las mazmorras: dungeons(), y lo mismo por structures() y structureDetails() (ADR 0043).
//
// Son lentas de calcular: aquí se piden pedazos chicos.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DIM, loadEngine } from '../index.mjs';

const engine = await loadEngine();
const at = ([x, z]) => ({ x0: x, z0: z, x1: x, z1: z });
const key = (d) => `${d.x},${d.y},${d.z},${d.mob}`;

/** De zombis, a menos de 512 bloques del origen: el motor y Chunkbase (Bedrock 26.70) las dan en el mismo X y Z. */
const ZOMBIES = [
  [-501, -325], [-476, -270], [-382, 205], [-341, -362], [-243, 362], [-219, -174], [-100, -207], [10, 247], [18, 495], [230, -404], [417, 287],
];

test('coinciden con las de Chunkbase, también en el monstruo', () => {
  const w = engine.world({ version: '26.60', seed: '4242' });
  for (const place of ZOMBIES) assert.deepEqual(w.dungeons(at(place)).map((d) => [d.x, d.z, d.mob]), [[...place, 'zombie']]);
  w.dispose();
});

test('un área por pedazos da lo mismo que completa, también del lado negativo', () => {
  const w = engine.world({ version: '26.60', seed: '4242' });
  const whole = w.dungeons({ x0: -256, z0: 128, x1: 127, z1: 383 });
  assert.ok(whole.length >= 3);
  const parts = [];
  for (let x = -256; x < 128; x += 128) for (let z = 128; z < 384; z += 128) parts.push(...w.dungeons({ x0: x, z0: z, x1: x + 127, z1: z + 127 }));
  assert.deepEqual(parts.map(key).sort(), whole.map(key).sort());
  assert.equal(new Set(whole.map((d) => `${d.x},${d.z}`)).size, whole.length, 'una marca se identifica por su X y Z');
  w.dispose();
});

test('cada una dice su altura, su monstruo y sus cofres, que quedan en el mismo cuarto', () => {
  const w = engine.world({ version: '26.60', seed: '4242' });
  for (const [d] of ZOMBIES.map((p) => w.dungeons(at(p)))) {
    assert.ok(d.y >= -58 && d.y < 320, key(d));
    assert.ok(d.chests.length <= 2);
    for (const c of d.chests) assert.ok(c.y === d.y && Math.abs(c.x - d.x) <= 3 && Math.abs(c.z - d.z) <= 3, key(d));
  }
  assert.ok(ZOMBIES.some((p) => w.dungeons(at(p))[0].chests.length === 2));
  w.dispose();
});

test('structures() y structureDetails() dan las mismas', () => {
  const w = engine.world({ version: '26.60', seed: '4242' });
  assert.ok(w.structureTypesHere().includes('dungeon'));
  const [place] = ZOMBIES;
  const [d] = w.dungeons(at(place));
  assert.deepEqual(w.structures('dungeon', at(place)), [d]);
  const { type, ...inside } = d;
  assert.equal(type, 'dungeon');
  assert.deepEqual(w.structureDetails('dungeon', [{ x: d.x, z: d.z }, { x: d.x + 1, z: d.z }]), [inside, null]);
  w.dispose();
});

test('ninguna fuera de la superficie ni antes de la 1.18', () => {
  const area = { x0: 0, z0: 128, x1: 127, z1: 255 };
  for (const [version, dim] of [['26.60', DIM.nether], ['26.60', DIM.end], ['1.17.30', DIM.overworld]]) {
    const w = engine.world({ version, seed: '4242', dim });
    assert.deepEqual(w.dungeons(area), [], `${version} ${dim}`);
    assert.equal(w.structureTypesHere().includes('dungeon'), false);
    w.dispose();
  }
});
