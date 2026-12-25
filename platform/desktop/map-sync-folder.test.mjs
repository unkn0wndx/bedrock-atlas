// La carpeta de sincronización de la PC para los datos de los mapas reales: discos de verdad en una carpeta
// temporal, como dos PC con OneDrive.

import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, rmdirSync, statSync, unlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { createMemoryStore } from '../../core/real-map/store.mjs';
import { KEEP_UNUSED_MS, createRealMapSync, encodeMapFile, mapFileName, syncFileName } from '../../core/sync/index.mjs';
import { MAP_A, putMap, sampleMap } from '../../core/sync/real-map-sync.test-helper.mjs';
import { createMapFolder, readOtherDevices, watchOtherDevices } from './sync-folder.mjs';

const PC = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const root = mkdtempSync(join(tmpdir(), 'atlas-map-sync-'));
after(() => rmSync(root, { recursive: true, force: true }));
let count = 0;
const newFolder = () => {
  const dir = join(root, `Carpeta ${++count}`, 'Sincronización');
  mkdirSync(dir, { recursive: true });
  return dir;
};

function device(deviceId, wanted) {
  const store = createMemoryStore();
  const maps = createRealMapSync({ store });
  const arrived = [];
  const round = (dir, more = {}) => maps.run(createMapFolder(dir, { retries: [20, 80, 200] }), { deviceId, wanted: async () => wanted, onArrived: (id) => arrived.push(id), remotes: [], ...more });
  return { store, maps, arrived, round };
}

test('escribe completo y sin dejar temporales, lista, lee y borra', async () => {
  const dir = newFolder();
  const place = createMapFolder(dir);
  const name = mapFileName(MAP_A, 1);
  await place.write(name, '{"a":1}');
  await place.write(name, '{"a":22}');
  assert.deepEqual(readdirSync(dir), [name]);
  writeFileSync(join(dir, syncFileName(OTHER)), '{}');
  writeFileSync(join(dir, 'fotos.zip'), 'x');
  writeFileSync(join(dir, mapFileName(MAP_A, 2)), ''); // vacío: como si no estuviera
  mkdirSync(join(dir, mapFileName(MAP_A, 3)));
  const files = await place.list();
  assert.deepEqual(files.map((f) => f.name).sort(), [name, syncFileName(OTHER)].sort());
  const listed = files.find((f) => f.name === name);
  assert.equal(listed?.size, 8);
  assert.ok(Math.abs((listed?.lastModified ?? 0) - Date.now()) < 60_000);
  assert.equal(await place.read(name, null), '{"a":22}');
  await place.remove?.(/** @type {any} */ (listed));
  await place.remove?.(/** @type {any} */ (listed));
  assert.equal(existsSync(join(dir, name)), false);
});

test('los errores se dicen en palabras simples, y nunca crea la carpeta', async () => {
  const gone = join(root, 'no está');
  const place = createMapFolder(gone, { retries: [1] });
  await assert.rejects(place.list(), (e) => /No se encuentra la carpeta de sincronización/.test(e.message) && !/ENOENT/.test(e.message));
  await assert.rejects(place.write(mapFileName(MAP_A, 1), 'x'), /No se encuentra la carpeta de sincronización/);
  assert.equal(existsSync(gone), false);
  await assert.rejects(createMapFolder(newFolder()).read(mapFileName(MAP_A, 1), null), { code: 'NOT_FOUND' });

  // Algo que Windows no deja abrir ni reemplazar: lo mismo que cuando la nube tiene el archivo ocupado.
  const dir = newFolder();
  const name = mapFileName(MAP_A, 1);
  mkdirSync(join(dir, name));
  writeFileSync(join(dir, name, 'x'), 'x');
  const busy = createMapFolder(dir, { retries: [1] });
  await assert.rejects(busy.write(name, 'x'), (e) => e.code === 'LOCKED' && /El archivo está ocupado/.test(e.message));
  await assert.rejects(busy.read(name, null), { code: 'LOCKED' });
  assert.deepEqual(readdirSync(dir), [name], 'sin temporales');
});

test('si la carpeta no contesta, se deja de esperar', async (t) => {
  const dir = newFolder();
  writeFileSync(join(dir, mapFileName(MAP_A, 1)), 'x');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const reading = createMapFolder(dir, { limitMs: 60_000 }).read(mapFileName(MAP_A, 1), null);
  t.mock.timers.tick(60_000); // antes de que el disco alcance a contestar, por rápido que sea
  await assert.rejects(reading, { code: 'TIMEOUT', message: /tardó demasiado/ });
});

test('dos PC se pasan un mapa por la carpeta, y los archivos de los dispositivos no se tocan', async () => {
  const dir = newFolder();
  const map = sampleMap(MAP_A, 3, 1_500_000); // de un tamaño como los de verdad
  const pc = device(PC, [MAP_A]);
  await putMap(pc.store, map);
  writeFileSync(join(dir, syncFileName(PC)), 'de la PC');
  await pc.round(dir);
  assert.deepEqual(pc.maps.status(), { realMaps: null, realMapsError: null });
  assert.equal(readdirSync(dir).filter((n) => n.startsWith('atlas-map-')).length, 4);
  assert.ok(statSync(join(dir, mapFileName(MAP_A, 1))).size > 2_000_000);

  const other = device(OTHER, [MAP_A]);
  await other.round(dir);
  assert.deepEqual(other.arrived, [MAP_A]);
  for (const [n, bytes] of map.files.entries()) assert.deepEqual(await other.store.read(MAP_A, n), bytes);
  assert.equal(readFileSync(join(dir, syncFileName(PC)), 'utf8'), 'de la PC');
  // La lectura normal de la carpeta no los ve como dispositivos.
  assert.deepEqual(readOtherDevices(dir, OTHER).map((e) => e.deviceId), [PC]);
});

test('al mirar la carpeta avisa con el índice de un mapa, no con cada archivo', async () => {
  const dir = newFolder();
  let seen = 0;
  const watcher = watchOtherDevices(dir, PC, () => seen++);
  const place = createMapFolder(dir);
  const pause = () => new Promise((done) => setTimeout(done, 200));
  try {
    await place.write(mapFileName(MAP_A, 1), 'x');
    writeFileSync(join(dir, syncFileName(PC)), 'x');
    await pause();
    assert.equal(seen, 0);
    await place.write(mapFileName(MAP_A, 0), 'x');
    for (let i = 0; i < 20 && !seen; i++) await pause();
    assert.ok(seen > 0);
  } finally {
    watcher?.stop();
  }
});

test('con un archivo ocupado pasan los demás, y el índice espera', async () => {
  const dir = newFolder();
  const pc = device(PC, [MAP_A]);
  await putMap(pc.store, sampleMap(MAP_A));
  const busy = join(dir, mapFileName(MAP_A, 2));
  mkdirSync(busy);
  writeFileSync(join(busy, 'x'), 'x');
  await pc.round(dir);
  assert.deepEqual(readdirSync(dir).sort(), [1, 2, 3].map((n) => mapFileName(MAP_A, n)));
  assert.match(pc.maps.status().realMapsError ?? '', /El archivo está ocupado/);
  unlinkSync(join(busy, 'x'));
  rmdirSync(busy);
  await pc.round(dir, { force: true });
  assert.deepEqual(readdirSync(dir).sort(), [0, 1, 2, 3].map((n) => mapFileName(MAP_A, n)));
  assert.equal(pc.maps.status().realMapsError, null);
});

test('la limpieza espera a ver a otro dispositivo: los archivos pueden venir en camino', async () => {
  const dir = newFolder();
  const map = sampleMap(MAP_A);
  const old = new Date(Date.now() - KEEP_UNUSED_MS - 60_000);
  for (const [n, bytes] of map.files.entries()) {
    const path = join(dir, mapFileName(MAP_A, n));
    writeFileSync(path, encodeMapFile(MAP_A, n, bytes));
    utimesSync(path, old, old);
  }
  const pc = device(PC, []);
  await pc.round(dir);
  assert.equal(readdirSync(dir).length, 4);
  writeFileSync(join(dir, syncFileName(OTHER)), '{}');
  await pc.round(dir, { remotes: [{ deviceId: OTHER, state: /** @type {any} */ ({ worlds: [] }) }] });
  assert.deepEqual(readdirSync(dir), [syncFileName(OTHER)]);
});
