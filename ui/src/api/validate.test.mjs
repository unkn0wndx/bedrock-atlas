import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseSeed, parseSeedInput } from './validate.js';

test('parseSeedInput trata los números igual que parseSeed', () => {
  for (const input of ['4242', ' -1835621934 ', '+007', '1 234 567', '9223372036854775807', '-9223372036854775808', '0']) {
    assert.deepEqual(parseSeedInput(input), { ...parseSeed(input), kind: 'number' }, input);
  }
  for (const input of ['9223372036854775808', '-9223372036854775809']) {
    assert.deepEqual(parseSeedInput(input), parseSeed(input), input);
    assert.match(parseSeedInput(input).error, /demasiado grande/);
  }
});

test('parseSeedInput convierte el texto como lo hace Bedrock', () => {
  assert.deepEqual(parseSeedInput('hola'), { ok: true, seed: '3208380', kind: 'text', text: 'hola' });
  assert.deepEqual(parseSeedInput('  Mi mundo  '), { ok: true, seed: '771406701', kind: 'text', text: 'Mi mundo' });
  assert.equal(parseSeedInput('12a').kind, 'text');
  assert.equal(parseSeedInput('1.5').kind, 'text');
});

test('parseSeedInput pide la semilla si está vacía', () => {
  for (const input of ['', '   ', null, undefined]) {
    assert.deepEqual(parseSeedInput(input), { ok: false, error: 'Escribe la semilla del mundo.' });
  }
});
