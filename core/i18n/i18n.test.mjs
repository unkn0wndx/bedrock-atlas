import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { LANGUAGE_IDS, currentLanguage, formatNumber, listAnd, matchLanguage, perLanguage, resolveLanguage, t, tn, useLanguage } from './index.mjs';

afterEach(() => useLanguage('es'));

test('elige el primer idioma del dispositivo que la app tiene, con cualquier variante', () => {
  assert.equal(matchLanguage(['es-419', 'en-US']), 'es');
  assert.equal(matchLanguage(['es-ES']), 'es');
  assert.equal(matchLanguage(['pt-PT']), 'pt-BR');
  assert.equal(matchLanguage(['fr_CA']), 'fr');
  assert.equal(matchLanguage(['de-DE', 'pt-BR', 'en']), 'pt-BR');
});

test('si el dispositivo está en un idioma que no hay, sale en inglés', () => {
  assert.equal(matchLanguage(['ja-JP']), 'en');
  assert.equal(matchLanguage([]), 'en');
  assert.equal(matchLanguage(undefined), 'en');
});

test('lo elegido en Ajustes gana; «Del sistema» o algo desconocido usa el del dispositivo', () => {
  assert.equal(resolveLanguage('fr', ['es-MX']), 'fr');
  assert.equal(resolveLanguage('system', ['es-MX']), 'es');
  assert.equal(resolveLanguage('xx', ['pt-BR']), 'pt-BR');
});

test('t pone los datos y no enseña el contexto ni las llaves que faltan', async () => {
  assert.equal(t('Mapa de {world}', { world: 'Ana {x}' }), 'Mapa de Ana {x}');
  assert.equal(t('Otro||plataforma'), 'Otro');
  await useLanguage('en');
  assert.equal(t('un texto que nadie tradujo'), 'un texto que nadie tradujo');
});

test('tn: en francés y portugués, 0 va en singular', async () => {
  const say = (n) => tn(n, 'uno: {n}', 'varios: {n}');
  assert.deepEqual([0, 1, 2].map(say), ['varios: 0', 'uno: 1', 'varios: 2']);
  await useLanguage('en');
  assert.deepEqual([0, 1, 2].map(say), ['varios: 0', 'uno: 1', 'varios: 2']);
  await useLanguage('fr');
  assert.deepEqual([0, 1, 2].map(say), ['uno: 0', 'uno: 1', 'varios: 2']);
});

test('perLanguage se arma otra vez solo al cambiar de idioma', async () => {
  let built = 0;
  const value = perLanguage(() => `${currentLanguage()} ${++built}`);
  assert.deepEqual([value(), value()], ['es 1', 'es 1']);
  await useLanguage('pt-BR');
  assert.deepEqual([value(), value()], ['pt-BR 2', 'pt-BR 2']);
});

test('números y listas siguen al idioma', async () => {
  assert.equal(formatNumber(12345), '12,345');
  assert.equal(listAnd(['a', 'b', 'c']), 'a, b y c');
  await useLanguage('pt-BR');
  assert.equal(formatNumber(12345), '12.345');
  assert.equal(listAnd(['a', 'b', 'c']), 'a, b e c');
});

test('si se piden dos idiomas seguidos, gana el último', async () => {
  await Promise.all([useLanguage('en'), useLanguage('fr')]);
  assert.equal(currentLanguage(), 'fr');
  await assert.rejects(useLanguage('de'), /desconocido/);
  for (const id of LANGUAGE_IDS) assert.equal(await useLanguage(id), id);
});
