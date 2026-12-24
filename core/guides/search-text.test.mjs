import assert from 'node:assert/strict';
import { test } from 'node:test';
import { foldText, idWords, matchName, splitWords, wordForms } from './search-text.mjs';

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
