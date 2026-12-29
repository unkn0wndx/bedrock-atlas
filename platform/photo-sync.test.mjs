// Las fotos de los marcadores de un dispositivo a otro, con los servicios de verdad (ADR 0036): entre dos PC y el
// teléfono por una carpeta, y por Google Drive (de mentira). Las reglas están en core/sync/photo-sync.test.mjs.

import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { sampleWebp } from '../core/photos/photo.test-helper.mjs';
import { fakeGoogleDrive } from '../core/sync/google-drive.test-helper.mjs';
import { GOOGLE_PLACE, createGoogleDrivePort, isPhotoFileName } from '../core/sync/index.mjs';
import { loadEngine } from '../engine/index.mjs';
import { createServices } from './desktop/services.mjs';
import { createMobileServices } from './mobile/services.mjs';
import { openMemoryDatabase } from './mobile/sqlite.mjs';

const PHONE = { id: '6f1c2a4e-8b3d-4c5e-9f70-1a2b3c4d5e6f', name: 'Teléfono de prueba' };
const ANDROID_PLACE = 'content://com.android.externalstorage.documents/tree/primary%3ACompartida';
let sqlite3;
let engine;
const roots = [];
before(async () => {
  [sqlite3, engine] = await Promise.all([sqlite3InitModule(/** @type {any} */ ({ print() {}, printErr() {} })), loadEngine()]);
});
after(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

async function until(check, what) {
  for (let i = 0; i < 1000; i++) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.fail(what);
}

function newRoot() {
  const root = mkdtempSync(join(tmpdir(), 'atlas-fotos-'));
  roots.push(root);
  const shared = join(root, 'Compartida');
  mkdirSync(shared);
  return { root, shared, sent: () => readdirSync(shared).filter(isPhotoFileName).length };
}

const desktop = (root, name, options = {}) => createServices({ dataDir: join(root, name), env: { OneDrive: join(root, name, 'OneDrive') }, hostName: name, ...options });
const phone = (options) => createMobileServices({ db: openMemoryDatabase(sqlite3), getEngine: async () => engine, safetyCopy: async () => {}, device: PHONE, ...options });

/** La carpeta del teléfono, sobre una de esta PC. */
function androidFolder(shared) {
  const at = (name) => join(shared, name);
  return /** @type {any} */ ({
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
  });
}

async function addWithPhotos(services, seeds) {
  const photos = [];
  for (const seed of seeds) photos.push(await services.photos.save({ bytes: sampleWebp(seed, 5000), width: 640, height: 480 }));
  const world = await services.worlds.add({ name: 'Mundo de prueba', seed: '4242', platform: 'xbox', gameVersion: '26.60' });
  const marker = await services.markers.create(world.id, { dim: 'overworld', category: 'base', name: 'Casa', x: 0, z: 0, photos });
  return { world, marker, photos };
}

/** Sincroniza y espera a que lleguen las fotos del marcador. */
async function assertArrive(services, { world, photos }) {
  await services.sync.now();
  assert.deepEqual((await services.markers.list(world.id))[0].photos, photos, 'la lista llega con la sincronización');
  await until(async () => (await Promise.all(photos.map((p) => services.photos.read(p.id)))).every(Boolean), 'no llegaron');
  await until(async () => (await services.sync.status()).photos === null, 'no terminó');
  const status = await services.sync.status();
  assert.deepEqual([status.photosError, status.lastError], [null, null]);
  assert.ok(status.revision > photos.length, 'la interfaz se entera de cada una');
}

test('de una PC a otra y al teléfono, por la misma carpeta; y de vuelta', async () => {
  const { root, shared, sent } = newRoot();
  const [a, b] = [await desktop(root, 'PC A'), await desktop(root, 'PC B')];
  for (const services of [a, b]) await services.settings.set({ syncFolder: shared });
  const added = await addWithPhotos(a, [1, 2, 3]);
  await a.sync.now();
  await until(() => sent() === 3, 'no se mandaron');
  await assertArrive(b, added);
  const mobile = await phone({ folder: androidFolder(shared) });
  await mobile.settings.set({ syncFolder: ANDROID_PLACE });
  await assertArrive(mobile, added);

  // El teléfono cambia las fotos: solo se manda la nueva, y los demás se quedan con esa lista.
  const fresh = await mobile.photos.save({ bytes: sampleWebp(7, 5000), width: 640, height: 480 });
  await mobile.markers.update(added.marker.id, { photos: [fresh] });
  await mobile.sync.now();
  await until(() => sent() === 4, 'no se mandó la nueva');
  await assertArrive(b, { ...added, photos: [fresh] });
  for (const services of [a, b, mobile]) await services.close();
});

test('las de una estructura pasan igual, y no se quitan de la carpeta mientras las use', async () => {
  const { root, shared, sent } = newRoot();
  const [a, b] = [await desktop(root, 'PC A'), await desktop(root, 'PC B')];
  for (const services of [a, b]) await services.settings.set({ syncFolder: shared });
  const world = await a.worlds.add({ name: 'Mundo de prueba', seed: '4242', platform: 'xbox', gameVersion: '26.60' });
  const photo = await a.photos.save({ bytes: sampleWebp(1, 5000), width: 640, height: 480 });
  await a.marks.set(world.id, { dim: 'overworld', type: 'village', predX: 96, predZ: -208, status: 'found', photos: [photo], genVersion: world.genVersion });
  await a.sync.now();
  await until(() => sent() === 1, 'no se mandó');
  await b.sync.now();
  assert.deepEqual((await b.marks.list(world.id, 'overworld')).map((m) => [m.status, m.photos]), [['found', [photo]]]);
  await until(async () => (await b.photos.read(photo.id)) !== null, 'no llegó');
  await b.sync.now();
  assert.equal(sent(), 1);
  for (const services of [a, b]) await services.close();
});

test('de la PC al teléfono por Google Drive, sin pedir la lista por cada foto', async () => {
  const { root } = newRoot();
  const drive = fakeGoogleDrive();
  const a = await desktop(root, 'PC A', { google: { connect: async () => true, getToken: async () => 'bueno', forget: async () => {}, fetch: drive.fetch } });
  await a.settings.set({ syncFolder: GOOGLE_PLACE });
  const added = await addWithPhotos(a, [1, 2, 3]);
  await a.sync.now();
  await until(() => drive.files.filter((f) => isPhotoFileName(f.name)).length === 3, 'no se mandaron');
  await until(async () => (await a.sync.status()).photos === null, 'no terminó');
  const lists = drive.requests.filter((request) => request === 'GET /drive/v3/files').length;
  assert.ok(lists <= 4, `pidió la lista ${lists} veces`);

  const mobile = await phone({ google: createGoogleDrivePort({ getToken: async () => 'bueno', fetch: drive.fetch }) });
  await mobile.settings.set({ syncFolder: GOOGLE_PLACE });
  await assertArrive(mobile, added);
  for (const services of [a, mobile]) await services.close();
});

test('en segundo plano, una foto nueva sale sola y la otra PC la trae sola', async () => {
  const { root, shared, sent } = newRoot();
  const syncTiming = { start: 20, write: 50, watch: 50, interval: 3_600_000, retry: 3_600_000 };
  const [a, b] = [await desktop(root, 'PC A', { syncTiming }), await desktop(root, 'PC B', { syncTiming })];
  for (const services of [a, b]) {
    await services.settings.set({ syncFolder: shared });
    services.startBackgroundSync();
    await until(async () => (await services.sync.status()).lastSyncAt, 'no hubo primera vuelta');
  }
  const { photos } = await addWithPhotos(a, [1]);
  await until(() => sent() === 1, 'no se mandó sola');
  await until(async () => (await b.photos.read(photos[0].id)) !== null, 'no llegó sola');
  for (const services of [a, b]) {
    await services.onQuit();
    await services.close();
  }
});
