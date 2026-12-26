import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DESKTOP_CAPABILITIES } from '../../../../core/api/capabilities.mjs';
import { findCommands } from '../../map/map-finds.mjs';
import { findInGuide } from './guide-finds.mjs';

const ctx = { caps: DESKTOP_CAPABILITIES, gameVersion: '1.21.60' };

test('lo que explican las guías también se encuentra desde el mapa', () => {
  const { topics } = findInGuide('diamante', ctx);
  assert.ok(topics.some((x) => x.guide === 'mining' && x.params.ore === 'diamond'));
  assert.deepEqual(findInGuide('di', ctx), { topics: [], features: [] });
});

test('una función que ya se ofrece abrir no sale dos veces', () => {
  const commands = findCommands('medir');
  assert.ok(commands.length > 0);
  assert.ok(!findInGuide('medir', { ...ctx, commands }).features.some((f) => f.id === 'measure'));
});

test('con lugares que se llaman así, las funciones no estorban', () => {
  assert.equal(findInGuide('casa', ctx).features.length, 2);
  assert.deepEqual(findInGuide('casa', { ...ctx, placesFound: true }).features, []);
  // Salvo las que se llaman así: quien escribe "respaldo" busca los respaldos.
  assert.ok(findInGuide('respaldo', { ...ctx, placesFound: true }).features.length > 0);
  assert.ok(findInGuide('aldea', { ...ctx, placesFound: true }).topics.length <= 2);
});
