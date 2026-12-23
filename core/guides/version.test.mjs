import assert from 'node:assert/strict';
import { test } from 'node:test';
import { availability, guideVersion, inVersion } from './version.mjs';

test('guideVersion entiende las dos numeraciones y rechaza lo que no es una versión', () => {
  assert.equal(guideVersion('1.21.132'), '1.21.132');
  assert.equal(guideVersion('1.26.60'), '26.60');
  for (const bad of ['beta', '', null, undefined, '1.x']) assert.equal(guideVersion(bad), null);
});

test('availability respeta desde, hasta y el experimento', () => {
  const freezing = { since: '26.70', experiment: '26.60' };
  assert.equal(availability(freezing, '1.21.132'), 'no');
  assert.equal(availability(freezing, '26.60'), 'experiment');
  assert.equal(availability(freezing, '1.26.70'), 'yes');
  assert.equal(availability({ until: '1.17' }, '1.18'), 'no');
  assert.equal(availability({ until: '1.18' }, '1.18'), 'yes');
  assert.equal(availability({}, '1.16'), 'yes');
});

test('sin una versión que se entienda se usa la más nueva', () => {
  assert.equal(inVersion({ since: '26.70' }, null), true);
  assert.equal(inVersion({ since: '26.70' }, 'beta'), true);
});
