import assert from 'node:assert/strict';
import { appendFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { LOG_READ_EVERY_MS, createPlayerReader, shouldRead, withSaveTime, worldStamp } from './local-player.mjs';
import { log, playerNbt } from '../../core/real-map/world.test-helper.mjs';
import { readWorldPlayer } from './real-map/read.mjs';

const root = mkdtempSync(join(tmpdir(), 'atlas-player-'));
after(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }));

const T0 = Date.parse('2026-12-28T10:00:00.000Z');
const at = (x, savedAt = T0, extra = {}) => ({ dim: 'overworld', x, y: 64, z: 0, bed: null, savedAt: new Date(savedAt).toISOString(), ...extra });
const stamp = (level, log = 'a', loggedAt = T0) => ({ level, log, loggedAt });

test('la base se lee otra vez solo si el juego guardó algo', () => {
  const known = { stamp: stamp('1'), readAt: T0, player: at(0) };
  assert.equal(shouldRead(undefined, stamp('1'), T0), true, 'la primera vez');
  assert.equal(shouldRead(known, stamp('1'), T0 + 3_600_000), false, 'nada cambió');
  assert.equal(shouldRead(known, stamp('2'), T0 + 1), true, 'guardó el mundo');
  assert.equal(shouldRead(known, stamp('1', 'b'), T0 + LOG_READ_EVERY_MS - 1), false, 'solo anotó terreno: puede esperar');
  assert.equal(shouldRead(known, stamp('1', 'b'), T0 + LOG_READ_EVERY_MS), true);
  assert.equal(shouldRead(known, null, T0), true, 'sin poder ver los archivos, que lo diga la lectura');
});

test('la hora es la del guardado que trajo esa posición', () => {
  const known = { stamp: stamp('1'), readAt: T0 + 5_000, player: at(0) };
  assert.equal(withSaveTime(undefined, at(0), stamp('1')).savedAt, at(0).savedAt);
  assert.equal(withSaveTime(known, null, stamp('1')), null);
  const later = at(50, T0 + 60_000);
  assert.deepEqual(withSaveTime(known, later, stamp('2')), later, 'level.dat ya lo dice');
  // Se movió y level.dat no cambió: fue después de la lectura anterior.
  assert.equal(withSaveTime(known, at(50), stamp('1', 'b', T0 + 20_000)).savedAt, at(0, T0 + 20_000).savedAt);
  assert.equal(withSaveTime(known, at(50), stamp('1', 'b', T0)).savedAt, at(0, T0 + 5_000).savedAt);
  assert.equal(withSaveTime(known, at(0), stamp('1', 'b', T0 + 20_000)).savedAt, at(0).savedAt, 'sin moverse, no se sabe si guardó');
});

test('pedirlo seguido casi nunca lee la base, y dos a la vez son la misma lectura', async () => {
  let time = T0;
  let now = stamp('1');
  let reads = 0;
  let place = at(0);
  const read = createPlayerReader(
    async () => {
      reads++;
      return place;
    },
    { now: () => time, stampOf: async () => now },
  );
  const [a, b] = await Promise.all([read('mundo'), read('mundo')]);
  assert.deepEqual([a, b, reads], [place, place, 1]);
  for (let i = 0; i < 20; i++) {
    time += 3_000;
    assert.deepEqual(await read('mundo'), place);
  }
  assert.equal(reads, 1);
  place = at(90, T0 + 70_000);
  now = stamp('2');
  assert.equal((await read('mundo')).x, 90);
  await read('otro');
  assert.equal(reads, 3, 'cada mundo lleva lo suyo');
});

test('si una lectura falla, la siguiente lo intenta otra vez', async () => {
  let broken = true;
  const read = createPlayerReader(
    async () => {
      if (broken) throw new Error('ocupado');
      return at(7);
    },
    { stampOf: async () => stamp('1') },
  );
  await assert.rejects(read('mundo'), /ocupado/);
  broken = false;
  assert.equal((await read('mundo')).x, 7);
});

test('con un mundo en el disco: sigue al jugador y no toca la carpeta', async () => {
  const folder = join(root, 'mundo');
  mkdirSync(join(folder, 'db'), { recursive: true });
  const key = new TextEncoder().encode('~local_player');
  const save = (x, sequence) => log([{ key, value: playerNbt({ pos: [x, 65.62, -8.5] }), sequence }]);
  writeFileSync(join(folder, 'level.dat'), 'nivel');
  writeFileSync(join(folder, 'db', '000009.log'), save(10.5, 1));
  let time = Date.now();
  let reads = 0;
  const read = createPlayerReader(
    (path) => {
      reads++;
      return readWorldPlayer(path);
    },
    { now: () => time },
  );
  const first = await read(folder);
  assert.deepEqual([first.x, first.y, first.z], [10, 64, -9]);
  await read(folder);
  assert.equal(reads, 1);

  // El juego anota en el mismo archivo, sin cambiar level.dat.
  appendFileSync(join(folder, 'db', '000009.log'), save(44.5, 2));
  time += LOG_READ_EVERY_MS;
  const tree = () => readdirSync(folder, { recursive: true }).map((f) => `${f}|${statSync(join(folder, f)).mtimeMs}`).sort();
  const before = tree();
  assert.equal((await read(folder)).x, 44);
  assert.equal(reads, 2);
  assert.deepEqual(tree(), before);

  // Y guarda el mundo completo.
  const saved = new Date(time + 90_000);
  utimesSync(join(folder, 'level.dat'), saved, saved);
  assert.equal((await read(folder)).savedAt, saved.toISOString());
  assert.equal(await worldStamp(join(root, 'nada')), null);
  assert.equal(await read(join(root, 'nada')), null);
});
