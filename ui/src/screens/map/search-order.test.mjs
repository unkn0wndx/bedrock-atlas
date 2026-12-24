import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aroundMatch, nameScore, orderResults } from './search-order.mjs';

const marker = (title, snippet = null) => ({ kind: 'marker', title, snippet });
const village = { type: 'village', label: 'Aldea', results: [{ kind: 'structure', item: { type: 'village' } }] };
const kinds = ({ blocks }) => blocks.map((b) => (b.kind === 'saved' ? b.results.map((r) => r.title) : b.section.label));

test('nameScore: exacto, parecido o nada, sin acentos ni plurales', () => {
  assert.equal(nameScore('aldeas', 'Aldea'), 3);
  assert.equal(nameScore('BASE', 'base '), 3);
  assert.equal(nameScore('aldea', 'Aldea del norte'), 2);
  assert.equal(nameScore('ald', 'Aldea'), 2);
  assert.equal(nameScore('aldea', 'Granja de hierro'), 0);
  assert.equal(nameScore('баз', 'Моя база'), 2, 'otro alfabeto');
  assert.equal(nameScore('', 'Aldea'), 0);
});

test('lo que solo coincide por su nota va al final y Enter no lo abre primero', () => {
  const farm = marker('Granja de hierro', 'Funciona con tres aldeanos');
  const r = orderResults('aldea', [farm, marker('Aldea del norte')], [village]);
  assert.deepEqual(kinds(r), ['Aldea', ['Aldea del norte']]);
  assert.deepEqual(r.notes, [farm]);
  assert.equal(r.first, village.results[0]);
});

test('un marcador con el nombre exacto va antes que el tipo', () => {
  const mine = marker('Aldea');
  const r = orderResults('aldea', [mine], [village]);
  assert.deepEqual(kinds(r), [['Aldea'], 'Aldea']);
  assert.equal(r.first, mine);
});

test('un tipo que coincide por otra palabra va después de los nombres', () => {
  const temple = { label: 'Templo del desierto', results: [{ kind: 'structure' }] };
  const r = orderResults('piramide', [marker('Mi pirámide')], [temple]);
  assert.deepEqual(kinds(r), [['Mi pirámide'], 'Templo del desierto']);
});

test('las marcas se comparan por el nombre de su estructura', () => {
  const mark = { kind: 'mark', type: 'village', title: 'village', snippet: 'tiene herrero' };
  assert.deepEqual(orderResults('aldea', [mark], []).notes, []);
  assert.deepEqual(orderResults('herrero', [mark], []).notes, [mark]);
});

test('sin ninguna del tipo a la vista, Enter no abre una nota en su lugar', () => {
  const farm = marker('Granja de hierro', 'Funciona con tres aldeanos');
  const hidden = { ...village, results: [] };
  assert.equal(orderResults('aldea', [farm], [hidden]).first, null);
  assert.equal(orderResults('aldea', [farm, marker('Aldea vieja')], [hidden]).first.title, 'Aldea vieja');
  assert.equal(orderResults('aldeanos', [farm], []).first, farm);
  assert.equal(orderResults('nada', [], []).first, null);
});

test('aroundMatch: la nota empieza cerca de lo que se buscó', () => {
  assert.equal(aroundMatch('Funciona con tres aldeanos', 'aldea'), 'Funciona con tres aldeanos', 'cabe entera');
  const long = 'Tres aldeanos en la entrada. Cofre del sótano: libros, cobre y DIAMÁNTES azules';
  assert.equal(aroundMatch(long, 'aldea'), long, 'ya está al principio');
  assert.equal(aroundMatch(long, 'diamantes'), '…libros, cobre y DIAMÁNTES azules');
  assert.equal(aroundMatch('Una nota sin eso', 'cobre'), 'Una nota sin eso');
  const lake = 'La sala grande tiene un lago de lava y detrás hay una escalera que baja';
  assert.equal(aroundMatch(lake, 'la go'), lake, 'con la primera palabra al principio');
  assert.equal(aroundMatch(null, 'cobre'), null);
});
