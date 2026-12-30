import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HORSE_MILESTONES, KIN } from '../../../../../core/guides/horses/data.mjs';
import { breedSteps, improveTips, kinFacts, lookText, otherEditions, tameSteps } from '../../../../../core/guides/horses/advice.mjs';
import { STAT_IDS } from '../../../../../core/guides/horses/plan.mjs';
import { SEEN_TEXT, foalText, growText, kinNumbers, qualityText, wantAnswer } from './horses-text.mjs';

const NOW = '26.70';
const a = { color: 'white', mark: 'none' };
const b = { color: 'black', mark: 'white_dots' };

test('la cría que se busca', () => {
  assert.equal(wantAnswer({ color: null, mark: null }, a, b, NOW), null);
  const both = wantAnswer({ color: 'white', mark: 'white_dots' }, a, b, NOW);
  assert.match(both.chance, /20\s?%/);
  assert.equal(both.foals, 'Con 4 crías ya tienes la mitad de probabilidad; con 11, 9 de cada 10.');
  assert.equal(both.herd, null);
  assert.match(wantAnswer({ color: 'gray', mark: null }, a, b, NOW).herd, /manada/);
  const old = wantAnswer({ color: 'gray', mark: null }, a, b, '1.19.60');
  assert.match(old.chance, /no puede salir/);
  assert.equal(old.foals, null);
  assert.equal(wantAnswer({ color: 'white', mark: null }, a, a, NOW).foals, null, 'casi segura: no hace falta contar');
});

test('lo que se anota y lo que se espera de la cría', () => {
  assert.equal(SEEN_TEXT.health(7.5), '7.5 corazones');
  assert.equal(SEEN_TEXT.jump(1), 'Salta 1 bloque');
  assert.equal(foalText('health', 11, 13).text, 'Lo normal: 12 corazones. Puede salir de 9.9 a 14.1.');
  assert.match(foalText('speed', 7, 20).betterText, /Casi nunca/);
  for (const id of STAT_IDS) assert.doesNotMatch(foalText(id, 10, 10).text, /NaN|undefined/);
  assert.deepEqual([0, 0.3, 0.5, 0.7, 1].map(qualityText).length, new Set([0, 0.3, 0.5, 0.7, 1].map(qualityText)).size);
});

test('los números de los parientes', () => {
  const kin = Object.fromEntries(KIN().map((k) => [k.id, kinNumbers(k)]));
  assert.deepEqual(kin.donkey, { hearts: '7.5 a 15', speed: '7.6', jump: '1.7' });
  assert.deepEqual(kin.zombie, { hearts: '12.5', speed: '8.8 a 11.9', jump: '1.7 a 3.1' });
});

test('los textos cambian con la versión', () => {
  assert.match(tameSteps(NOW)[2].text, /Se fabrica/);
  assert.match(tameSteps('1.21.80')[2].text, /no se fabrica/);
  assert.equal(breedSteps(NOW).length, breedSteps('26.0').length + 1, 'el diente de león dorado');
  assert.match(improveTips('1.19.60')[1].text, /empeora/);
  assert.equal(kinFacts('zombie', '1.21.120').length, 1);
  for (const version of [NOW, ...HORSE_MILESTONES, '1.12']) {
    for (const k of KIN()) assert.ok(kinFacts(k.id, version).length, `${k.id} en ${version}`);
    assert.ok(otherEditions(version).length >= 3);
  }
  assert.equal(growText(30), '30 segundos antes');
  assert.equal(growText(60), '1 minuto antes');
  assert.match(lookText(b), /Puntos blancos/);
});
