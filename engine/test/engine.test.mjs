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
  assert.equal(engine.versionForGame('26.60').name, '26.60');
  assert.equal(engine.versionForGame('1.26.60').name, '26.60', '1.26.60 es la misma versión que 26.60');
  assert.match(engine.versionForGame('0.16').name, /^\d/, 'nunca una versión "Beta" de Java');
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
          if (c.exact?.includes(type)) {
            assert.equal(got.length, expected.length, `${type}: se esperaban exactamente ${expected.length}; el motor dio: ${got.join(' ')}`);
          }
        }
      } finally {
        world.dispose();
      }
    });
  }
}

// Fortalezas: sus posiciones están en las fixtures (comparadas contra Chunkbase).
// Estas pruebas revisan además las reglas de colocación.
const floorDiv = (a, b) => Math.floor(a / b);

test('las fortalezas junto a aldeas son 3 y aparecen en strongholds() y structures()', () => {
  for (const [seed, version] of [['4242', '1.21.60'], ['-899768065723880815', '26.60']]) {
    const world = engine.world({ version, seed });
    try {
      const village = world.villageStrongholds();
      assert.equal(village.length, 3, `seed ${seed}`);
      for (const v of village) {
        const area = { x0: v.x - 1, z0: v.z - 1, x1: v.x + 1, z1: v.z + 1 };
        assert.deepEqual(world.strongholds(area), [{ type: 'stronghold', x: v.x, z: v.z, source: 'village' }]);
        assert.deepEqual(world.structures('stronghold', area), world.strongholds(area));
        // Quedan 4 bloques al noroeste del centro del chunk de la aldea.
        assert.equal(((v.x % 16) + 16) % 16, 4);
        assert.equal(((v.z % 16) + 16) % 16, 4);
      }
      // Se calculan una vez por generador: pedirlas otra vez da lo mismo.
      assert.deepEqual(world.villageStrongholds(), village);
      assert.deepEqual(world.villageStrongholds(2), village.slice(0, 2));
    } finally {
      world.dispose();
    }
  }
});

test('las fortalezas de la cuadrícula siguen las reglas de Bedrock', () => {
  const world = engine.world({ version: '1.21.60', seed: '-899768065723880815' });
  try {
    const area = { x0: -20000, z0: -20000, x1: 20000, z1: 20000 };
    const all = world.strongholds(area);
    const grid = all.filter((s) => s.source === 'grid');
    assert.ok(grid.length > 10, `pocas fortalezas de cuadrícula: ${grid.length}`);
    assert.equal(all.filter((s) => s.source === 'village').length, 3);
    const cells = new Set();
    for (const s of grid) {
      assert.ok(s.x >= area.x0 && s.x <= area.x1 && s.z >= area.z0 && s.z <= area.z1);
      // Celdas de 200x200 chunks; la fortaleza cae en los 100x100 chunks del centro.
      const [chx, chz] = [floorDiv(s.x, 16), floorDiv(s.z, 16)];
      const [cx, cz] = [floorDiv(chx, 200), floorDiv(chz, 200)];
      for (const off of [chx - 200 * cx, chz - 200 * cz]) assert.ok(off >= 50 && off < 150, `${s.x},${s.z} fuera del centro de su celda`);
      assert.equal(((s.x % 16) + 16) % 16, 4);
      const key = `${cx},${cz}`;
      assert.ok(!cells.has(key), `dos fortalezas en la celda ${key}`);
      cells.add(key);
    }
    // Ninguna queda a menos de 800 bloques de los ejes que pasan por el origen.
    for (const s of grid) assert.ok(Math.abs(s.x) > 800 && Math.abs(s.z) > 800);
    // Más o menos 1 de cada 4 celdas tiene fortaleza.
    const ratio = grid.length / (Math.ceil(40000 / 3200) + 1) ** 2;
    assert.ok(ratio > 0.1 && ratio < 0.4, `proporción rara: ${ratio}`);
    // Un área partida en dos da las mismas fortalezas que entera.
    const left = world.strongholds({ ...area, x1: 0 });
    const right = world.strongholds({ ...area, x0: 1 });
    const key = (s) => `${s.x},${s.z}`;
    assert.deepEqual(new Set([...left, ...right].map(key)), new Set(all.map(key)));
    assert.equal(left.length + right.length, all.length);
  } finally {
    world.dispose();
  }
});

test('no hay fortalezas fuera del Overworld', () => {
  const world = engine.world({ version: '1.21.60', seed: '4242', dim: DIM.nether });
  try {
    const area = { x0: -5000, z0: -5000, x1: 5000, z1: 5000 };
    assert.deepEqual(world.strongholds(area), []);
    assert.deepEqual(world.structures('stronghold', area), []);
    assert.deepEqual(world.villageStrongholds(), []);
  } finally {
    world.dispose();
  }
});

test('structureY da la altura de trial chambers y del portal de las fortalezas', () => {
  const world = engine.world({ version: '1.21.60', seed: '-899768065723880815' });
  try {
    for (const t of world.structures('trial_chambers', { x0: -1500, z0: -1500, x1: 1500, z1: 1500 })) {
      const y = world.structureY('trial_chambers', t.x, t.z);
      assert.equal(y.ref, 'start_piece');
      assert.deepEqual([y.x, y.z], [t.x, t.z]);
      assert.ok(y.y >= -40 && y.y <= -20, `trial chambers en Y ${y.y}`);
    }
    for (const s of world.strongholds({ x0: -6000, z0: -6000, x1: 6000, z1: 6000 })) {
      const y = world.structureY('stronghold', s.x, s.z);
      assert.equal(y.ref, 'end_portal', `${s.x},${s.z}`);
      assert.ok(y.y >= -60 && y.y < 63, `portal en Y ${y.y}`);
      assert.ok(Math.hypot(y.x - s.x, y.z - s.z) < 300, `portal muy lejos de ${s.x},${s.z}`);
      assert.deepEqual(world.structureY('stronghold', s.x, s.z), y);
    }
    // Solo para posiciones que el motor predice y tipos que sabe calcular.
    assert.equal(world.structureY('stronghold', 0, 0), null);
    assert.equal(world.structureY('trial_chambers', 73, 72), null);
    assert.equal(world.structureY('village', 120, 168), null);
    assert.equal(world.structureY('no_existe', 0, 0), null);
  } finally {
    world.dispose();
  }
});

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

test('heights: altura aproximada del terreno, con las mismas celdas que biomes()', () => {
  const g = engine.world({ version: '26.60', seed: '4242' });
  // Chunkbase dice Y 78 en este punto: la altura es aproximada, no exacta.
  const near = g.heights({ scale: 4, x: -2, z: 39, w: 1, h: 1 })[0];
  assert.ok(Math.abs(near - 78) <= 6, `altura ${near}`);
  // Pedir un área o pedir sus celdas una por una da lo mismo, también de lejos.
  for (const scale of [4, 64]) {
    const area = g.heights({ scale, x: -3, z: 5, w: 4, h: 3 });
    assert.equal(area.length, 12);
    assert.equal(g.heights({ scale, x: -1, z: 7, w: 1, h: 1 })[0], area[2 * 4 + 2], `escala ${scale}`);
  }
  g.dispose();
});

test('heights: bloque por bloque pasa por las alturas del motor y casa entre pedidos', () => {
  const g = engine.world({ version: '26.60', seed: '4242' });
  const cells = g.heights({ scale: 4, x: -6, z: -6, w: 12, h: 12 });
  const blocks = g.heights({ scale: 1, x: -24, z: -24, w: 48, h: 48 });
  for (let j = 0; j < 12; j++) {
    for (let i = 0; i < 12; i++) {
      // La muestra del motor está en la esquina donde se juntan los 4 bloques del centro.
      const at = (j * 4 + 1) * 48 + i * 4 + 1;
      const middle = (blocks[at] + blocks[at + 1] + blocks[at + 48] + blocks[at + 49]) / 4;
      assert.ok(Math.abs(middle - cells[j * 12 + i]) < 1, `celda ${i}, ${j}: ${middle} y el motor da ${cells[j * 12 + i]}`);
    }
  }
  for (const [x, z] of [[-24, -24], [-1, 0], [5, -7], [23, 23]]) {
    assert.equal(g.heights({ scale: 1, x, z, w: 1, h: 1 })[0], blocks[(z + 24) * 48 + x + 24], `bloque ${x}, ${z}`);
  }
  g.dispose();
});

test('heights: una escala que el motor no sabe es un error, no un mapa sin alturas', () => {
  const g = engine.world({ version: '26.60', seed: '4242' });
  assert.throws(() => g.heights({ scale: 2, x: 0, z: 0, w: 2, h: 2 }), /escala 2/);
  g.dispose();
});

test('heights: solo hay en el Overworld', () => {
  for (const dim of [DIM.nether, DIM.end]) {
    const g = engine.world({ version: '26.60', seed: '4242', dim });
    for (const scale of [1, 4]) assert.equal(g.heights({ scale, x: 0, z: 0, w: 2, h: 2 }), null);
    g.dispose();
  }
});
