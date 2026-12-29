import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchTypes, notYetFound, parseCoords, resultTitle, typeSections, visibleOfType, withoutListed } from './map-search.mjs';
import { toItem } from './marks.mjs';
import { STRUCTURE_TYPES } from './structure-types.mjs';
import { perLanguage } from '../../../core/i18n/index.mjs';

const ALL = perLanguage(() => Object.keys(STRUCTURE_TYPES()));

test('coordenadas escritas de varias formas', () => {
  const p = { x: 184, y: null, z: -96 };
  for (const text of ['184 -96', '184,-96', ' 184 , -96 ', '184, -96', 'x 184 z -96', 'X: 184, Z: -96', 'X 184 · Z -96', '184 ~ -96', '(184, -96)', '184 / -96', '+184 \u221296', 'x184 z-96']) {
    assert.deepEqual(parseCoords(text), p, text);
  }
  for (const text of ['184, 70, -96', '184 70 -96', 'X 184 Y 70 Z -96', 'Posición: 184, 70, -96', '184.7 70 -95.2']) {
    assert.deepEqual(parseCoords(text), { ...p, y: 70 }, text);
  }
  assert.deepEqual(parseCoords('0 -0'), { x: 0, y: null, z: 0 });
});

test('lo que no son coordenadas no se toma como si lo fueran', () => {
  for (const text of ['', '184', '-96', 'aldea', 'aldea 2', '2 aldeas', 'cofre 12 34', '1 2 3 4', '184 -', '184-96', '99999999 5', null, undefined]) {
    assert.equal(parseCoords(text), null, String(text));
  }
});

test('los tipos se buscan en español, sin acentos, en plural y por otros nombres', () => {
  assert.deepEqual(matchTypes('naufragio', ALL()), ['shipwreck']);
  assert.deepEqual(matchTypes('Naufragios', ALL()), ['shipwreck']);
  assert.deepEqual(matchTypes('ALDEAS', ALL()), ['village']);
  assert.deepEqual(matchTypes('iglu', ALL()), ['igloo']);
  assert.deepEqual(matchTypes('mansiones', ALL()), ['mansion']);
  assert.deepEqual(matchTypes('camaras de desafio', ALL()), ['trial_chambers']);
  assert.deepEqual(matchTypes('ruinas oce', ALL()), ['ocean_ruin']);
  assert.deepEqual(matchTypes('templo desierto', ALL()), ['desert_pyramid']);
  assert.deepEqual(matchTypes('piramide', ALL()), ['desert_pyramid', 'jungle_pyramid']);
  assert.deepEqual(matchTypes('village', ALL()), ['village']);
  assert.ok(matchTypes('fortaleza', ALL()).includes('stronghold'));
  assert.deepEqual(matchTypes('al', ALL()), [], 'muy corto');
  assert.deepEqual(matchTypes('de la', ALL()), []);
  assert.deepEqual(matchTypes('diamantes', ALL()), []);
});

const items = [toItem('village', 500, 0), toItem('village', -40, 30), toItem('igloo', 0, 0), toItem('village', 100, 0)];
const map = { types: ['village', 'igloo', 'mineshaft', 'monument', 'shipwreck'], enabled: new Set(['village', 'igloo', 'mineshaft', 'monument']), farTypes: new Set(['mineshaft']), items, center: { x: 0, z: 0 } };

test('las de un tipo a la vista van de la más cercana al centro a la más lejana', () => {
  assert.deepEqual(
    visibleOfType(items, 'village', map.center).map((r) => [r.kind, r.item.x, r.distance]),
    [['structure', -40, 50], ['structure', 100, 100], ['structure', 500, 500]],
  );
});

test('cada tipo dice qué hay, o por qué no se ve', () => {
  const [v] = typeSections('aldea', map);
  assert.deepEqual([v.type, v.label, v.state, v.total, v.note], ['village', 'Aldea', 'visible', 3, null]);
  const state = (text) => typeSections(text, map).map((s) => [s.type, s.state, s.action]);
  assert.deepEqual(state('monumento'), [['monument', 'none', 'find']]);
  assert.deepEqual(state('mina'), [['mineshaft', 'far', 'find']]);
  assert.deepEqual(state('naufragio'), [['shipwreck', 'hidden', 'show-type']]);
  assert.deepEqual(state('bastion'), [['bastion_remnant', 'elsewhere', 'find']]);
  const [bastion] = typeSections('bastion', map);
  assert.deepEqual([bastion.dim, bastion.note], ['nether', 'Está en el Nether.']);
  assert.ok(!typeSections('portal del end', map).some((s) => s.type === 'end_gateway'), 'el motor no los calcula');
  assert.deepEqual(typeSections('aldea', { ...map, types: [] }), [], 'mientras carga el motor no dice nada');
});

test('en un mundo hecho a mano dice que la semilla no sabe, y se puede buscar igual', () => {
  const custom = { ...map, onlyMarked: true };
  const [monument] = typeSections('monumento', custom);
  assert.deepEqual([monument.state, monument.action], ['none', 'find']);
  assert.match(monument.note, /no salió de su semilla/);
  assert.equal(typeSections('aldea', custom)[0].total, 3, 'las que ya marcaste salen');
});

test('un tipo que se llama igual en dos dimensiones se dice con el de aquí', () => {
  // "nether" solo coincide con el nombre del motor del portal en ruinas del Nether.
  const here = { ...map, types: [...map.types, 'ruined_portal'], enabled: new Set([...map.enabled, 'ruined_portal']), items: [toItem('ruined_portal', 30, 40)] };
  const sections = typeSections('nether', here);
  assert.deepEqual(sections.map((s) => [s.type, s.state]), [['ruined_portal', 'visible'], ['fortress', 'elsewhere']]);
});

test('muchas de un tipo: se listan las más cercanas y se dice cuántas faltan', () => {
  const many = Array.from({ length: 8 }, (_, i) => toItem('village', i * 100, 0));
  const [s] = typeSections('aldea', { ...map, items: many });
  assert.equal(s.results.length, 5);
  assert.equal(s.total, 8);
  assert.equal(s.note, 'Y 3 más en esta parte del mapa.');
});

test('los resultados de notas salen con el nombre en español y sin repetir los de su tipo', () => {
  assert.equal(resultTitle({ kind: 'mark', type: 'village', title: 'village' }), 'Aldea');
  assert.equal(resultTitle({ kind: 'marker', title: 'Mi aldea' }), 'Mi aldea');
  const found = [
    { kind: 'marker', title: 'Mi aldea', x: -40, z: 30 },
    { kind: 'mark', type: 'village', title: 'village', x: -40, z: 30 },
    { kind: 'mark', type: 'village', title: 'village', x: 9000, z: 0 },
  ];
  assert.deepEqual(withoutListed(found, typeSections('aldea', map)).map((r) => [r.kind, r.x]), [['marker', -40], ['mark', 9000]]);
});

test('con la palabra corregida solo se agrega lo que no había salido', () => {
  const farm = { kind: 'marker', markerId: 'a', title: 'Granja', dim: 'overworld', x: 1, z: 2 };
  const home = { kind: 'marker', markerId: 'b', title: 'Casa', dim: 'overworld', x: 1, z: 2 };
  const village = { kind: 'mark', type: 'village', dim: 'overworld', x: 1, z: 2 };
  assert.deepEqual(notYetFound([farm, home, village], [{ ...farm }]), [home, village]);
  assert.deepEqual(notYetFound([village], [village]), []);
  assert.deepEqual(notYetFound([farm], []), [farm]);
});
