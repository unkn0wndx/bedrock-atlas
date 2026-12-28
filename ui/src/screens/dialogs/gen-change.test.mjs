import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadEngine } from '../../../../engine/index.mjs';
import { createMapService } from '../../map/tiles.mjs';
import { countOrphans, orphansText } from './gen-change.js';

test('cuenta las marcas de todas las dimensiones que se quedarían sin estructura', async () => {
  const marks = {
    overworld: [{ type: 'village', predX: 1, predZ: 1 }, { type: 'village', predX: 2, predZ: 2 }, { type: 'igloo', predX: 3, predZ: 3 }, { type: 'dungeon', predX: 9, predZ: 9, added: true }],
    nether: [{ type: 'fortress', predX: 4, predZ: 4 }],
    end: [],
  };
  const known = { vieja: [1, 2, 4], nueva: [1, 4] }; // la 3 ya no coincide hoy
  const calls = [];
  const check = async (dim, gen, list) => {
    calls.push(`${dim}:${gen}`);
    return list.map((m) => known[gen].includes(m.predX));
  };
  assert.deepEqual(await countOrphans({ listMarks: async (dim) => marks[dim], check, from: 'vieja', to: 'nueva' }), { total: 4, orphans: 2, already: 1 });
  assert.deepEqual(calls.sort(), ['nether:nueva', 'nether:vieja', 'overworld:nueva', 'overworld:vieja'], 'sin marcas no se pregunta');
});

test('con el motor de verdad coincide con lo que el mapa va a mostrar', async () => {
  const engine = await loadEngine();
  const service = createMapService(engine);
  const seed = '4242';
  const rect = { x0: -4000, z0: -4000, x1: 4000, z1: 4000 };
  const at = (genVersion) => service.handle('structures', { world: { seed, genVersion }, dim: 'overworld', types: ['village', 'trial_chambers'], rect }).result;
  const [today, next] = [at('1.20'), at('26.60')];
  const list = Object.entries(today).flatMap(([type, points]) => points.map((p) => ({ type, predX: p.x, predZ: p.z })));
  const stays = (m) => next[m.type].some((p) => p.x === m.predX && p.z === m.predZ);
  const result = await countOrphans({
    listMarks: async (dim) => (dim === 'overworld' ? list : []),
    check: async (dim, genVersion, marks) => service.handle('checkMarks', { world: { seed, genVersion }, dim, marks }).result,
    from: '1.20',
    to: '26.60',
  });
  assert.ok(list.length > 10);
  assert.deepEqual(result, { total: list.length, orphans: list.filter((m) => !stays(m)).length, already: 0 });
  service.dispose();
});

test('lo dice en una frase', () => {
  assert.equal(orphansText({ total: 41, orphans: 3, already: 0 }), '3 de tus 41 marcas quedarían sin estructura.');
  assert.equal(orphansText({ total: 41, orphans: 1, already: 0 }), '1 de tus 41 marcas quedaría sin estructura.');
  assert.equal(orphansText({ total: 41, orphans: 3, already: 1 }), '3 de tus 41 marcas quedarían sin estructura (1 ya está así hoy).');
  assert.equal(orphansText({ total: 41, orphans: 2, already: 2 }), '2 de tus 41 marcas quedarían sin estructura, igual que hoy.');
  assert.equal(orphansText({ total: 41, orphans: 1, already: 1 }), '1 de tus 41 marcas quedaría sin estructura, igual que hoy.');
  assert.equal(orphansText({ total: 6, orphans: 6, already: 0 }), 'Tus 6 marcas quedarían sin estructura.');
  assert.equal(orphansText({ total: 6, orphans: 6, already: 6 }), 'Tus 6 marcas quedarían sin estructura, igual que hoy.');
  assert.equal(orphansText({ total: 6, orphans: 6, already: 2 }), 'Tus 6 marcas quedarían sin estructura (2 ya están así hoy).');
  assert.match(orphansText({ total: 41, orphans: 0, already: 0 }), /41 marcas se quedan igual/);
  assert.match(orphansText({ total: 1, orphans: 0, already: 0 }), /^Tu marca se queda igual/);
  assert.equal(orphansText({ total: 1, orphans: 1, already: 0 }), 'Tu marca quedaría sin estructura.');
  assert.equal(orphansText({ total: 1, orphans: 1, already: 1 }), 'Tu marca quedaría sin estructura, igual que hoy.');
  assert.match(orphansText({ total: 0, orphans: 0, already: 0 }), /Todavía no tienes/);
});
