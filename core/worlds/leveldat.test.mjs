import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TAG, parseLevelDat, readWorldInfo } from './leveldat.mjs';

// Arma un level.dat de prueba con el mismo formato que Bedrock.
function buildLevelDat(fields) {
  const parts = [];
  const u8 = (v) => parts.push(Uint8Array.of(v));
  const num = (bytes, set) => { const b = new Uint8Array(bytes); set(new DataView(b.buffer)); parts.push(b); };
  const str = (s) => { const e = new TextEncoder().encode(s); num(2, (d) => d.setUint16(0, e.length, true)); parts.push(e); };
  u8(TAG.Compound); str('');
  for (const [name, [type, value]] of Object.entries(fields)) {
    u8(type); str(name);
    if (type === TAG.Byte) u8(value);
    else if (type === TAG.Long) num(8, (d) => d.setBigInt64(0, value, true));
    else if (type === TAG.Int) num(4, (d) => d.setInt32(0, value, true));
    else if (type === TAG.String) str(value);
    else if (type === TAG.List) {
      u8(TAG.Int); num(4, (d) => d.setInt32(0, value.length, true));
      for (const v of value) num(4, (d) => d.setInt32(0, v, true));
    }
  }
  u8(TAG.End);
  const body = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { body.set(p, o); o += p.length; }
  const out = new Uint8Array(8 + body.length);
  const dv = new DataView(out.buffer);
  dv.setInt32(0, 10, true);
  dv.setInt32(4, body.length, true);
  out.set(body, 8);
  return out;
}

const sample = buildLevelDat({
  LevelName: [TAG.String, 'Mundo de prueba'],
  RandomSeed: [TAG.Long, -899768065723880815n],
  Generator: [TAG.Int, 1],
  lastOpenedWithVersion: [TAG.List, [1, 21, 132, 1, 0]],
  MinimumCompatibleClientVersion: [TAG.List, [1, 21, 130, 0, 0]],
});

test('lee nombre, seed y versiones', () => {
  assert.deepEqual(readWorldInfo(sample), {
    name: 'Mundo de prueba',
    seed: '-899768065723880815',
    gameVersion: '1.21.132',
    minClientVersion: '1.21.130',
    generator: 1,
    fromTemplate: false,
  });
});

test('la versión 26.x se lee igual con las dos numeraciones', () => {
  for (const parts of [[1, 26, 60, 1, 0], [26, 60, 0, 1, 0]]) {
    const dat = buildLevelDat({ RandomSeed: [TAG.Long, 1n], lastOpenedWithVersion: [TAG.List, parts] });
    assert.equal(readWorldInfo(dat).gameVersion, '26.60', parts.join('.'));
  }
});

test('marca los mundos creados desde una plantilla', () => {
  const tpl = buildLevelDat({ RandomSeed: [TAG.Long, 1n], isFromWorldTemplate: [TAG.Byte, 1] });
  assert.equal(readWorldInfo(tpl).fromTemplate, true);
});

test('la seed no pierde precisión', () => {
  const big = buildLevelDat({ RandomSeed: [TAG.Long, 9223372036854775807n] });
  assert.equal(readWorldInfo(big).seed, '9223372036854775807');
});

test('archivos dañados dan un error claro', () => {
  assert.throws(() => parseLevelDat(sample.subarray(0, 20)), /truncado/);
  assert.throws(() => readWorldInfo(buildLevelDat({ LevelName: [TAG.String, 'x'] })), /RandomSeed/);
});

test('un level.dat con demasiados datos se rechaza antes de llenar la memoria', () => {
  const many = buildLevelDat({ RandomSeed: [TAG.Long, 1n], relleno: [TAG.List, new Array(250_000).fill(0)] });
  assert.throws(() => parseLevelDat(many), /demasiados datos/);
  assert.equal(readWorldInfo(buildLevelDat({ RandomSeed: [TAG.Long, 1n], relleno: [TAG.List, new Array(1000).fill(0)] })).seed, '1');
});
