import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DESKTOP_CAPABILITIES } from '../../../../core/api/capabilities.mjs';
import { STRUCTURE_TYPES, isListedType } from '../../map/structure-types.mjs';
import { dimOfType, nearestTargets, savedQuery, searchHome } from './home-search.mjs';

const world = { id: 'w', genVersion: '1.21.60' };
const search = (text, w = world) => searchHome(text, { world: w, caps: DESKTOP_CAPABILITIES });

test('unas coordenadas llevan al mapa y no buscan nada más', () => {
  assert.deepEqual(search('184, 70, -96'), { coords: { x: 184, y: 70, z: -96 }, features: [], nearest: [], nearestFirst: false });
  assert.equal(search('184 -96', null).coords, null);
});

test('una situación da su función, y una estructura también se busca en el mapa', () => {
  assert.equal(search('me morí').features[0].id, 'died-here');
  assert.deepEqual(search('dónde hay una aldea').nearest[0], { kind: 'structure', id: 'village', dim: 'overworld', label: 'Aldea' });
  assert.equal(search('bastión').nearest[0].dim, 'nether');
  assert.ok(search('cerezos').nearest.some((n) => n.kind === 'biome' && n.id === 'cherry_grove'));
  assert.deepEqual(nearestTargets('aldea', '1.21.60').length, 1);
  assert.deepEqual(search('aldea', null).nearest, []);
  assert.equal(search('aldea').nearestFirst, true, 'quien escribe "aldea" busca una aldea');
  assert.equal(search('me morí').nearestFirst, false);
});

test('cada tipo que se ofrece tiene su dimensión', () => {
  const nether = Object.keys(STRUCTURE_TYPES).filter((t) => isListedType(t) && dimOfType(t) === 'nether');
  assert.deepEqual(nether, ['ruined_portal_nether', 'fortress', 'bastion_remnant']);
  assert.equal(dimOfType('end_city'), 'end');
});

test('a la base de datos van solo las palabras que importan', () => {
  assert.equal(savedQuery('¿dónde guardé mi hierro?'), 'hierro');
  assert.equal(savedQuery('Base'), 'base');
});
