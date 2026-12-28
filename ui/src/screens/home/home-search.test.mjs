import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DESKTOP_CAPABILITIES } from '../../../../core/api/capabilities.mjs';
import { STRUCTURE_TYPES, isListedType } from '../../map/structure-types.mjs';
import { topicMeta } from '../guides/topics.mjs';
import { dimOfType, guessHome, nearestTargets, savedQuery, searchHome, splitSaved } from './home-search.mjs';

const world = { id: 'w', genVersion: '1.21.60' };
const search = (text, w = world) => searchHome(text, { world: w, caps: DESKTOP_CAPABILITIES });

test('unas coordenadas llevan al mapa y no buscan nada más', () => {
  assert.deepEqual(search('184, 70, -96'), { coords: { x: 184, y: 70, z: -96 }, features: [], topics: [], nearest: [], nearestFirst: false });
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

test('las guías del juego: el tema exacto, o la guía completa si se escribe su nombre', () => {
  const iron = search('necesito hierro');
  assert.deepEqual(iron.topics[0].params, { ore: 'iron' });
  assert.ok(!iron.features.some((f) => f.id === 'mining'), 'la guía sobra si ya está su tema');
  for (const [text, id] of [['pociones', 'potions'], ['encantar', 'enchanting'], ['aldeanos', 'villagers'], ['minar', 'mining']]) {
    const { features, topics } = search(text);
    assert.equal(features[0].id, id, text);
    assert.ok(!topics.some((t) => t.guide === id), text);
  }
  assert.deepEqual(search('me morí').topics, []);
});

test('cada tipo que se ofrece tiene su dimensión', () => {
  const nether = Object.keys(STRUCTURE_TYPES()).filter((t) => isListedType(t) && dimOfType(t) === 'nether');
  assert.deepEqual(nether, ['ruined_portal_nether', 'fortress', 'bastion_remnant']);
  assert.equal(dimOfType('end_city'), 'end');
});

test('tus marcadores van primero si se llaman como lo escrito', () => {
  const marker = (title, snippet = null) => ({ kind: 'marker', title, snippet });
  const base = marker('Base principal');
  const farm = marker('Granja de hierro');
  const chest = marker('Almacén', 'zanahorias de la granja');
  const died = marker('Morí aquí');
  const note = { kind: 'mark', title: 'village', snippet: 'granja' };
  const split = (text, saved) => splitSaved(saved, text, search(text));
  assert.ok(search('base principal').features.length > 0, 'hay funciones que antes quedaban arriba');
  assert.deepEqual(split('base principal', [chest, base]), { named: [base], rest: [chest] });
  assert.deepEqual(split('granja', [chest, note, farm]), { named: [farm], rest: [chest, note] });
  // «Hierro» y «aldea» tienen su propia respuesta: solo se adelanta el que empieza así.
  const village = marker('Aldea del río');
  assert.deepEqual(split('hierro', [farm]), { named: [], rest: [farm] });
  assert.deepEqual(split('aldea', [marker('Casa de la aldea'), village]).named, [village]);
  // «Me morí» es una situación: se busca la función, no el lugar de la vez pasada.
  assert.deepEqual(split('me morí', [died]), { named: [], rest: [died] });
  assert.deepEqual(split('Morí aquí', [died]), { named: [died], rest: [] });
});

test('a la base de datos van solo las palabras que importan', () => {
  assert.equal(savedQuery('¿dónde guardé mi hierro?'), 'hierro');
  assert.equal(savedQuery('Base'), 'base');
});

test('lo que hay adentro también se busca en el mapa', () => {
  const [first] = nearestTargets('elytra', '1.21.60');
  assert.deepEqual([first.id, first.want], ['end_city', 'ship']);
  assert.deepEqual(nearestTargets('herrero', '1.21.60').map((r) => r.want), ['weaponsmith']);
});

test('un tema que la versión del mundo no tiene va al final y dice desde cuál existe', () => {
  const topics = (text, gameVersion) => search(text, { ...world, gameVersion }).topics;
  const last = topics('lanza', '1.21.60').at(-1);
  assert.equal(last.params.item, 'spear');
  assert.match(topicMeta(last, '1.21.60'), /existe desde la 1\.21\.130\.$/);
  assert.equal(topicMeta(last, '1.21.130'), last.meta);
  assert.equal(topicMeta(last, null), last.meta, 'sin versión anotada, como en las guías: la más nueva');
  for (const [text, old] of [['copper', '1.16'], ['congelacion', '26.50'], ['disco', '1.20'], ['maza', '1.20.80']]) {
    const lacks = topics(text, old).map((entry) => topicMeta(entry, old) !== entry.meta);
    assert.deepEqual(lacks, [...lacks].sort(), text);
  }
  assert.match(topicMeta(topics('ancient city', '1.18.30').find((entry) => entry.params.trip === 'ancient_city'), '1.18.30'), /solo con su experimento/);
});

test('con un error de dedo se propone lo que se quiso escribir, si con eso sale algo', () => {
  const guess = (text, w = world) => guessHome(text, { world: w, caps: DESKTOP_CAPABILITIES });
  assert.equal(guess('aldeaa'), 'aldea');
  assert.equal(guess('naufrajio'), 'naufragio');
  assert.equal(guess('aldea'), null);
  assert.equal(guess('184 -96'), null, 'son coordenadas');
  assert.equal(guess('cuevas de hilo'), null, 'esa generación no las tiene');
});
