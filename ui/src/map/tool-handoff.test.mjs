import assert from 'node:assert/strict';
import { test } from 'node:test';
import { handoffFocus, netherHandoff, slimeHandoff, toolFromHandoff } from './tool-handoff.mjs';

test('el atajo por el Nether viaja de Herramientas al mapa con sus puntos y marcadores', () => {
  const params = netherHandoff('w1', { from: { x: 120, z: -120 }, to: { x: -240, z: 410 }, fromId: 'base', toId: null });
  assert.deepEqual(params, {
    worldId: 'w1',
    tool: { id: 'nether', from: { x: 120, z: -120 }, to: { x: -240, z: 410 }, fromId: 'base', toId: null },
  });
  assert.deepEqual(toolFromHandoff(params, 'w1'), {
    id: 'nether',
    from: { x: 120, z: -120 },
    to: { x: -240, z: 410 },
    fromId: 'base',
    toId: null,
    waiting: null,
  });
  assert.deepEqual(handoffFocus(toolFromHandoff(params, 'w1')), [{ x: 120, z: -120 }, { x: -240, z: 410 }]);
});

test('un punto que no se pudo leer en la tarjeta se pide en el mapa', () => {
  const params = netherHandoff('w1', { from: { x: 10, z: null }, to: { x: 5, z: 6 }, fromId: 'x', toId: 'y' });
  assert.equal(params.tool.from, null);
  assert.equal(params.tool.fromId, null, 'sin punto no va el marcador');
  const tool = toolFromHandoff(params, 'w1');
  assert.equal(tool.from, null);
  assert.deepEqual(tool.to, { x: 5, z: 6 });
  assert.equal(tool.toId, 'y');
  assert.equal(tool.waiting, 'from');
  const empty = toolFromHandoff(netherHandoff('w1', { from: null, to: null }), 'w1');
  assert.equal(empty.waiting, 'from');
  assert.deepEqual(handoffFocus(empty), []);
});

test('el chunk de slimes viaja con su punto', () => {
  assert.deepEqual(slimeHandoff('w1', { x: -0, z: 48 }), { worldId: 'w1', tool: { id: 'slime', origin: { x: 0, z: 48 } } });
  assert.deepEqual(toolFromHandoff(slimeHandoff('w1', { x: 1744, z: 48 }), 'w1'), { id: 'slime', origin: { x: 1744, z: 48 }, waiting: null });
  assert.deepEqual(toolFromHandoff(slimeHandoff('w1', null), 'w1'), { id: 'slime', origin: null, waiting: 'origin' });
  assert.deepEqual(handoffFocus(toolFromHandoff(slimeHandoff('w1', { x: 1, z: 1 }), 'w1')), []);
});

test('el mapa ignora lo que no es para este mundo o no se entiende', () => {
  assert.equal(toolFromHandoff(null, 'w1'), null);
  assert.equal(toolFromHandoff({ worldId: 'w1' }, 'w1'), null);
  assert.equal(toolFromHandoff(slimeHandoff('w2', { x: 1, z: 1 }), 'w1'), null, 'otro mundo');
  assert.equal(toolFromHandoff({ worldId: 'w1', tool: { id: 'otra' } }, 'w1'), null);
  assert.equal(toolFromHandoff({ worldId: 'w1', tool: 'slime' }, 'w1'), null);
  const odd = toolFromHandoff({ worldId: 'w1', tool: { id: 'nether', from: { x: 1.5, z: 2 }, to: { x: 'a', z: 3 }, fromId: 7 } }, 'w1');
  assert.deepEqual([odd.from, odd.to, odd.fromId, odd.waiting], [null, null, null, 'from']);
});
