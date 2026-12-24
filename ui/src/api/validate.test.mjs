import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseGameVersion, parseSeed, parseSeedInput } from './validate.js';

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

test('una semilla copiada de una página es el mismo número', () => {
  // Con el signo menos tipográfico, el texto daría otro mundo.
  for (const minus of ['\u2212', '\u2013', '\u2010', '\uff0d']) {
    assert.deepEqual(parseSeedInput(`${minus}42`), { ok: true, seed: '-42', kind: 'number' }, minus);
  }
  assert.equal(parseSeedInput('mi \u2212 mundo').kind, 'text', 'en un texto se queda como está');
  // Con separadores de miles se avisa qué número se leyó.
  for (const [input, seed] of [['1,234', '1234'], ['-4,172,144,997', '-4172144997'], ['\u22124.172.144', '-4172144'], ['899,768,065,723,880,815', '899768065723880815']]) {
    assert.deepEqual(parseSeedInput(input), { ok: true, seed, kind: 'number', grouped: true }, input);
  }
  for (const input of ['1,23', '12,3456', '1,234.567', '1.21.132', '1,234,']) assert.equal(parseSeedInput(input).kind, 'text', input);
  assert.match(parseSeedInput('99,999,999,999,999,999,999').error, /demasiado grande/);
});

test('parseSeedInput pide la semilla si está vacía', () => {
  for (const input of ['', '   ', null, undefined]) {
    assert.deepEqual(parseSeedInput(input), { ok: false, error: 'Escribe la semilla del mundo.' });
  }
});

test('parseGameVersion acepta la versión como sale en el juego', () => {
  for (const [input, version] of [['26.70', '26.70'], [' 1.21.93 ', '1.21.93'], ['v1.21.132', '1.21.132'], ['26,60', '26.60'], ['1.26.60', '26.60']]) {
    assert.deepEqual(parseGameVersion(input), { ok: true, version }, input);
  }
  for (const input of ['', '  ', null, undefined]) assert.deepEqual(parseGameVersion(input), { ok: true, version: null });
  for (const input of ['26', 'la última', '1..2', '1.2.3.4.5', '26.60beta']) assert.equal(parseGameVersion(input).ok, false, input);
});
