import assert from 'node:assert/strict';
import { test } from 'node:test';
import { javaStringHash, javaTrim, seedFromInput } from './seed.mjs';

test('los números de 64 bits se usan tal cual', () => {
  assert.deepEqual(seedFromInput('4242'), { seed: '4242', kind: 'number', text: '4242' });
  assert.deepEqual(seedFromInput('-899768065723880815'), { seed: '-899768065723880815', kind: 'number', text: '-899768065723880815' });
  assert.equal(seedFromInput('+007').seed, '7');
  assert.equal(seedFromInput('-0').seed, '0');
  assert.deepEqual(seedFromInput('0'), { seed: '0', kind: 'number', text: '0' });
  assert.equal(seedFromInput('9223372036854775807').seed, '9223372036854775807');
  assert.equal(seedFromInput('-9223372036854775808').seed, '-9223372036854775808');
});

test('el texto se convierte con String.hashCode() de Java', () => {
  assert.deepEqual(seedFromInput('hola'), { seed: '3208380', kind: 'text', text: 'hola' });
  // Ejemplos publicados en minecraft.wiki: panoramas de la página "Seed (level generation)"
  // y el mundo de la demo de Java en "Demo mode".
  assert.equal(seedFromInput('thewildupdate').seed, '-1696067516');
  assert.equal(seedFromInput('Desert').seed, '2043584565');
  assert.equal(seedFromInput('North Carolina').seed, '-343522682');
  // Textos cuyo hashCode es 0, también de "Seed (level generation)": la seed queda en 0.
  for (const t of ['creashaks organzine', 'pollinating sandboxes', 'zsjpxah']) assert.equal(seedFromInput(t).seed, '0', t);
  // Mayúsculas y espacios internos cuentan.
  assert.notEqual(seedFromInput('Hola').seed, seedFromInput('hola').seed);
  assert.equal(seedFromInput('mi mundo').kind, 'text');
});

test('lo que parece número pero no lo es también es texto', () => {
  for (const t of ['12a', '1.5', '1 234', '--3', '-', '+', '0x10', '1e9']) {
    const r = seedFromInput(t);
    assert.equal(r.kind, 'text', t);
    assert.equal(r.seed, String(javaStringHash(t)), t);
  }
  // Fuera de 64 bits: Java no lo puede leer como long y lo convierte como texto.
  assert.deepEqual(seedFromInput('9223372036854775808'), { seed: String(javaStringHash('9223372036854775808')), kind: 'text', text: '9223372036854775808' });
  assert.equal(seedFromInput('-9223372036854775809').kind, 'text');
  assert.equal(seedFromInput('18446744073709551615').kind, 'text');
});

test('se quitan los espacios del principio y del final, como trim() de Java', () => {
  assert.deepEqual(seedFromInput('  -12 '), { seed: '-12', kind: 'number', text: '-12' });
  assert.deepEqual(seedFromInput('\thola\n'), seedFromInput('hola'));
  assert.equal(javaTrim(' \u0000a b\u001f '), 'a b');
  // trim() de Java no quita espacios Unicode como el de no separación.
  assert.equal(javaTrim('\u00a0x\u00a0'), '\u00a0x\u00a0');
  assert.equal(seedFromInput('\u00a012').kind, 'text');
});

test('vacío no da seed: el juego elegiría una al azar', () => {
  for (const t of ['', '   ', '\n\t', null, undefined]) assert.equal(seedFromInput(t), null);
});

test('el resultado del texto siempre cabe en 32 bits con signo', () => {
  for (const t of ['a', 'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzz', 'ñandú', '😀 emoji', 'Ω'.repeat(50)]) {
    const n = BigInt(seedFromInput(t).seed);
    assert.ok(n >= -(2n ** 31n) && n < 2n ** 31n, t);
  }
  // Unidades UTF-16 como Java: un emoji son dos.
  assert.equal(javaStringHash('😀'), 0xd83d * 31 + 0xde00);
});
