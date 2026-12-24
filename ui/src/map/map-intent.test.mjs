import assert from 'node:assert/strict';
import { test } from 'node:test';
import { INTENT_LAYERS, deathDraft, findIntent, intentDim, intentNotice, intentStart, targetProblem } from './map-intent.mjs';
import { startTool } from './map-tools.mjs';

const fortress = findIntent({ kind: 'structure', id: 'fortress', dim: 'nether' });

test('el mapa pasa a la dimensión que pide, o a una donde la herramienta sirva', () => {
  assert.equal(intentDim(fortress, 'overworld'), 'nether');
  assert.equal(intentDim({ type: 'tool', tool: 'slime' }, 'nether'), 'overworld');
  assert.equal(intentDim({ type: 'tool', tool: 'here' }, 'end'), 'end');
  assert.equal(intentDim({ type: 'marker' }, 'nether'), 'nether');
});

test('"Lo más cercano" abre con lo que se busca, sin cambiar desde dónde', () => {
  const open = startTool('nearest', { origin: { x: 1, z: 2 }, originId: 'me' });
  const near = intentStart(fortress)(open);
  assert.deepEqual([near.target, near.origin, near.originId], [{ kind: 'structure', id: 'fortress' }, { x: 1, z: 2 }, 'me']);
  assert.equal(intentStart({ type: 'tool', tool: 'portals' }), undefined);
});

test('avisa si la generación del mundo no tiene lo que se busca', () => {
  const here = { dim: 'overworld', genVersion: '1.18', types: ['village'] };
  assert.equal(targetProblem({ kind: 'structure', id: 'village' }, here), null);
  assert.match(targetProblem({ kind: 'structure', id: 'trial_chambers' }, here), /1\.18.*Cámaras de desafío/);
  assert.match(targetProblem({ kind: 'biome', id: 'cherry_grove' }, here), /Arboleda de cerezos/);
  assert.equal(targetProblem({ kind: 'biome', id: 'cherry_grove' }, { ...here, genVersion: '1.21.60' }), null);
});

test('una capa se prende donde existe, y se dice cómo quitarla', () => {
  assert.equal(intentDim({ type: 'layer', layer: 'slimes' }, 'nether'), 'overworld');
  assert.equal(intentDim({ type: 'layer', layer: 'grid' }, 'nether'), 'nether');
  for (const layer of Object.keys(INTENT_LAYERS())) assert.match(intentNotice({ type: 'layer', layer }), /en Filtros/);
  assert.equal(intentNotice({ type: 'filters' }), null);
});

test('"Morí aquí" abre con tu última posición y pide revisarla; sin ella, X y Z vacías', () => {
  const now = new Date(2026, 11, 23, 15, 42);
  const known = deathDraft({ dim: 'nether', x: 20, z: -8 }, 'overworld', now);
  assert.deepEqual([known.dim, known.x, known.z, known.icon, known.color], ['nether', 20, -8, 'skull', 'red']);
  assert.match(known.name, /^Morí aquí \(23 dic, 15:42\)$/);
  assert.match(known.hint, /cámbialas/);
  const unknown = deathDraft(null, 'overworld', now);
  assert.deepEqual([unknown.dim, unknown.x, unknown.z], ['overworld', null, null]);
  // Desde el menú de un punto: ese punto, aunque "Tú" esté en otro lado.
  const point = deathDraft({ dim: 'nether', x: 20, z: -8 }, 'overworld', now, { x: 5, z: 6 });
  assert.deepEqual([point.dim, point.x, point.z, point.hint], ['overworld', 5, 6, null]);
});

test('una condición que esa generación no sabe se quita, y se avisa', () => {
  const ship = findIntent({ kind: 'structure', id: 'end_city', dim: 'end', want: 'ship' });
  const open = startTool('nearest', { origin: { x: 0, z: 0 } });
  assert.deepEqual(intentStart(ship, '1.21.60')(open).target, { kind: 'structure', id: 'end_city', want: 'ship' });
  assert.equal(intentNotice(ship, '1.21.60'), null);
  assert.deepEqual(intentStart(ship, '1.17')(open).target, { kind: 'structure', id: 'end_city' });
  assert.match(intentNotice(ship, '1.17'), /generación 1\.17/);
});
