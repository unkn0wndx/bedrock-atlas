// Pruebas del motor: correr con `npm run test:engine`.
//
// Las fixtures guardan posiciones ya comparadas contra Chunkbase. Si una
// actualización del motor las cambia, la prueba falla a propósito: hay que
// volver a comparar antes de aceptar el cambio (docs/engine-update.md).

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { DIM, compareVersions, loadEngine, toSeed } from '../index.mjs';

const fixturesDir = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const engine = await loadEngine();

test('el puente expone versiones y tipos de estructura', () => {
  assert.ok(engine.versions.length > 10);
  assert.ok(engine.versions.some((v) => v.name === '1.21.60'));
  for (const name of ['village', 'monument', 'fortress', 'bastion_remnant', 'trial_chambers']) {
    assert.ok(engine.structureId(name) >= 0, `falta el tipo ${name}`);
  }
});

test('versionForGame elige la versión de generación correcta', () => {
  assert.equal(engine.versionForGame('1.21.132').name, '1.21.60');
  assert.equal(engine.versionForGame('1.21.60').name, '1.21.60');
  assert.equal(engine.versionForGame('1.21.50').name, '1.21.50');
  assert.equal(engine.versionForGame('1.20.81').name, '1.20');
  assert.ok(compareVersions(engine.versionForGame('99.0').name, '26.20') >= 0);
});

test('toSeed conserva los 64 bits', () => {
  assert.equal(toSeed('-899768065723880815'), -899768065723880815n);
  assert.equal(toSeed('18446744073709551615'), -1n);
  assert.throws(() => toSeed('mi mundo'));
});

for (const file of readdirSync(fixturesDir).filter((f) => f.endsWith('.json'))) {
  const fx = JSON.parse(readFileSync(join(fixturesDir, file), 'utf8'));
  for (const c of fx.cases) {
    test(`${file} · ${c.dim}`, () => {
      const world = engine.world({ version: fx.engineVersion, seed: fx.seed, dim: DIM[c.dim] });
      try {
        if (c.spawn) assert.deepEqual(world.estimateSpawn(), c.spawn);
        for (const [type, expected] of Object.entries(c.expect)) {
          const got = world.structures(type, c.area).map((s) => `${s.x},${s.z}`);
          for (const [x, z] of expected) {
            assert.ok(got.includes(`${x},${z}`), `${type} esperado en ${x},${z}; el motor dio: ${got.join(' ')}`);
          }
        }
      } finally {
        world.dispose();
      }
    });
  }
}

test('el mapa de biomas es determinista', () => {
  const a = engine.world({ version: '1.21.60', seed: 123n });
  const b = engine.world({ version: '1.21.60', seed: '123' });
  try {
    const opts = { scale: 16, x: -32, z: -32, w: 64, h: 64 };
    assert.deepEqual(a.biomes(opts), b.biomes(opts));
  } finally {
    a.dispose();
    b.dispose();
  }
});
