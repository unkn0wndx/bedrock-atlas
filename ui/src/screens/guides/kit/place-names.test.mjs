import assert from 'node:assert/strict';
import { test } from 'node:test';
import { whereToGet } from '../../../../../core/guides/loot/plan.mjs';
import { placeNames } from './place-names.mjs';

test('los dos portales en ruinas de una tarjeta se distinguen por su dimensión', () => {
  const { places } = whereToGet('enchanted_golden_apple', null).groups.find((g) => g.id === 'ruined_portal');
  assert.deepEqual(placeNames(places), ['Portal en ruinas (Superficie)', 'Portal en ruinas (Nether)']);
});

test('si no se repiten, el nombre va solo', () => {
  const place = (id, dim, want) => ({ kind: 'structure', id, dim, want });
  assert.deepEqual(placeNames([place('village', 'overworld'), place('fortress', 'nether')]), ['Aldea', 'Fortaleza del Nether']);
  assert.deepEqual(placeNames([place('end_city', 'end'), place('end_city', 'end', 'ship')]), ['Ciudad del End', 'Ciudad del End con barco']);
  assert.deepEqual(placeNames([]), []);
});
