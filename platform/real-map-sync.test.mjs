// El mapa real de un dispositivo a otro, con los servicios de verdad (ADR 0031): de la PC a otra PC y al
// teléfono por una carpeta, y por Google Drive (de mentira). Las reglas están en core/sync/real-map-sync.test.mjs.

import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { createMemoryStore } from '../core/real-map/store.mjs';
import { fakeGoogleDrive } from '../core/sync/google-drive.test-helper.mjs';
import { GOOGLE_PLACE, createGoogleDrivePort } from '../core/sync/index.mjs';
import { MAP_A, putMap, sampleMap } from '../core/sync/real-map-sync.test-helper.mjs';
import { loadEngine } from '../engine/index.mjs';
import { MAPS_FOLDER, createDiskStore } from './desktop/real-map/store.mjs';
import { createServices } from './desktop/services.mjs';
import { createFolderPort, createHostClient, serveHostRequest } from './mobile/host.mjs';
import { createMobileServices } from './mobile/services.mjs';
import { openMemoryDatabase } from './mobile/sqlite.mjs';

const WORLD = { name: 'Mapa del Realm', seed: '4242', platform: 'xbox', gameVersion: '26.60' };
const PARTS = 4;
const PART_BYTES = 400_000;
const PHONE = { id: '6f1c2a4e-8b3d-4c5e-9f70-1a2b3c4d5e6f', name: 'Teléfono de prueba' };

const roots = [];
let sqlite3;
let engine;
before(async () => {
  sqlite3 = await sqlite3InitModule(/** @type {any} */ ({ print() {}, printErr() {} }));
  engine = await loadEngine();
});
after(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(check, what) {
  for (let i = 0; i < 1000; i++) {
    if (await check()) return;
    await wait(10);
  }
  assert.fail(what);
}

function newRoot() {
  const root = mkdtempSync(join(tmpdir(), 'atlas-mapas-'));
  roots.push(root);
  const shared = join(root, 'Compartida');
  mkdirSync(shared);
  const maps = () => readdirSync(shared).filter((name) => name.startsWith('atlas-map-'));
  return { root, shared, maps, complete: () => maps().filter((name) => name.endsWith('.json')).length === PARTS + 1 };
}

async function desktop(root, name, options = {}) {
  const dataDir = join(root, name);
  const services = await createServices({ dataDir, env: { OneDrive: join(dataDir, 'OneDrive') }, hostName: name, ...options });
  return { services, store: createDiskStore(join(dataDir, MAPS_FOLDER)) };
}

const phone = (options) =>
  createMobileServices({ db: openMemoryDatabase(sqlite3), getEngine: async () => engine, safetyCopy: async () => {}, mapStore: createMemoryStore(), device: PHONE, ...options });

/** El plugin de Android sobre una carpeta de esta PC. */
function androidFolder(shared) {
  const at = (name) => join(shared, name);
  const plugin = {
    access: async () => true,
    describe: async () => ({ name: 'Compartida' }),
    forget: async () => {},
    list: async () => readdirSync(shared).map((name) => ({ name, size: statSync(at(name)).size, lastModified: Math.round(statSync(at(name)).mtimeMs) })),
    read: async (_uri, name) => {
      if (!existsSync(at(name))) throw Object.assign(new Error('no está'), { code: 'NOT_FOUND' });
      return readFileSync(at(name), 'utf8');
    },
    write: async (_uri, name, text) => {
      writeFileSync(at(`${name}.tmp`), text);
      renameSync(at(`${name}.tmp`), at(name));
      return { size: text.length, mode: 'rename' };
    },
  };
  const client = createHostClient((message) => void serveHostRequest(/** @type {any} */ (plugin), structuredClone(message)).then((reply) => client.receive(structuredClone(reply))));
  return createFolderPort(client.call);
}

/** Un mundo con su mapa real ya leído. */
async function addWithMap({ services, store }) {
  await putMap(store, sampleMap(MAP_A, PARTS, PART_BYTES));
  const world = await services.worlds.add(WORLD);
  await services.realMaps.link(world.id, MAP_A);
  return world;
}

/** Sincroniza y espera a que llegue el mapa, listo para dibujarse. */
async function assertArrives(services, worldId) {
  await services.sync.now();
  await until(async () => (await services.realMaps.index(MAP_A)) !== null, 'el mapa no llegó');
  assert.equal((await services.worlds.get(worldId)).realMap.id, MAP_A);
  assert.equal((await services.realMaps.tile(MAP_A, { dim: 'overworld', level: 'near', tx: 0, tz: 0 })).length, PART_BYTES / 2);
  await until(async () => (await services.sync.status()).realMaps === null, 'no terminó');
  const { revision, realMapsError, lastError } = await services.sync.status();
  assert.deepEqual([revision, realMapsError, lastError], [2, null, null], 'la interfaz se entera del mundo y después del mapa');
}

test('de una PC a otra y al teléfono, por la misma carpeta', async () => {
  const { root, shared, complete } = newRoot();
  const [a, b] = [await desktop(root, 'PC A'), await desktop(root, 'PC B')];
  for (const { services } of [a, b]) await services.settings.set({ syncFolder: shared });
  const world = await addWithMap(a);
  await a.services.sync.now();
  await until(complete, 'no se mandó');
  await assertArrives(b.services, world.id);

  const mobile = await phone({ folder: androidFolder(shared) });
  await mobile.settings.set({ syncFolder: 'content://com.android.externalstorage.documents/tree/primary%3ACompartida' });
  await assertArrives(mobile, world.id);
  for (const services of [a.services, b.services, mobile]) await services.close();
});

test('de la PC al teléfono, por Google Drive', async () => {
  const { root } = newRoot();
  const drive = fakeGoogleDrive();
  const a = await desktop(root, 'PC A', { google: { connect: async () => true, getToken: async () => 'bueno', forget: async () => {}, fetch: drive.fetch } });
  await a.services.settings.set({ syncFolder: GOOGLE_PLACE });
  const world = await addWithMap(a);
  await a.services.sync.now();
  await until(() => drive.files.filter((f) => f.name.startsWith('atlas-map-')).length === PARTS + 1, 'no se mandó');

  const mobile = await phone({ google: createGoogleDrivePort({ getToken: async () => 'bueno', fetch: drive.fetch }) });
  await mobile.settings.set({ syncFolder: GOOGLE_PLACE });
  await assertArrives(mobile, world.id);
  await a.services.onQuit();
  for (const services of [a.services, mobile]) await services.close();
});

test('en segundo plano, ligar un mapa lo manda solo y la otra PC lo trae sola', async () => {
  const { root, shared, maps, complete } = newRoot();
  const syncTiming = { start: 20, write: 50, watch: 50, interval: 3_600_000, retry: 3_600_000 };
  const [a, b] = [await desktop(root, 'PC A', { syncTiming }), await desktop(root, 'PC B', { syncTiming })];
  for (const { services } of [a, b]) {
    await services.settings.set({ syncFolder: shared });
    await services.startBackgroundSync();
    await until(async () => (await services.sync.status()).lastSyncAt, 'no hubo primera vuelta');
  }
  await wait(300); // que no quede nada pendiente: lo que siga es por ligar el mapa
  assert.deepEqual(maps(), []);
  await addWithMap(a);
  await until(complete, 'no se mandó solo');
  await until(async () => (await b.services.realMaps.index(MAP_A)) !== null, 'no llegó solo');
  for (const { services } of [a, b]) {
    await services.onQuit();
    await services.close();
  }
});

test('cerrar la app con un mapa a medias no deja temporales, y al abrir sigue', async () => {
  const { root, shared, maps, complete } = newRoot();
  const a = await desktop(root, 'PC A');
  await a.services.settings.set({ syncFolder: shared });
  await addWithMap(a);
  await a.services.sync.now();
  while (!maps().some((name) => name.endsWith('.json'))) await new Promise((resolve) => setImmediate(resolve));
  await a.services.onQuit();
  await a.services.close();
  await until(() => !maps().some((name) => name.endsWith('.tmp')), 'quedó un temporal');

  const again = await desktop(root, 'PC A');
  await again.services.sync.now();
  await until(complete, 'no siguió');
  await again.services.close();
});
