import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEVICE, MAX_WORLDS, guideData, parseGuides, rememberGuide } from './memory.mjs';

test('cada mundo y cada guía guardan lo suyo', () => {
  let all = rememberGuide({}, 'a', 'potions', { have: ['x'] }, 1);
  all = rememberGuide(all, 'a', 'mining', { ore: 'iron' }, 2);
  all = rememberGuide(all, 'b', 'potions', { have: [] }, 3);
  all = parseGuides(JSON.stringify(all));
  assert.deepEqual(guideData(all, 'a', 'potions'), { have: ['x'] });
  assert.deepEqual(guideData(all, 'b', 'potions'), { have: [] });
  assert.equal(guideData(all, 'b', 'mining'), null);
  assert.equal(guideData(all, 'toString', 'potions'), null);
});

test('null olvida la guía, y el mundo si ya no le queda ninguna', () => {
  const all = rememberGuide({}, 'a', 'potions', { have: [] }, 1);
  assert.deepEqual(rememberGuide(all, 'a', 'potions', null, 2), {});
});

test('lo dañado se ignora y no se pasa del máximo de mundos', () => {
  for (const bad of [null, 'x{', '[]', '7', '{"a":5}', '{"a":{"guides":[]}}']) assert.deepEqual(parseGuides(bad), {});
  let all = {};
  for (let i = 0; i <= MAX_WORLDS; i++) all = rememberGuide(all, `w${i}`, 'potions', {}, i);
  assert.equal(Object.keys(all).length, MAX_WORLDS);
  assert.equal(guideData(all, 'w0', 'potions'), null);
});

test('lo del dispositivo no se olvida por tener muchos mundos, ni le quita lugar a uno', () => {
  let all = rememberGuide({}, DEVICE, 'achievements', { done: ['ahoy'] }, 0);
  for (let i = 1; i <= MAX_WORLDS + 5; i += 1) all = rememberGuide(all, `w${i}`, 'potions', { n: i }, i);
  assert.deepEqual(guideData(all, DEVICE, 'achievements'), { done: ['ahoy'] });
  assert.equal(Object.keys(all).length, MAX_WORLDS + 1);
});
