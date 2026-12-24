import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DESKTOP_CAPABILITIES, MOBILE_CAPABILITIES } from '../../../../core/api/capabilities.mjs';
import { FEATURES } from '../../../../core/guide/features.mjs';
import { searchFeatures, searchGuide, searchTerms } from './feature-search.mjs';

const find = (text, caps = DESKTOP_CAPABILITIES) => searchFeatures(text, FEATURES(), caps).map((f) => f.id);

test('cada función se encuentra por su nombre y por sus situaciones', () => {
  const problems = [];
  for (const f of FEATURES()) {
    if (find(f.title)[0] !== f.id) problems.push(`"${f.title}" da primero ${find(f.title)[0]}`);
    for (const ask of f.asks) if (!find(ask).slice(0, 3).includes(f.id)) problems.push(`"${ask}" no encuentra ${f.id}: ${find(ask).slice(0, 3)}`);
  }
  assert.equal(problems.length, 0, `Revisa title, asks y words en core/guide/features.mjs:\n${problems.join('\n')}`);
});

test('entiende lo que te pasó, aunque no sepas cómo se llama', () => {
  const cases = [
    ['me morí', 'died-here'],
    ['me mori', 'died-here'],
    ['MORÍ', 'died-here'],
    ['perdí todas mis cosas', 'died-here'],
    ['no sé dónde está mi casa', 'here'],
    ['estoy perdido', 'here'],
    ['mi portal me lleva a otro lado', 'check-portals'],
    ['diamantes', 'mining'],
    ['pociones', 'potions'],
    ['quiero unir mi teléfono', 'sync-setup'],
    ['tema claro', 'theme'],
    ['seed', 'add-world'],
    ['celular', 'add-world'],
  ];
  for (const [text, id] of cases) assert.equal(find(text)[0], id, `"${text}" da ${find(text).slice(0, 3)}`);
});

test('las palabras que sobran no cuentan, salvo que sean las únicas', () => {
  assert.deepEqual(searchTerms('no sé dónde está mi casa'), ['casa']);
  assert.deepEqual(searchTerms('¿cómo?'), ['como']);
  assert.deepEqual(find(''), []);
  assert.deepEqual(find('x'), []);
  assert.deepEqual(find('zzzz'), []);
});

test('lo que hay dentro de las guías del juego también sale', () => {
  const guide = (text) => searchGuide(text, DESKTOP_CAPABILITIES, 6);
  for (const text of ['fortuna', 'tridente', 'elytra', 'warden', 'veneno', 'esponja', 'herrero', 'ojo de ender', 'silk touch', 'curar aldeano zombi']) assert.ok(guide(text).topics.length > 0, text);
  // Quien escribe "hierro" quiere su altura; quien escribe "pociones", la guía.
  const iron = guide('necesito hierro');
  assert.deepEqual(iron.topics[0].params, { ore: 'iron' });
  assert.equal(iron.cardsFirst, false);
  assert.ok(!iron.features.some((f) => f.id === 'mining'));
  const potions = guide('pociones');
  assert.equal(potions.features[0].id, 'potions');
  assert.ok(!potions.topics.some((entry) => entry.guide === 'potions'));
  assert.equal(guide('portales').cardsFirst, true);
  assert.deepEqual(guide('zzzz'), { topics: [], features: [], cardsFirst: false });
});

test('en el teléfono, lo que es solo de la PC va al final', () => {
  const ids = find('importar mundo', MOBILE_CAPABILITIES);
  assert.ok(ids.includes('import-world'));
  const list = searchFeatures('mundo', FEATURES(), MOBILE_CAPABILITIES);
  const firstMissing = list.findIndex((f) => f.requires);
  assert.ok(firstMissing > 0 && list.slice(firstMissing).every((f) => f.requires));
});
