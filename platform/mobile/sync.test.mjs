// Sincronización del teléfono de punta a punta, sin Android: los servicios del teléfono (con
// sqlite-wasm en memoria) y los de la PC (node:sqlite en una carpeta temporal) comparten una
// carpeta de verdad. El plugin nativo FolderAccess se reemplaza por uno de mentira con los mismos
// métodos, y cada pedido pasa por el mismo camino que en la app: Worker → ventana → plugin, con
// los mensajes clonados como los pasa postMessage.

import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { createFolderHost } from '../../app/mobile/folder-access.mjs';
import { createGoogleHost } from '../../app/mobile/google-access.mjs';
import { fakeGoogleDrive } from '../../core/sync/google-drive.test-helper.mjs';
import { GOOGLE_MESSAGES, GOOGLE_PLACE, NO_ACCESS_MESSAGE, createGoogleDrivePort, syncFileName } from '../../core/sync/index.mjs';
import { loadEngine } from '../../engine/index.mjs';
import { createServices } from '../desktop/services.mjs';
import { createFolderPort, createGoogleToken, createHostClient, serveHostRequest } from './host.mjs';
import { createMobileServices } from './services.mjs';
import { openMemoryDatabase } from './sqlite.mjs';
import { SYNC_UNAVAILABLE, folderLabel, isTreeUri } from './sync-folder.mjs';

const MIN = 60_000;
const START = Date.UTC(2026, 11, 22, 21, 5);
const PHONE_ID = '6f1c2a4e-8b3d-4c5e-9f70-1a2b3c4d5e6f';
const TREE = 'content://com.android.externalstorage.documents/tree/primary%3ADocuments%2FBedrock%20Atlas%2FSincronizaci%C3%B3n';
const OTHER_TREE = 'content://com.android.externalstorage.documents/tree/primary%3ADownload';

let sqlite3;
let engine;
const roots = [];
before(async () => {
  sqlite3 = await sqlite3InitModule({ print: () => {}, printErr: () => {} });
  engine = await loadEngine();
});
after(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

const sampleWorld = (extra = {}) => ({ name: 'Mundo de prueba', seed: '-899768065723880815', platform: 'pc', gameVersion: '1.21.132', ...extra });
const nativeError = (message, code) => Object.assign(new Error(message), { code });

/**
 * El plugin FolderAccess de mentira: los mismos métodos y respuestas que FolderAccessPlugin.kt,
 * sobre una carpeta de verdad. `rename: false` hace como un proveedor que no deja renombrar.
 */
function fakeNativePlugin(dir, { rename = true } = {}) {
  const granted = new Set();
  const log = { writes: [], modes: [], released: [] };
  const check = (uri) => {
    if (!granted.has(uri)) throw nativeError('Bedrock Atlas ya no tiene permiso para usar la carpeta. Elígela otra vez.', 'NO_ACCESS');
    if (uri !== TREE) throw nativeError('No se encontró el archivo o la carpeta.', 'NOT_FOUND');
  };
  return {
    log,
    granted,
    async device() {
      return { id: PHONE_ID, name: 'Pixel de prueba' };
    },
    async pickFolder() {
      granted.add(TREE);
      return { uri: TREE };
    },
    async hasAccess({ uri }) {
      return { access: granted.has(uri) };
    },
    async releaseAccess({ uri }) {
      log.released.push(uri);
      granted.delete(uri);
    },
    async describe({ uri }) {
      return { documentId: 'primary:Documents/Bedrock Atlas/Sincronización', authority: 'com.android.externalstorage.documents', name: 'Sincronización', provider: 'Teléfono', uri };
    },
    async listFiles({ uri }) {
      check(uri);
      const files = readdirSync(dir)
        .map((name) => ({ name, st: statSync(join(dir, name)) }))
        .filter((f) => f.st.isFile())
        .map((f) => ({ name: f.name, size: f.st.size, lastModified: Math.round(f.st.mtimeMs) }));
      return { files };
    },
    async readFile({ uri, name }) {
      check(uri);
      if (!existsSync(join(dir, name))) throw nativeError(`No está el archivo ${name}.`, 'NOT_FOUND');
      return { text: readFileSync(join(dir, name), 'utf8') };
    },
    async writeFile({ uri, name, text }) {
      check(uri);
      log.writes.push(name);
      const target = join(dir, name);
      if (rename) {
        writeFileSync(`${target}.tmp`, text, 'utf8');
        renameSync(`${target}.tmp`, target);
      } else {
        writeFileSync(target, text, 'utf8');
      }
      log.modes.push(rename ? 'rename' : 'truncate');
      return { size: Buffer.byteLength(text), mode: rename ? 'rename' : 'truncate' };
    },
  };
}

/** El plugin GoogleAccess de mentira: los mismos métodos y códigos de error que GoogleAccessPlugin.kt. */
function fakeGooglePlugin(tokens = ['bueno']) {
  const state = { granted: false, answer: 'accept', offline: false, cleared: [] };
  return {
    state,
    available: async () => ({ available: true }),
    async authorize({ ask }) {
      if (state.offline) throw nativeError('sin red', 'OFFLINE');
      if (!state.granted) {
        if (!ask) throw nativeError('falta el permiso', 'NEEDS_CONSENT');
        if (state.answer === 'cancel') throw nativeError('cancelado', 'CANCELLED');
        state.granted = true;
      }
      return { token: tokens[Math.min(state.cleared.length, tokens.length - 1)] };
    },
    async clearToken({ token }) {
      state.cleared.push(token);
    },
  };
}

/** Worker ↔ ventana: el cliente del Worker y la ventana que llama a los plugins, con mensajes clonados. */
function workerToWindow(native, nativeGoogle) {
  const host = { ...createFolderHost(native), ...(nativeGoogle && createGoogleHost(nativeGoogle)) };
  const client = createHostClient((msg) => {
    serveHostRequest(host, structuredClone(msg)).then((reply) => client.receive(structuredClone(reply)));
  });
  return { host, call: client.call };
}

function clockAt(ms) {
  let t = ms;
  return { now: () => new Date(t), advance: (d) => (t += d) };
}

/** El teléfono, como lo arma db-worker.mjs: id del plugin, carpeta por la ventana, copia interna. */
async function phone(dir, { native = fakeNativePlugin(dir), safetyCopy, clock = clockAt(START + 30_000), syncTiming, drive = null, nativeGoogle = drive && fakeGooglePlugin(), deviceId = PHONE_ID } = {}) {
  const pipe = workerToWindow(native, nativeGoogle);
  const copies = [];
  const device = { ...(await pipe.call('device')), id: deviceId };
  const services = await createMobileServices({
    db: openMemoryDatabase(sqlite3),
    appVersion: '0.1.0',
    now: clock.now,
    getEngine: async () => engine,
    safetyCopy: safetyCopy ?? (async (kind) => copies.push(kind)),
    folder: createFolderPort(pipe.call),
    google: drive && createGoogleDrivePort({ getToken: createGoogleToken(pipe.call), fetch: drive.fetch }),
    device,
    syncTiming,
  });
  return { services, native, nativeGoogle, host: pipe.host, copies, clock };
}

/** La PC, con sus servicios de verdad y la carpeta compartida. */
async function pc(root, dir, clock = clockAt(START)) {
  const base = join(root, 'PC');
  const services = await createServices({ dataDir: join(base, 'datos'), env: { OneDrive: join(base, 'OneDrive') }, now: clock.now, hostName: 'PC-SALA' });
  await services.settings.set({ syncFolder: dir });
  return { services, clock, backupDir: join(base, 'OneDrive', 'Bedrock Atlas', 'Respaldos') };
}

function newRoot() {
  const root = mkdtempSync(join(tmpdir(), 'atlas-phone-sync-'));
  roots.push(root);
  const dir = join(root, 'Compartida');
  mkdirSync(dir, { recursive: true });
  return { root, dir };
}

/** El teléfono elige la carpeta como lo hace Ajustes: el selector y luego settings.set. */
async function chooseFolder(p) {
  const uri = await p.host.pickFolder();
  await p.services.settings.set({ syncFolder: uri });
  return uri;
}

test('el teléfono y la PC se pasan todo por la carpeta, ida y vuelta, con borrados', async () => {
  const { root, dir } = newRoot();
  const desk = await pc(root, dir);
  const tel = await phone(dir);
  const pcId = (await desk.services.sync.status()).deviceId;

  // En la PC: un mundo con dos marcadores y una estructura revisada.
  const world = await desk.services.worlds.add(sampleWorld());
  const casa = await desk.services.markers.create(world.id, { dim: 'overworld', category: 'base', name: 'Casa', x: 10, z: -20 });
  const bodega = await desk.services.markers.create(world.id, { dim: 'overworld', category: 'storage', name: 'Bodega', x: 30, z: 5, contents: 'Diamantes' });
  const aldea = { dim: 'overworld', type: 'village', predX: 96, predZ: -208 };
  await desk.services.marks.set(world.id, { ...aldea, status: 'found', realX: 120, realZ: -190, note: 'Con herrería', genVersion: world.genVersion });
  await desk.services.sync.now();

  // El teléfono elige la carpeta y se pone al día.
  assert.equal((await tel.services.sync.status()).state, 'off');
  await chooseFolder(tel);
  let status = await tel.services.sync.now();
  assert.equal(status.state, 'idle', status.lastError);
  assert.equal(status.deviceId, PHONE_ID);
  assert.equal(status.deviceName, 'Pixel de prueba');
  assert.equal(status.folder, TREE);
  assert.equal(status.folderLabel, 'Teléfono › Documents › Bedrock Atlas › Sincronización');
  assert.equal(status.revision, 1);
  assert.deepEqual(status.lastChanges, { worlds: 1, marks: 1, markers: 2, removed: 0 });
  assert.deepEqual(status.devices.map((d) => [d.deviceId, d.name, d.problem]), [[pcId, 'PC-SALA', null]]);
  assert.equal((await tel.services.worlds.get(world.id)).name, 'Mundo de prueba');
  assert.deepEqual((await tel.services.markers.list(world.id, 'overworld')).map((m) => m.name).sort(), ['Bodega', 'Casa']);
  assert.equal((await tel.services.marks.list(world.id, 'overworld'))[0].note, 'Con herrería');

  // Su propio archivo, con su nombre exacto, escrito con .tmp y renombrado. Solo escribe ese.
  const own = join(dir, syncFileName(PHONE_ID));
  const raw = JSON.parse(readFileSync(own, 'utf8'));
  assert.equal(raw.device.id, PHONE_ID);
  assert.equal(raw.device.name, 'Pixel de prueba');
  assert.equal(raw.worlds[0].id, world.id);
  assert.deepEqual(tel.native.log.writes, [syncFileName(PHONE_ID)]);
  assert.deepEqual(tel.native.log.modes, ['rename']);
  assert.equal(existsSync(`${own}.tmp`), false);
  assert.equal(tel.copies.length, 0, 'traer cosas nuevas no necesita copia');

  // Otra vez sin cambios: no reescribe nada ni sube la revisión.
  assert.equal((await tel.services.sync.now()).revision, 1);
  assert.equal(tel.native.log.writes.length, 1);

  // En el teléfono: edita un marcador, borra el otro y cambia la estructura.
  tel.clock.advance(MIN);
  await tel.services.markers.update(casa.id, { name: 'Casa del árbol' });
  await tel.services.markers.remove(bodega.id);
  await tel.services.marks.set(world.id, { ...aldea, status: 'completed', note: 'Ya saqué el botín', genVersion: world.genVersion });
  const nuevo = await tel.services.markers.create(world.id, { dim: 'nether', category: 'portal', name: 'Portal del teléfono', x: 1, z: 2 });
  await tel.services.sync.now();

  desk.clock.advance(2 * MIN);
  status = await desk.services.sync.now();
  assert.equal(status.lastError, null);
  assert.deepEqual(status.devices.map((d) => [d.deviceId, d.name]), [[PHONE_ID, 'Pixel de prueba']]);
  assert.deepEqual((await desk.services.markers.list(world.id, 'overworld')).map((m) => m.name), ['Casa del árbol']);
  assert.equal((await desk.services.markers.list(world.id, 'nether'))[0].id, nuevo.id);
  const [mark] = await desk.services.marks.list(world.id, 'overworld');
  assert.equal(mark.status, 'completed');
  assert.equal(mark.note, 'Ya saqué el botín');

  // Un mundo que la PC borra: el teléfono hace su copia interna antes de borrarlo.
  const otro = await desk.services.worlds.add(sampleWorld({ name: 'Para borrar', seed: '4242' }));
  await desk.services.sync.now();
  await tel.services.sync.now();
  assert.ok(await tel.services.worlds.get(otro.id));
  desk.clock.advance(MIN);
  await desk.services.worlds.remove(otro.id);
  await desk.services.sync.now();
  tel.clock.advance(3 * MIN);
  status = await tel.services.sync.now();
  assert.equal(status.lastError, null);
  assert.equal(await tel.services.worlds.get(otro.id), null);
  assert.deepEqual(tel.copies, ['pre-sync']);

  // Y uno que borra el teléfono llega a la PC, que hace su respaldo pre-sync antes.
  tel.clock.advance(MIN);
  await tel.services.worlds.remove(world.id);
  await tel.services.sync.now();
  desk.clock.advance(5 * MIN);
  status = await desk.services.sync.now();
  assert.equal(status.lastError, null);
  assert.equal(await desk.services.worlds.get(world.id), null);
  assert.ok(readdirSync(desk.backupDir).some((f) => f.includes('pre-sync')), 'la PC respalda antes de aplicar el borrado');

  await tel.services.close();
  await desk.services.close();
});

test('solo lee los archivos con nombre exacto y salta los que están a medias, sin tocarlos', async () => {
  const { root, dir } = newRoot();
  const desk = await pc(root, dir);
  const world = await desk.services.worlds.add(sampleWorld());
  await desk.services.sync.now();
  const pcId = (await desk.services.sync.status()).deviceId;
  const pcFile = readFileSync(join(dir, syncFileName(pcId)), 'utf8');
  await desk.services.close();

  // Lo que no es de sincronización o no tiene el nombre exacto.
  const ghost = '0a0b0c0d-1e1f-4a2b-8c3d-4e5f6a7b8c9d';
  const extras = {
    [`${syncFileName(ghost)}.tmp`]: pcFile.replaceAll(pcId, ghost),
    [`atlas-sync-${ghost}-PC.json`]: pcFile.replaceAll(pcId, ghost),
    'notas.txt': 'hola',
    'atlas-sync-no-es-un-id.json': '{}',
  };
  // Un archivo a medias (OneDrive todavía lo baja) de otro dispositivo.
  const half = '11111111-2222-4333-8444-555555555555';
  extras[syncFileName(half)] = pcFile.replaceAll(pcId, half).slice(0, 200);
  for (const [name, text] of Object.entries(extras)) writeFileSync(join(dir, name), text);

  const tel = await phone(dir);
  await chooseFolder(tel);
  const status = await tel.services.sync.now();
  assert.equal(status.state, 'idle', status.lastError);
  const byId = Object.fromEntries(status.devices.map((d) => [d.deviceId, d]));
  assert.deepEqual(Object.keys(byId).sort(), [pcId, half].sort());
  assert.equal(byId[pcId].problem, null);
  assert.match(byId[half].problem, /incompleto o dañado/);
  assert.deepEqual((await tel.services.worlds.list()).map((w) => w.id), [world.id], 'solo llega lo del archivo bueno');

  // Los archivos de los demás quedan igual; el teléfono solo escribió el suyo.
  for (const [name, text] of Object.entries(extras)) assert.equal(readFileSync(join(dir, name), 'utf8'), text, name);
  assert.equal(readFileSync(join(dir, syncFileName(pcId)), 'utf8'), pcFile);
  assert.deepEqual(tel.native.log.writes, [syncFileName(PHONE_ID)]);
  await tel.services.close();
});

test('sin copia interna no aplica el borrado de un mundo; cuando se puede, sí', async () => {
  const { root, dir } = newRoot();
  const desk = await pc(root, dir);
  const world = await desk.services.worlds.add(sampleWorld());
  await desk.services.sync.now();

  let failCopy = true;
  const copies = [];
  const tel = await phone(dir, {
    safetyCopy: async (kind) => {
      if (failCopy) throw new Error('No se pudo hacer la copia de seguridad interna: no hay espacio.');
      copies.push(kind);
    },
  });
  await chooseFolder(tel);
  await tel.services.sync.now();
  assert.ok(await tel.services.worlds.get(world.id));

  desk.clock.advance(5 * MIN);
  await desk.services.worlds.remove(world.id);
  await desk.services.sync.now();

  tel.clock.advance(10 * MIN);
  let status = await tel.services.sync.now();
  assert.equal(status.state, 'error');
  assert.match(status.lastError, /No se sincronizó para no arriesgar tus datos\. No se pudo hacer la copia de seguridad interna/);
  assert.ok(await tel.services.worlds.get(world.id), 'el mundo sigue');

  failCopy = false;
  status = await tel.services.sync.now();
  assert.equal(status.state, 'idle', status.lastError);
  assert.equal(await tel.services.worlds.get(world.id), null);
  assert.deepEqual(copies, ['pre-sync']);

  // Sin función de copia (por ejemplo, sin OPFS) tampoco se borra nada.
  const world2 = await desk.services.worlds.add(sampleWorld({ name: 'Otro', seed: '7' }));
  await desk.services.sync.now();
  const noCopy = await createMobileServices({
    db: openMemoryDatabase(sqlite3),
    now: () => new Date(START + 20 * MIN),
    getEngine: async () => engine,
    folder: createFolderPort(workerToWindow(tel.native).call),
    device: { id: '22222222-3333-4444-8555-666666666666', name: 'Sin copia' },
  });
  await noCopy.settings.set({ syncFolder: TREE });
  await noCopy.sync.now();
  assert.ok(await noCopy.worlds.get(world2.id));
  desk.clock.advance(30 * MIN);
  await desk.services.worlds.remove(world2.id);
  await desk.services.sync.now();
  status = await noCopy.sync.now();
  assert.match(status.lastError, /No se sincronizó para no arriesgar tus datos/);
  assert.ok(await noCopy.worlds.get(world2.id));

  await noCopy.close();
  await tel.services.close();
  await desk.services.close();
});

test('un cambio de generación que llega de otro dispositivo hace antes la copia pre-gen-change', async () => {
  const { root, dir } = newRoot();
  const desk = await pc(root, dir);
  const world = await desk.services.worlds.add(sampleWorld({ gameVersion: '1.21.120' }));
  await desk.services.sync.now();
  const tel = await phone(dir);
  await chooseFolder(tel);
  await tel.services.sync.now();

  const newest = engine.versions[engine.versions.length - 1].name;
  assert.notEqual(world.genVersion, newest);
  desk.clock.advance(5 * MIN);
  await desk.services.worlds.update(world.id, { genVersion: newest });
  await desk.services.sync.now();
  tel.clock.advance(10 * MIN);
  await tel.services.sync.now();
  assert.equal((await tel.services.worlds.get(world.id)).genVersion, newest);
  assert.deepEqual(tel.copies, ['pre-gen-change']);
  await tel.services.close();
  await desk.services.close();
});

test('la carpeta: solo con permiso, se suelta la anterior y si se pierde el permiso lo dice', async () => {
  const { dir } = newRoot();
  const tel = await phone(dir);
  await assert.rejects(tel.services.sync.now(), /apagada/);
  await assert.rejects(tel.services.settings.set({ syncFolder: 'C:\\Users\\x\\OneDrive' }), /Elegir carpeta/);
  await assert.rejects(tel.services.settings.set({ syncFolder: OTHER_TREE }), /no tiene permiso para usar esa carpeta/);

  await chooseFolder(tel);
  assert.equal((await tel.services.sync.now()).state, 'idle');

  // Se pierde el permiso (por ejemplo, desinstalaron el proveedor): avisa y no escribe nada.
  tel.native.granted.delete(TREE);
  const writes = tel.native.log.writes.length;
  const status = await tel.services.sync.now();
  assert.equal(status.state, 'error');
  assert.equal(status.lastError, NO_ACCESS_MESSAGE());
  assert.equal(tel.native.log.writes.length, writes);

  // Elegir otra vez la arregla; apagar suelta el permiso.
  await chooseFolder(tel);
  assert.equal((await tel.services.sync.now()).state, 'idle');
  await tel.services.settings.set({ syncFolder: null });
  assert.equal((await tel.services.sync.status()).state, 'off');
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.deepEqual(tel.native.log.released, [TREE]);
  await tel.services.close();
});

test('en el navegador (sin plugin) o sin id del dispositivo no se sincroniza', async () => {
  const browser = await createMobileServices({ db: openMemoryDatabase(sqlite3), getEngine: async () => engine });
  const status = await browser.sync.status();
  assert.equal(status.state, 'off');
  assert.match(status.deviceId, /^[0-9a-f-]{36}$/);
  assert.equal(status.deviceName, 'Teléfono');
  await assert.rejects(browser.settings.set({ syncFolder: TREE }), { message: SYNC_UNAVAILABLE() });
  await assert.rejects(browser.sync.now(), { message: SYNC_UNAVAILABLE() });
  await browser.close();

  const { dir } = newRoot();
  const native = fakeNativePlugin(dir);
  native.granted.add(TREE);
  const noId = await createMobileServices({
    db: openMemoryDatabase(sqlite3),
    getEngine: async () => engine,
    folder: createFolderPort(workerToWindow(native).call),
    device: { id: 'no-es-un-uuid', name: 'x' },
  });
  await assert.rejects(noId.settings.set({ syncFolder: TREE }), { message: SYNC_UNAVAILABLE() });
  await noId.close();
});

test('en segundo plano: escribe poco después de un cambio, al irse al fondo y al volver sincroniza', async () => {
  const { root, dir } = newRoot();
  const tel = await phone(dir, { syncTiming: { start: 5, resume: 5, write: 20, interval: 60_000 } });
  await chooseFolder(tel);
  tel.services.startBackgroundSync();
  const own = join(dir, syncFileName(PHONE_ID));
  await waitFor(() => existsSync(own));
  assert.equal(JSON.parse(readFileSync(own, 'utf8')).worlds.length, 0);

  // Un cambio local: el archivo se escribe solo, unos momentos después.
  const world = await tel.services.worlds.add(sampleWorld({ platform: 'xbox' }));
  await waitFor(() => JSON.parse(readFileSync(own, 'utf8')).worlds.length === 1);

  // Al irse al fondo se escribe ya, sin esperar.
  await tel.services.markers.create(world.id, { dim: 'overworld', category: 'base', name: 'Casa', x: 1, z: 2 });
  await tel.services.lifecycle.background();
  assert.equal(JSON.parse(readFileSync(own, 'utf8')).markers.length, 1);

  // Al volver, sincroniza pronto: ve lo que la PC escribió mientras tanto.
  const desk = await pc(root, dir);
  await desk.services.worlds.add(sampleWorld({ name: 'De la PC', seed: '99' }));
  await desk.services.sync.now();
  tel.services.lifecycle.foreground();
  await waitFor(async () => (await tel.services.worlds.list()).some((w) => w.name === 'De la PC'));
  assert.ok((await tel.services.sync.status()).revision >= 1);

  await tel.services.close();
  await desk.services.close();
});

test('cómo se muestra la carpeta y qué cuenta como permiso de carpeta', () => {
  assert.equal(folderLabel(TREE), 'Teléfono › Documents › Bedrock Atlas › Sincronización');
  assert.equal(folderLabel('content://com.android.externalstorage.documents/tree/1A2B-3C4D%3ABedrock'), 'Tarjeta SD › Bedrock');
  assert.equal(
    folderLabel('content://com.microsoft.skydrive.content.StorageAccessProvider/tree/abc123', { name: 'Sincronización', provider: 'OneDrive' }),
    'OneDrive › Sincronización',
  );
  assert.equal(folderLabel('content://otro/tree/x'), 'Carpeta elegida');
  assert.equal(isTreeUri(TREE), true);
  assert.equal(isTreeUri('content://com.android.externalstorage.documents/document/primary%3Ax'), false);
  assert.equal(isTreeUri('C:\\Users\\x'), false);
  assert.equal(isTreeUri(null), false);
});

async function waitFor(check, timeoutMs = 20_000) {
  const end = Date.now() + timeoutMs;
  for (;;) {
    try {
      if (await check()) return;
    } catch {
      // todavía no
    }
    if (Date.now() > end) throw new Error('No pasó a tiempo');
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

// ---------------------------------------------------------------- la carpeta en una nube

/**
 * El plugin sobre una nube como Google Drive: deja tener dos archivos con el mismo nombre, y
 * mientras carga la carpeta el plugin falla con LOADING. `writeFile` hace lo que FolderAccessPlugin.kt:
 * escribe en uno y borra los repetidos y las copias "(1)".
 */
function fakeCloudPlugin() {
  const base = fakeNativePlugin('sin-carpeta');
  let nextId = 1;
  const cloud = {
    files: /** @type {Array<{ id: string, name: string, text: string, lastModified: number }>} */ ([]),
    loading: false,
    failWrites: null,
    writes: 0,
    put(name, text, lastModified = nextId) {
      const file = { id: `doc-${nextId++}`, name, text, lastModified };
      cloud.files.push(file);
      return file;
    },
    named: (name) => cloud.files.filter((f) => f.name === name),
  };
  const list = () => {
    if (cloud.loading) throw nativeError('La carpeta todavía se está cargando.', 'LOADING');
    return cloud.files;
  };
  const plugin = {
    ...base,
    async listFiles() {
      return { files: list().map((f) => ({ id: f.id, name: f.name, size: Buffer.byteLength(f.text), lastModified: f.lastModified })) };
    },
    async readFile({ name, id }) {
      const found = id ? cloud.files.find((f) => f.id === id) : list().filter((f) => f.name === name).sort((a, b) => b.lastModified - a.lastModified)[0];
      if (!found) throw nativeError(`No está el archivo ${name}.`, 'NOT_FOUND');
      return { text: found.text };
    },
    async writeFile({ name, text }) {
      list();
      if (cloud.failWrites) throw cloud.failWrites;
      cloud.writes++;
      const copies = new RegExp(`^${name.replace('.json', '')}( \\(\\d+\\))?\\.json$`);
      cloud.files = cloud.files.filter((f) => !copies.test(f.name));
      cloud.put(name, text);
      return { size: Buffer.byteLength(text), mode: 'rename' };
    },
  };
  return { cloud, plugin };
}

/** Lo que publicaría una PC con un mundo. */
async function pcFile(name = 'Mundo de prueba') {
  const { root, dir } = newRoot();
  const desk = await pc(root, dir);
  const world = await desk.services.worlds.add(sampleWorld());
  await desk.services.sync.now();
  const fileName = syncFileName((await desk.services.sync.status()).deviceId);
  const old = readFileSync(join(dir, fileName), 'utf8');
  desk.clock.advance(MIN);
  await desk.services.worlds.update(world.id, { name });
  await desk.services.sync.now();
  const text = readFileSync(join(dir, fileName), 'utf8');
  await desk.services.close();
  return { fileName, old, text, world };
}

test('si la nube no terminó de cargar la carpeta, lo dice y no escribe otro archivo propio', async () => {
  const { cloud, plugin } = fakeCloudPlugin();
  const tel = await phone('sin-carpeta', { native: plugin });
  await chooseFolder(tel);
  await tel.services.sync.now();
  assert.equal(cloud.named(syncFileName(PHONE_ID)).length, 1);

  await tel.services.worlds.add(sampleWorld());
  cloud.loading = true;
  let status = await tel.services.sync.now();
  assert.equal(status.state, 'error');
  assert.match(status.lastError, /La nube todavía está cargando la carpeta/);
  assert.equal(cloud.writes, 1);

  cloud.loading = false;
  status = await tel.services.sync.now();
  assert.equal(status.lastError, null);
  assert.equal(cloud.named(syncFileName(PHONE_ID)).length, 1);
  assert.equal(JSON.parse(cloud.named(syncFileName(PHONE_ID))[0].text).worlds.length, 1);
  await tel.services.close();
});

test('de los archivos repetidos de otro dispositivo usa el que se escribió al último', async () => {
  const { fileName, old, text, world } = await pcFile('Nombre nuevo');
  // Con el mismo nombre (como los guarda Google Drive) y como copia "(1)", con lo nuevo en uno u otro.
  for (const [first, second, secondName] of [[old, text, fileName], [text, old, fileName], [old, text, fileName.replace('.json', ' (1).json')]]) {
    const { cloud, plugin } = fakeCloudPlugin();
    cloud.put(fileName, first);
    cloud.put(secondName, second);
    const tel = await phone('sin-carpeta', { native: plugin });
    await chooseFolder(tel);
    const status = await tel.services.sync.now();
    assert.deepEqual(status.devices.map((d) => [d.name, d.problem]), [['PC-SALA', null]]);
    assert.equal((await tel.services.worlds.get(world.id)).name, 'Nombre nuevo');
    assert.equal(cloud.files.length, 3, 'los de otros dispositivos no se tocan');
    await tel.services.close();
  }
});

test('las copias del archivo propio no son otro dispositivo y se limpian al escribir', async () => {
  const { cloud, plugin } = fakeCloudPlugin();
  const tel = await phone('sin-carpeta', { native: plugin });
  await chooseFolder(tel);
  await tel.services.sync.now();
  const own = syncFileName(PHONE_ID);
  cloud.put(own, cloud.files[0].text);
  cloud.put(own.replace('.json', ' (1).json'), cloud.files[0].text);
  const status = await tel.services.sync.now();
  assert.deepEqual([status.lastError, status.devices], [null, []]);
  assert.deepEqual(cloud.files.map((f) => f.name), [own]);
  const writes = cloud.writes;
  await tel.services.sync.now();
  assert.equal(cloud.writes, writes, 'sin cambios no se vuelve a escribir');
  await tel.services.close();
});

test('si alguien vacía o cambia el archivo propio del teléfono, se vuelve a escribir solo', async () => {
  const { cloud, plugin } = fakeCloudPlugin();
  const tel = await phone('sin-carpeta', { native: plugin });
  await chooseFolder(tel);
  await tel.services.worlds.add(sampleWorld());
  await tel.services.sync.now();
  for (const text of ['', '{ a medias']) {
    cloud.files[0].text = text;
    assert.equal((await tel.services.sync.now()).lastError, null);
    assert.equal(JSON.parse(cloud.files[0].text).worlds.length, 1);
  }
  await tel.services.close();
});

test('si no se puede escribir, igual se avisa a la interfaz de lo que llegó, sin detalles técnicos', async () => {
  const { fileName, text, world } = await pcFile();
  const { cloud, plugin } = fakeCloudPlugin();
  cloud.put(fileName, text);
  cloud.failWrites = nativeError('La carpeta no dejó crear el archivo', 'WRITE');
  const tel = await phone('sin-carpeta', { native: plugin });
  await chooseFolder(tel);
  const status = await tel.services.sync.now();
  assert.equal(status.state, 'error');
  assert.equal(status.lastError, 'No se pudo guardar en la carpeta de sincronización. La carpeta no dejó guardar el archivo. Elige otra.');
  assert.deepEqual([status.revision, status.lastChanges.worlds, status.devices.length], [1, 1, 1]);
  assert.ok(await tel.services.worlds.get(world.id));
  cloud.failWrites = null;
  assert.deepEqual([(await tel.services.sync.now()).lastError, (await tel.services.sync.status()).revision], [null, 1]);
  await tel.services.close();
});

test('si la carpeta ya no está, dice que hay que elegirla otra vez', async () => {
  const { dir } = newRoot();
  const tel = await phone(dir);
  await chooseFolder(tel);
  await tel.services.sync.now();
  tel.native.listFiles = async () => {
    throw nativeError('No se encontró el archivo o la carpeta.', 'NOT_FOUND');
  };
  const status = await tel.services.sync.now();
  assert.match(status.lastError, /No se encuentra la carpeta de sincronización.*elígela otra vez/);
  await tel.services.close();
});

/** Conecta Google como lo hace Ajustes: el permiso y luego settings.set. */
async function connectGoogle(p) {
  const place = await p.host.connectGoogle();
  if (place) await p.services.settings.set({ syncFolder: place });
  return place;
}

test('dos teléfonos con la misma cuenta de Google se pasan todo, sin tocar carpetas', async () => {
  const { dir } = newRoot();
  const drive = fakeGoogleDrive();
  const one = await phone(dir, { drive });
  const two = await phone(dir, { drive, deviceId: '7a2d3b5f-9c4e-4d6f-8a81-2b3c4d5e6f70', clock: clockAt(START + MIN) });
  assert.equal((await one.services.app.info()).capabilities.googleDrive, true);

  const world = await one.services.worlds.add(sampleWorld());
  const casa = await one.services.markers.create(world.id, { dim: 'overworld', category: 'base', name: 'Casa', x: 10, z: -20 });
  assert.equal(await connectGoogle(one), GOOGLE_PLACE);
  let status = await one.services.sync.now();
  assert.equal(status.state, 'idle', status.lastError);
  assert.equal(status.folderLabel, 'Google Drive');
  assert.deepEqual(status.devices, []);

  await connectGoogle(two);
  status = await two.services.sync.now();
  assert.equal(status.lastError, null);
  assert.deepEqual(status.devices.map((d) => d.deviceId), [PHONE_ID]);
  assert.deepEqual((await two.services.markers.list(world.id, 'overworld')).map((m) => m.name), ['Casa']);

  two.clock.advance(MIN);
  await two.services.markers.update(casa.id, { name: 'Casa del árbol' });
  await two.services.sync.now();
  one.clock.advance(3 * MIN);
  await one.services.sync.now();
  assert.deepEqual((await one.services.markers.list(world.id, 'overworld')).map((m) => m.name), ['Casa del árbol']);

  assert.equal(drive.files.length, 2, 'un archivo por dispositivo');
  assert.deepEqual(readdirSync(dir), []);
  // Sin cambios no se vuelve a escribir.
  const before = drive.requests.filter((r) => !r.startsWith('GET')).length;
  await one.services.sync.now();
  assert.equal(drive.requests.filter((r) => !r.startsWith('GET')).length, before);
});

test('cancelar en Google no cambia nada, y desconectar no borra lo que hay en Drive', async () => {
  const { dir } = newRoot();
  const drive = fakeGoogleDrive();
  const tel = await phone(dir, { drive });
  tel.nativeGoogle.state.answer = 'cancel';
  assert.equal(await connectGoogle(tel), null);
  assert.equal((await tel.services.sync.status()).state, 'off');
  await assert.rejects(tel.services.settings.set({ syncFolder: GOOGLE_PLACE }), { message: GOOGLE_MESSAGES().NO_ACCESS });

  tel.nativeGoogle.state.answer = 'accept';
  await tel.services.worlds.add(sampleWorld());
  await connectGoogle(tel);
  await tel.services.sync.now();
  await tel.services.settings.set({ syncFolder: null });
  assert.equal((await tel.services.sync.status()).state, 'off');
  assert.equal(drive.files.length, 1);
  assert.equal((await tel.services.worlds.list()).length, 1);
});

test('si se quita el permiso o no hay internet lo dice, y se recupera solo', async () => {
  const { dir } = newRoot();
  const drive = fakeGoogleDrive({ accept: ['nuevo'] });
  const nativeGoogle = fakeGooglePlugin(['vencido', 'nuevo']);
  const tel = await phone(dir, { drive, nativeGoogle });
  await tel.services.worlds.add(sampleWorld());
  await connectGoogle(tel);
  let status = await tel.services.sync.now();
  assert.equal(status.lastError, null, 'el acceso vencido se cambia por otro sin molestar');
  assert.deepEqual(nativeGoogle.state.cleared, ['vencido']);

  nativeGoogle.state.offline = true;
  status = await tel.services.sync.now();
  assert.equal(status.state, 'error');
  assert.equal(status.lastError, GOOGLE_MESSAGES().OFFLINE);
  nativeGoogle.state.offline = false;
  nativeGoogle.state.granted = false;
  assert.equal((await tel.services.sync.now()).lastError, GOOGLE_MESSAGES().NO_ACCESS);
  nativeGoogle.state.granted = true;
  assert.equal((await tel.services.sync.now()).lastError, null);
});

test('un teléfono sin los servicios de Google no ofrece conectarse', async () => {
  const { dir } = newRoot();
  const tel = await phone(dir);
  assert.equal((await tel.services.app.info()).capabilities.googleDrive, false);
  await assert.rejects(tel.services.settings.set({ syncFolder: GOOGLE_PLACE }));
});

test('un teléfono que perdió su base recupera lo que había escrito, en vez de vaciarlo', async () => {
  const { dir } = newRoot();
  const drive = fakeGoogleDrive();
  const before = await phone(dir, { drive });
  const world = await before.services.worlds.add(sampleWorld());
  await before.services.markers.create(world.id, { dim: 'overworld', category: 'base', name: 'Casa', x: 10, z: -20 });
  await connectGoogle(before);
  await before.services.sync.now();
  // El mismo teléfono (mismo id) con una base nueva.
  const after = await phone(dir, { drive, clock: clockAt(START + 5 * MIN) });
  await connectGoogle(after);
  const status = await after.services.sync.now();
  assert.equal(status.lastError, null);
  assert.deepEqual((await after.services.markers.list(world.id)).map((m) => m.name), ['Casa']);
  assert.equal(JSON.parse(drive.files[0].text ?? drive.files[0].content).markers.length, 1);
});

const DAY = 24 * 60 * MIN;
const NEW_ID = '7a2d3b5f-9c4e-4d6f-8a81-2b3c4d5e6f70';
const devicesOf = (status) => status.devices.map((d) => d.deviceId);

/** Un teléfono con un mundo y un marcador, ya en Drive. */
async function phoneInDrive(dir, drive) {
  const tel = await phone(dir, { drive });
  const world = await tel.services.worlds.add(sampleWorld());
  await tel.services.markers.create(world.id, { dim: 'overworld', category: 'base', name: 'Casa', x: 10, z: -20 });
  await connectGoogle(tel);
  await tel.services.sync.now();
  return { tel, world };
}

test('al reinstalar la app el teléfono no se queda repetido, y no se pierde nada', async () => {
  const { dir } = newRoot();
  const drive = fakeGoogleDrive();
  const { world } = await phoneInDrive(dir, drive);

  // La app se desinstaló: otra base y otro id, con el mismo nombre.
  const again = await phone(dir, { drive, deviceId: NEW_ID, clock: clockAt(START + 2 * DAY) });
  await connectGoogle(again);
  const status = await again.services.sync.now();
  assert.equal(status.state, 'idle', status.lastError);
  assert.deepEqual(status.devices, []);
  assert.deepEqual(drive.files.map((f) => f.name), [syncFileName(NEW_ID)]);
  assert.deepEqual(JSON.parse(drive.files[0].text).markers.map((m) => m.name), ['Casa']);
  assert.deepEqual((await again.services.markers.list(world.id)).map((m) => m.name), ['Casa']);

  const before = drive.requests.filter((r) => !r.startsWith('GET')).length;
  await again.services.sync.now();
  assert.equal(drive.requests.filter((r) => !r.startsWith('GET')).length, before, 'repetir no cambia nada');
});

test('si era otro teléfono con el mismo nombre, vuelve con lo suyo y ya no se quita', async () => {
  const { dir } = newRoot();
  const drive = fakeGoogleDrive();
  const { tel: one, world } = await phoneInDrive(dir, drive);
  const two = await phone(dir, { drive, deviceId: NEW_ID, clock: clockAt(START + MIN) });
  await connectGoogle(two);
  assert.deepEqual(devicesOf(await two.services.sync.now()), [PHONE_ID], 'recién usado: sale en la lista');

  two.clock.advance(2 * DAY);
  assert.deepEqual(devicesOf(await two.services.sync.now()), []);

  // El otro estuvo anotando sin internet y se vuelve a abrir.
  one.clock.advance(2 * DAY + MIN);
  await one.services.markers.create(world.id, { dim: 'overworld', category: 'base', name: 'Granja', x: 50, z: 60 });
  await one.services.sync.now();
  two.clock.advance(5 * DAY);
  for (let i = 0; i < 2; i++) assert.deepEqual(devicesOf(await two.services.sync.now()), [PHONE_ID]);
  assert.deepEqual((await two.services.markers.list(world.id)).map((m) => m.name).sort(), ['Casa', 'Granja']);
  assert.equal(drive.files.length, 2);
});

test('una instalación anterior no se quita si trae una copia dañada o si no hay internet', async () => {
  const { dir } = newRoot();
  const drive = fakeGoogleDrive();
  await phoneInDrive(dir, drive);
  const copy = drive.add(syncFileName(PHONE_ID).replace('.json', ' (1).json'), '{"a medias');
  const again = await phone(dir, { drive, deviceId: NEW_ID, clock: clockAt(START + 2 * DAY) });
  await connectGoogle(again);
  assert.deepEqual(devicesOf(await again.services.sync.now()), [PHONE_ID]);
  assert.equal(drive.files.length, 3);

  drive.files.splice(drive.files.indexOf(copy), 1);
  const fetch = drive.fetch;
  let deletes = 0;
  const offline = await phone(dir, {
    deviceId: 'a1b2c3d4-1111-4222-8333-444455556666',
    clock: clockAt(START + 4 * DAY),
    nativeGoogle: fakeGooglePlugin(),
    drive: { ...drive, fetch: async (url, init) => (init?.method === 'DELETE' && ++deletes === 1 ? Promise.reject(new TypeError('sin red')) : fetch(url, init)) },
  });
  await connectGoogle(offline);
  let status = await offline.services.sync.now();
  assert.equal(status.lastError, null, 'no estorba: se intenta en otra vuelta');
  assert.equal(status.devices.length, 2);
  status = await offline.services.sync.now();
  assert.deepEqual(status.devices, []);
  assert.equal(drive.files.length, 1);
});
