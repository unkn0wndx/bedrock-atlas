import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMockAtlas } from '../../api/mock.js';
import { countContents } from './remove-world.js';

test('cuenta lo que se pierde al borrar un mundo, sin las marcas vacías', async () => {
  const atlas = createMockAtlas({ empty: true });
  const world = await atlas.worlds.add({ name: 'Faro', seed: '1', platform: 'playstation', gameVersion: '26.60' });
  assert.deepEqual(await countContents(atlas, world), { marks: 0, markers: 0, snapshots: 0 });

  const mark = (dim, predX, data) => atlas.marks.set(world.id, { dim, type: 'village', predX, predZ: 0, genVersion: '26.60', ...data });
  await mark('overworld', 1, { status: 'found' });
  await mark('overworld', 2, { status: 'unchecked', note: 'volver con mapa' });
  await mark('overworld', 3, { status: 'unchecked' }); // deshizo el estado: ya no dice nada
  await mark('nether', 4, { status: 'missing' });
  await atlas.markers.create(world.id, { dim: 'overworld', category: 'base', name: 'Casa', x: 0, y: 64, z: 0 });
  assert.deepEqual(await countContents(atlas, await atlas.worlds.get(world.id)), { marks: 3, markers: 1, snapshots: 0 });
});
