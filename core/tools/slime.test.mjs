import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  SLIME_MAX_Y,
  isSlimeChunk,
  mtFirstOutput,
  nearestSlimeChunk,
  slimeChunksAround,
  slimeSeed,
} from './slime.mjs';

// MT19937 completo (init_genrand + genrand_int32 de Matsumoto y Nishimura), escrito aparte
// para comprobar que el atajo de slime.mjs da lo mismo.
function createMT19937(seed) {
  const mt = new Uint32Array(624);
  mt[0] = seed >>> 0;
  for (let i = 1; i < 624; i++) {
    const prev = mt[i - 1] ^ (mt[i - 1] >>> 30);
    // 1812433253 × prev en 32 bits, partido en mitades para no perder precisión.
    const hi = (((prev >>> 16) * 1812433253) & 0xffff) << 16;
    mt[i] = (hi + (prev & 0xffff) * 1812433253 + i) >>> 0;
  }
  let index = 624;
  return function next() {
    if (index >= 624) {
      for (let k = 0; k < 624; k++) {
        const y = (mt[k] & 0x80000000) | (mt[(k + 1) % 624] & 0x7fffffff);
        mt[k] = mt[(k + 397) % 624] ^ (y >>> 1) ^ (y & 1 ? 0x9908b0df : 0);
      }
      index = 0;
    }
    let y = mt[index++];
    y ^= y >>> 11;
    y ^= (y << 7) & 0x9d2c5680;
    y ^= (y << 15) & 0xefc60000;
    y ^= y >>> 18;
    return y >>> 0;
  };
}

test('el MT19937 de referencia da los valores conocidos', () => {
  // std::mt19937 con su semilla por defecto (5489): la primera salida es 3499211612
  // y la salida 10 000 es 4123659995 (la exige el estándar de C++).
  const next = createMT19937(5489);
  assert.equal(next(), 3499211612);
  let v = 0;
  for (let i = 2; i <= 10000; i++) v = next();
  assert.equal(v, 4123659995);
});

test('mtFirstOutput es igual a la primera salida de un MT19937 completo', () => {
  for (let cx = -50; cx < 50; cx++) {
    for (let cz = -50; cz < 50; cz++) {
      const seed = slimeSeed(cx, cz);
      assert.equal(mtFirstOutput(seed), createMT19937(seed)(), `chunk ${cx}, ${cz}`);
    }
  }
  for (const seed of [0, 1, 5489, 0x7fffffff, 0x80000000, 0xffffffff]) {
    assert.equal(mtFirstOutput(seed), createMT19937(seed)(), `semilla ${seed}`);
  }
});

test('slimeSeed: (cx × 0x1f1f1f1f) xor cz en 32 bits sin signo', () => {
  assert.equal(slimeSeed(0, 0), 0);
  assert.equal(slimeSeed(1, 0), 0x1f1f1f1f);
  assert.equal(slimeSeed(0, -1), 0xffffffff);
  assert.equal(slimeSeed(-1, 0), (-0x1f1f1f1f) >>> 0);
  assert.equal(slimeSeed(109, 3), (Number((109n * 0x1f1f1f1fn) & 0xffffffffn) ^ 3) >>> 0);
});

test('isSlimeChunk: chunks de prueba publicados por Slime Finder PE', () => {
  // test/chunk-test.ts de depressed-pho/slime-finder-pe (coordenadas en bloques ÷ 16).
  assert.equal(isSlimeChunk(-1, 0), true); // bloque (-16, 0)
  assert.equal(isSlimeChunk(109, 3), true); // bloque (1744, 48)
  assert.equal(isSlimeChunk(0, 0), false); // bloque (0, 0)
  assert.equal(isSlimeChunk(110, 3), false); // bloque (1760, 48)
});

test('isSlimeChunk: más o menos 1 de cada 10 chunks', () => {
  let slimes = 0;
  const side = 200;
  for (let cx = -side / 2; cx < side / 2; cx++) {
    for (let cz = -side / 2; cz < side / 2; cz++) if (isSlimeChunk(cx, cz)) slimes++;
  }
  const share = slimes / (side * side);
  assert.ok(share > 0.09 && share < 0.11, `proporción ${share}`);
});

test('isSlimeChunk: no depende de nada más que del chunk', () => {
  assert.equal(isSlimeChunk(-1, 0), isSlimeChunk(-1, 0));
  assert.throws(() => isSlimeChunk(0.5, 0), TypeError);
  assert.throws(() => isSlimeChunk(0, Number.NaN), TypeError);
});

test('SLIME_MAX_Y: los slimes de chunk aparecen debajo de Y 40', () => {
  assert.equal(SLIME_MAX_Y, 40);
});

test('slimeChunksAround: coincide con revisar chunk por chunk', () => {
  const p = { x: 120, z: -120 }; // chunk (7, -8)
  const r = 6;
  const got = slimeChunksAround(p, r);
  const expected = [];
  for (let cz = -8 - r; cz <= -8 + r; cz++) {
    for (let cx = 7 - r; cx <= 7 + r; cx++) {
      if (isSlimeChunk(cx, cz)) expected.push({ cx, cz, x: cx * 16, z: cz * 16 });
    }
  }
  assert.deepEqual(got, expected);
  assert.ok(got.length > 0);
});

test('slimeChunksAround: radio 0 solo revisa el chunk del punto; negativos con piso', () => {
  // (-1, 5) está en el chunk (-1, 0), que es de slimes; su esquina es (-16, 0).
  assert.deepEqual(slimeChunksAround({ x: -1, z: 5 }, 0), [{ cx: -1, cz: 0, x: -16, z: 0 }]);
  assert.deepEqual(slimeChunksAround({ x: 0, z: 0 }, 0), []);
  assert.throws(() => slimeChunksAround({ x: 0, z: 0 }, -1), RangeError);
  assert.throws(() => slimeChunksAround({ x: 0, z: 0 }, 1.5), RangeError);
});

test('nearestSlimeChunk: si ya estás en uno, distancia 0', () => {
  assert.deepEqual(nearestSlimeChunk({ x: -16, z: 0 }), { cx: -1, cz: 0, x: -16, z: 0, distance: 0 });
  assert.deepEqual(nearestSlimeChunk({ x: -1, z: 15 }), { cx: -1, cz: 0, x: -16, z: 0, distance: 0 });
});

test('nearestSlimeChunk: ninguno más cerca dentro del radio', () => {
  for (const p of [{ x: 0, z: 0 }, { x: 1760, z: 48 }, { x: -5000, z: 3200 }, { x: 120, z: -120 }]) {
    const near = nearestSlimeChunk(p, 10);
    assert.ok(near, `hay uno cerca de ${p.x}, ${p.z}`);
    assert.equal(isSlimeChunk(near.cx, near.cz), true);
    assert.equal(near.x, near.cx * 16);
    assert.equal(near.z, near.cz * 16);
    // Distancia al bloque más cercano del chunk.
    const nx = Math.min(Math.max(p.x, near.x), near.x + 15);
    const nz = Math.min(Math.max(p.z, near.z), near.z + 15);
    assert.equal(near.distance, Math.hypot(p.x - nx, p.z - nz));
    for (const c of slimeChunksAround(p, 10)) {
      const cx = Math.min(Math.max(p.x, c.x), c.x + 15);
      const cz = Math.min(Math.max(p.z, c.z), c.z + 15);
      assert.ok(Math.hypot(p.x - cx, p.z - cz) >= near.distance);
    }
  }
});

test('nearestSlimeChunk: radio 0 fuera de un chunk de slimes → null', () => {
  assert.equal(nearestSlimeChunk({ x: 0, z: 0 }, 0), null);
  assert.throws(() => nearestSlimeChunk({ x: 0, z: 0 }, -2), RangeError);
});
