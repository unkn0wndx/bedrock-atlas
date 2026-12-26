import assert from 'node:assert/strict';
import { test } from 'node:test';
import { playerNbt } from '../real-map/world.test-helper.mjs';
import { readPlayer } from './player.mjs';

const NONE = -2147483648;

test('la posición es el bloque de los pies; sin cama no hay dónde reaparecer', () => {
  const nobody = { SpawnDimension: 3, SpawnBlockPositionX: NONE, SpawnBlockPositionY: NONE, SpawnBlockPositionZ: NONE, SpawnX: NONE, SpawnY: NONE, SpawnZ: NONE };
  assert.deepEqual(readPlayer(playerNbt({ pos: [4037.95, 103.62001037597656, -2570.84], dim: 0, ints: nobody })), { dim: 'overworld', x: 4037, y: 102, z: -2571, bed: null });
  assert.equal(readPlayer(playerNbt({ pos: [0.5, 65.62, 0.5], dim: 1 })).bed, null, 'tampoco si el mundo no trae los datos');
  assert.equal(readPlayer(playerNbt({ pos: [0.5, 65.62, 0.5], dim: 1 })).y, 64);
});

test('la cama puede estar en otra dimensión', () => {
  const bed = { SpawnDimension: 0, SpawnBlockPositionX: 12, SpawnBlockPositionY: 64, SpawnBlockPositionZ: -30, SpawnX: 13, SpawnY: 64, SpawnZ: -30 };
  assert.deepEqual(readPlayer(playerNbt({ pos: [1, 70, 1], dim: 2, ints: bed })), { dim: 'end', x: 1, y: 68, z: 1, bed: { dim: 'overworld', x: 12, y: 64, z: -30 } });
  const { SpawnX, SpawnY, SpawnZ, SpawnDimension } = bed;
  assert.deepEqual(readPlayer(playerNbt({ pos: [1, 70, 1], dim: 0, ints: { SpawnX, SpawnY, SpawnZ, SpawnDimension } })).bed, { dim: 'overworld', x: 13, y: 64, z: -30 });
});

test('lo que no se entiende se dice, no se inventa', () => {
  const good = playerNbt({ pos: [1, 70, 1], dim: 0 });
  for (const bad of [new Uint8Array(0), good.subarray(0, good.length - 12), playerNbt({ pos: [1, 70], dim: 0 }), playerNbt({ pos: [1, 70, 1], dim: 9 }), playerNbt({ pos: [NaN, 70, 1], dim: 0 }), playerNbt({ pos: [9e9, 70, 1], dim: 0 })]) {
    assert.throws(() => readPlayer(bad), /No se entendió dónde te quedaste/);
  }
});
