import assert from 'node:assert/strict';
import { test } from 'node:test';
import { intentStart } from './map-intent.mjs';
import { ME_ID, setBase, setNearest, startTool } from './map-tools.mjs';
import { forgetOrigin, forgetZone, rememberTool, toolChoice, unsavedZone } from './tool-memory.mjs';
import { setSize, startZone } from './zone-tool.mjs';

const village = { kind: 'structure', id: 'village' };
const open = (world, id, dim) => startTool(id, { origin: { x: 0, z: 0 }, originId: 'center', ...toolChoice(world, id, dim) });

test('lo que buscabas sigue al volver a abrir la herramienta, en su mundo y su dimensión', () => {
  rememberTool('a', setNearest(open('a', 'nearest', 'overworld'), { target: village, onlyUnchecked: true }), 'overworld');
  const again = open('a', 'nearest', 'overworld');
  assert.deepEqual([again.target, again.onlyUnchecked, again.at, again.origin], [village, true, 0, { x: 0, z: 0 }]);
  assert.equal(open('a', 'nearest', 'nether').target, null, 'en otra dimensión no se busca lo mismo');
  assert.equal(open('b', 'nearest', 'overworld').target, null);
});

test('lo que quieres cerca de tu base también', () => {
  rememberTool('a', setBase(open('a', 'base', 'overworld'), { wishes: [village], near: 250 }), 'overworld');
  const again = open('a', 'base', 'overworld');
  assert.deepEqual([again.wishes, again.near], [[village], 250]);
  assert.deepEqual(open('b', 'base', 'overworld').wishes, []);
});

test('las demás no recuerdan nada', () => {
  rememberTool('a', startTool('measure'), 'overworld');
  rememberTool('a', null, 'overworld');
  assert.deepEqual(toolChoice('a', 'measure', 'overworld'), {});
});

test('si una guía pide buscar algo, no hereda "Solo sin revisar"', () => {
  rememberTool('a', setNearest(open('a', 'nearest', 'overworld'), { target: village, onlyUnchecked: true }), 'overworld');
  const asked = intentStart({ type: 'tool', tool: 'nearest', target: { kind: 'structure', id: 'igloo' } }, '1.21.60')(open('a', 'nearest', 'overworld'));
  assert.deepEqual([asked.target.id, asked.onlyUnchecked], ['igloo', false]);
});

test('«Desde» sigue al volver de otra pantalla, pero empieza de nuevo si la cerraste', () => {
  const tool = { ...startTool('nearest', { origin: { x: 90, z: 5 }, originId: 'center' }), target: village };
  rememberTool('c', tool, 'overworld');
  assert.deepEqual(open('c', 'nearest', 'overworld').origin, { x: 90, z: 5 });
  forgetOrigin('c', 'nearest', 'overworld');
  assert.deepEqual([open('c', 'nearest', 'overworld').origin, open('c', 'nearest', 'overworld').target], [{ x: 0, z: 0 }, village]);
  rememberTool('c', { ...tool, originId: ME_ID }, 'overworld');
  assert.deepEqual(open('c', 'nearest', 'overworld').origin, { x: 0, z: 0 }, '«Tú» pudo cambiar de lugar');
});

test('una zona sin guardar sigue ahí al volver al mapa, hasta que se cierra', () => {
  const drawn = setSize(startZone(), 32, 32, { x: 0, z: 0 });
  rememberTool('mundo-z', drawn, 'overworld');
  rememberTool('mundo-z', null, 'overworld'); // así se abre el mapa otra vez
  assert.deepEqual(unsavedZone('mundo-z').zone, drawn.zone);
  assert.equal(unsavedZone('otro'), null);
  const back = startTool('zone', { dim: 'nether', draft: unsavedZone('mundo-z') });
  assert.deepEqual([back.dim, back.away.overworld.zone], ['nether', drawn.zone], 'si se vuelve en otra dimensión, sigue en la suya');
  forgetZone('mundo-z');
  assert.equal(unsavedZone('mundo-z'), null);
  rememberTool('mundo-z', drawn, 'overworld');
  rememberTool('mundo-z', startZone(), 'overworld');
  assert.equal(unsavedZone('mundo-z'), null, 'se quitó lo dibujado');
});
