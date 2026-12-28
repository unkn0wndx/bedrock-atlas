import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fixTypos, foldText, idWords, matchName, splitWords, typosBetween, vocabularyOf, wordForms } from './search-text.mjs';

test('se compara sin acentos ni mayúsculas, también con letras unidas', () => {
  assert.equal(foldText('ÉLITROS'), 'elitros');
  assert.equal(foldText('Œil'), 'oeil');
  assert.deepEqual(splitWords("J'ai perdu, où ?"), ['j', 'ai', 'perdu', 'ou']);
  assert.deepEqual(splitWords(null), []);
});

test('un plural encuentra su singular en los cuatro idiomas', () => {
  const pairs = [
    ['aldeas', 'aldea'],
    ['mansiones', 'mansion'],
    ['berries', 'berry'],
    ['pocoes', 'pocao'],
    ['cristais', 'cristal'],
    ['nuvens', 'nuvem'],
    ['metaux', 'metal'],
    ['feux', 'feu'],
  ];
  for (const [many, one] of pairs) assert.ok(wordForms(many).includes(one), many);
  assert.deepEqual(wordForms('mes'), ['mes'], 'de una palabra corta no queda casi nada');
});

test('primero el nombre, luego otra palabra completa y al final un principio', () => {
  assert.equal(matchName('enc lib', 'Libro de encantamientos'), 3);
  assert.equal(matchName('filo', 'Libro de encantamientos', 'Filo Castigo'), 2);
  assert.equal(matchName('filo', 'Flecha', 'punta filosa'), 1);
  assert.equal(matchName('filo rojo', 'Flecha', 'punta filosa'), 0, 'tiene que estar todo lo escrito');
  assert.equal(matchName('', 'Flecha'), 0);
  assert.equal(matchName('silk touch', 'Toque sedoso', idWords('silk_touch')), 2);
});

test('se cuentan las letras de más, de menos, cambiadas y volteadas', () => {
  const cases = [
    ['aldea', 'aldea', 0],
    ['aldeaa', 'aldea', 1],
    ['adea', 'aldea', 1],
    ['aldia', 'aldea', 1],
    ['aldae', 'aldea', 1],
    ['naufrajoi', 'naufragio', 2],
    ['cofre', 'aldea', 3],
    ['a', 'aldea', 3],
  ];
  for (const [a, b, n] of cases) {
    assert.equal(typosBetween(a, b, 2), n, `${a}, ${b}`);
    assert.equal(typosBetween(b, a, 2), n, `${b}, ${a}`);
  }
});

const WORDS = vocabularyOf([['Aldea', 'Naufragio', 'Bastión en ruinas', 'Iglú', 'Ciudad antigua'], ['Poción de visión nocturna', 'Cofre']], ['mi granja queda lejos', 'cuidado']);
const fix = (text, opts) => fixTypos(text, WORDS, opts);

test('un error se perdona desde 4 letras y dos desde 8', () => {
  assert.equal(fix('aldeaa'), 'aldea');
  assert.equal(fix('ihlo'), null, 'dos en una palabra de 4');
  assert.equal(fix('iglo'), 'iglú');
  assert.equal(fix('naufrajoi'), 'naufragio');
  assert.equal(fix('aldaee'), null, 'dos en una de 6');
  assert.equal(fix('igl'), null, 'es como empieza una palabra: todavía se está escribiendo');
  assert.equal(fix('xgl'), null, 'muy corta');
});

test('lo demás se queda como se escribió, y sale con sus acentos', () => {
  assert.equal(fix('Vastion en Ruinas'), 'bastión en Ruinas');
  assert.equal(fix('naufrajios'), 'naufragio');
  assert.equal(fix('aldeaa 184'), 'aldea 184');
});

test('no se corrige lo que está bien escrito ni lo que no se parece a nada', () => {
  for (const text of ['aldea', 'Aldeas', 'naufr', 'granja', 'granjas', 'zzzz', 'zzzz aldeaa', '', null, '184 -96']) assert.equal(fix(text), null, String(text));
});

test('lo que solo se entiende no se propone', () => {
  assert.equal(fix('granjaa'), null, '«granja» está en una frase, no en un nombre');
});

test('el principio de una palabra está bien escrito, salvo que se pida completa', () => {
  assert.equal(fix('cuidad antigua'), null);
  assert.equal(fix('cuidad antigua', { whole: true }), 'ciudad antigua');
});

test('a medio escribir también se entiende', () => {
  assert.equal(fix('naufraj'), 'naufragio');
});
