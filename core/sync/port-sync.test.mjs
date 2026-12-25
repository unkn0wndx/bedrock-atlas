// Cuándo pasan los datos de los mapas reales con Google Drive o la carpeta del teléfono: bases de verdad en
// memoria y un Drive de mentira. Lo demás de createPortSync se prueba con los servicios (platform/).

import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createRepositories, migrate } from '../db/index.mjs';
import { createMemoryStore, readMapIndex } from '../real-map/store.mjs';
import { fakeGoogleDrive } from './google-drive.test-helper.mjs';
import { GOOGLE_PLACE, createGoogleDrivePort, createRealMapSync, mapFileName, readFolder, syncFileName } from './index.mjs';
import { createPortSync } from './port-sync.mjs';
import { MAP_A, MAP_B, putMap, sampleMap } from './real-map-sync.test-helper.mjs';

const PC = '11111111-1111-4111-8111-111111111111';
const PHONE = '22222222-2222-4222-8222-222222222222';
const START = Date.UTC(2026, 11, 24, 15);
const engine = { versions: [{ name: '1.21.60' }] };
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
/** Espera a que algo pase, sin depender de cuánto tarda la máquina. */
async function until(check, what) {
  for (let i = 0; i < 400; i++) {
    if (await check()) return;
    await wait(5);
  }
  assert.fail(`no pasó: ${what}`);
}

/** El Drive de mentira, con un gancho para detener o hacer fallar los pedidos de los mapas. */
function driveWithHook() {
  const drive = fakeGoogleDrive();
  const hook = { onMap: /** @type {(what: string) => any} */ (() => {}) };
  const fetch = async (url, init = {}) => {
    const id = /files\/(f\d+)/.exec(String(url))?.[1];
    const name = /atlas-map-[0-9a-f-]+\.json/.exec(String(init.body ?? ''))?.[0] ?? drive.files.find((f) => f.id === id)?.name;
    if (name?.startsWith('atlas-map-')) await hook.onMap(`${init.method ?? 'GET'} ${name}`);
    return drive.fetch(url, init);
  };
  const mapNames = () => drive.files.map((f) => f.name).filter((n) => n.startsWith('atlas-map-')).sort();
  return { drive, hook, fetch, mapNames };
}

let minutes = 0;

/** Un dispositivo conectado a Google. `realMaps: false`: como antes de los mapas reales. */
function device(cloud, deviceId, { realMaps = true, timing = {} } = {}) {
  const db = new DatabaseSync(':memory:');
  migrate(db);
  const now = () => new Date(START + ++minutes * 1000);
  const repos = createRepositories(db, { now });
  let tail = Promise.resolve();
  const exclusive = (fn) => {
    const run = tail.then(fn);
    tail = run.catch(() => {});
    return run;
  };
  const store = createMemoryStore();
  const maps = realMaps ? createRealMapSync({ store, now }) : null;
  const sync = createPortSync({
    google: createGoogleDrivePort({ getToken: async () => 'bueno', fetch: cloud.fetch }),
    deviceId,
    appVersion: '0.0.0',
    now,
    exclusive,
    repos: () => repos,
    getEngine: async () => engine,
    safetyCopy: async () => {},
    timing,
    ...(maps && { realMaps: maps }),
  });
  sync.settingsChanged({ syncFolder: GOOGLE_PLACE, deviceName: deviceId === PC ? 'PC-SALA' : 'Teléfono' });
  return { repos, store, maps: /** @type {NonNullable<typeof maps>} */ (maps), sync };
}

const addWorld = (dev) => dev.repos.worlds.add({ name: 'Mundo de prueba', seed: '4242', platform: 'xbox', genVersion: '1.21.60' });

/** La PC con un mundo que usa un mapa real, ya leído. */
async function pcWithMap(cloud, options, map = sampleMap(MAP_A)) {
  const pc = device(cloud, PC, options);
  const world = addWorld(pc);
  await putMap(pc.store, map);
  pc.repos.worlds.setRealMap(world.id, map.reference);
  return { pc, world, map };
}

test('el mapa de la PC llega al teléfono después de la referencia, y avisa al terminar', async () => {
  const cloud = driveWithHook();
  const { pc, world } = await pcWithMap(cloud);
  const order = [];
  cloud.hook.onMap = () => order.push(cloud.drive.files.some((f) => f.name === syncFileName(PC)));
  const status = await pc.sync.now();
  assert.deepEqual([status.state, status.lastError], ['idle', null]);
  await pc.maps.idle();
  assert.deepEqual(cloud.mapNames(), [0, 1, 2, 3].map((n) => mapFileName(MAP_A, n)));
  assert.deepEqual(order, [true, true, true, true], 'primero el archivo que dice que se usa');

  const phone = device(cloud, PHONE);
  const first = await phone.sync.now();
  assert.equal(phone.repos.worlds.get(world.id)?.realMap?.id, MAP_A);
  assert.equal(first.revision, 1);
  await phone.maps.idle();
  const after = phone.sync.status();
  assert.deepEqual([after.revision, after.realMaps, after.realMapsError], [2, null, null], 'sube para que la ventana lo dibuje');
  assert.ok(await readMapIndex(phone.store, MAP_A));

  // Ya está todo: las vueltas que siguen no piden nada más que antes.
  cloud.drive.requests.length = 0;
  await phone.sync.now();
  await phone.maps.idle();
  assert.deepEqual(cloud.drive.requests, ['GET /drive/v3/files', 'GET /drive/v3/files/f1']);
  assert.equal(phone.sync.status().revision, 2);
});

test('sin mapas reales todo sigue como antes: los mismos pedidos y el mismo resultado', async () => {
  const run = async (options) => {
    const cloud = driveWithHook();
    const pc = device(cloud, PC, options);
    const phone = device(cloud, PHONE, options);
    addWorld(pc);
    for (const dev of [pc, phone, pc, phone]) {
      await dev.sync.now();
      await dev.maps?.idle();
    }
    const { realMaps, realMapsError } = phone.sync.status();
    assert.deepEqual({ realMaps, realMapsError }, { realMaps: null, realMapsError: null });
    assert.equal(phone.repos.worlds.list().length, 1);
    return cloud.drive.requests;
  };
  assert.deepEqual(await run({ realMaps: true }), await run({ realMaps: false }));
});

test('una vuelta normal no espera a los mapas, y entre archivo y archivo va primero', async () => {
  const cloud = driveWithHook();
  const { pc, world } = await pcWithMap(cloud);
  const held = [];
  cloud.hook.onMap = (what) => new Promise((done) => held.push({ what, done }));
  await pc.sync.now();
  await until(() => held.length === 1, 'empieza a mandar');
  assert.deepEqual(pc.sync.status().realMaps, { direction: 'up', done: 0, total: 4 });

  // Con el primer archivo detenido, un cambio sale igual y el estado normal no dice «sincronizando».
  pc.repos.markers.create(world.id, { dim: 'overworld', category: 'base', name: 'Casa', x: 1, z: 2 });
  const status = await pc.sync.now();
  assert.deepEqual([status.state, status.lastError], ['idle', null]);
  assert.match(cloud.drive.files.find((f) => f.name === syncFileName(PC))?.text ?? '', /"Casa"/);
  assert.equal(held.length, 1, 'de a un archivo');
  // Al cerrar tampoco: el archivo propio se escribe sin esperar y no empieza otro del mapa.
  pc.repos.markers.create(world.id, { dim: 'overworld', category: 'base', name: 'Torre', x: 5, z: 2 });
  await pc.sync.flush();
  assert.match(cloud.drive.files.find((f) => f.name === syncFileName(PC))?.text ?? '', /"Torre"/);
  held[0].done();
  await pc.maps.idle();
  assert.equal(held.length, 1);
  assert.deepEqual(cloud.mapNames(), [mapFileName(MAP_A, 1)]);
});

test('Drive lleno para el mapa: la sincronización sigue bien, y al revés un error normal no toca los mapas', async () => {
  const cloud = driveWithHook();
  const { pc } = await pcWithMap(cloud);
  cloud.hook.onMap = () => cloud.drive.failNext(403, 'storageQuotaExceeded');
  await pc.sync.now();
  await pc.maps.idle();
  let status = pc.sync.status();
  assert.deepEqual([status.state, status.lastError], ['idle', null]);
  assert.match(status.realMapsError ?? '', /No hay espacio en tu Google Drive para el mapa real/);

  cloud.hook.onMap = () => {};
  cloud.drive.failNext(500, 'backendError');
  status = await pc.sync.now();
  assert.equal(status.state, 'error');
  await pc.maps.idle();
  assert.deepEqual(cloud.mapNames(), [], 'si no se sabe si la referencia llegó, no se mandan los datos');
  status = await pc.sync.now();
  await pc.maps.idle();
  assert.equal(cloud.mapNames().length, 4);
  assert.equal(pc.sync.status().realMapsError, null);
});

test('al irse al fondo se detiene después del archivo en curso; al volver, sigue', async () => {
  const cloud = driveWithHook();
  const { pc: phone } = await pcWithMap(cloud, { timing: { start: 5, resume: 5, interval: 60_000, write: 5, retry: 60_000 } });
  const held = [];
  cloud.hook.onMap = () => new Promise((done) => held.push(done));
  phone.sync.start();
  await until(() => held.length === 1, 'empieza a mandar');
  await phone.sync.background();
  held[0]();
  await phone.maps.idle();
  assert.deepEqual(cloud.mapNames(), [mapFileName(MAP_A, 1)]);
  await wait(30);
  assert.equal(held.length, 1, 'en el fondo no empieza otro');

  cloud.hook.onMap = () => {};
  phone.sync.foreground();
  await until(() => cloud.mapNames().length === 4, 'sigue al volver');

  // Ligar otro mapa lo manda poco después, sin esperar a la vuelta de cada tres minutos.
  const other = sampleMap(MAP_B);
  await putMap(phone.store, other);
  phone.repos.worlds.setRealMap(addWorld(phone).id, other.reference);
  phone.sync.afterChange();
  await until(() => cloud.mapNames().length === 8, 'manda el mapa recién ligado');

  // Cerrada la app, una vuelta que termina tarde ya no empieza nada.
  phone.sync.stop();
  cloud.drive.files.splice(0);
  await phone.sync.now();
  await phone.maps.idle();
  assert.deepEqual(cloud.mapNames(), []);
});

test('al desconectar se detiene y se olvida cómo iba', async () => {
  const cloud = driveWithHook();
  const { pc } = await pcWithMap(cloud);
  let release = () => {};
  cloud.hook.onMap = () => new Promise((done) => (release = () => done(undefined)));
  await pc.sync.now();
  await until(() => pc.sync.status().realMaps !== null, 'empieza');
  pc.sync.settingsChanged({ syncFolder: null, deviceName: 'PC-SALA' });
  release();
  await pc.maps.idle();
  assert.deepEqual([pc.sync.status().realMaps, pc.sync.status().realMapsError], [null, null]);
  assert.ok(cloud.mapNames().length <= 1);
});

test('cuando nadie usa el mapa se borra de Drive a los días; si otro no se pudo leer, no', async () => {
  const cloud = driveWithHook();
  const { pc, world } = await pcWithMap(cloud);
  const phone = device(cloud, PHONE);
  for (const dev of [pc, phone]) {
    await dev.sync.now();
    await dev.maps.idle();
  }
  const age = (days = 30) => cloud.drive.files.forEach((f) => (f.modified = START - days * 24 * 60 * 60_000));
  pc.repos.worlds.setRealMap(world.id, null);
  await pc.sync.now();
  await pc.maps.idle();
  age();
  await pc.sync.now();
  await pc.maps.idle();
  assert.equal(cloud.mapNames().length, 4, 'el teléfono todavía dice que lo usa');

  age(0);
  await phone.sync.now();
  await phone.maps.idle();
  assert.equal(cloud.mapNames().length, 4, 'nadie lo usa, pero es de hace poco');
  age();
  const file = /** @type {any} */ (cloud.drive.files.find((f) => f.name === syncFileName(PHONE)));
  const text = file.text;
  file.text = text.slice(0, 100);
  await pc.sync.now();
  await pc.maps.idle();
  assert.equal(cloud.mapNames().length, 4, 'el archivo del teléfono está a medias');
  file.text = text;
  await pc.sync.now();
  await pc.maps.idle();
  assert.deepEqual(cloud.mapNames(), []);
});

test('unos 200 archivos de mapas no estorban: una versión vieja de la app ni los abre', async () => {
  const drive = fakeGoogleDrive({ pageSize: 100 });
  drive.add(syncFileName(PHONE), 'dañado');
  for (let n = 0; n <= 200; n++) drive.add(mapFileName(MAP_A, n), 'x'.repeat(10));
  drive.add(syncFileName(PC), '{}');
  const port = createGoogleDrivePort({ getToken: async () => 'bueno', fetch: drive.fetch });
  const { entries, own, files } = await readFolder(port, GOOGLE_PLACE, PC);
  assert.deepEqual([entries.map((e) => e.deviceId), own.length, files.length], [[PHONE], 1, 203]);
  assert.equal(drive.requests.filter((r) => r !== 'GET /drive/v3/files').length, 1, 'solo se lee el del otro dispositivo');
});
