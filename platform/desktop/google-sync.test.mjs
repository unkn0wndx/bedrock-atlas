// La PC con Google Drive de punta a punta: servicios de verdad (base y respaldos en una carpeta
// temporal) y un Drive en memoria que comparten, como dos PC con la misma cuenta.

import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fakeGoogleDrive } from '../../core/sync/google-drive.test-helper.mjs';
import { GOOGLE_MESSAGES, GOOGLE_PLACE, googleError } from '../../core/sync/index.mjs';
import { createRecovery } from './recovery.mjs';
import { createServices } from './services.mjs';

const MIN = 60_000;
const START = Date.UTC(2026, 11, 22, 21, 5);
const roots = [];
after(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});
const newRoot = () => {
  const root = mkdtempSync(join(tmpdir(), 'atlas-google-sync-'));
  roots.push(root);
  return root;
};
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const sampleWorld = (extra = {}) => ({ name: 'Mundo de prueba', seed: '-899768065723880815', platform: 'pc', gameVersion: '1.21.132', ...extra });

/** El permiso de mentira: lo que da google-auth.mjs. `state.permission` es si lo hay. */
function fakeAuth(drive) {
  const state = { permission: false, accept: true, offline: false, forgotten: 0, slowMs: 0, held: null };
  return {
    state,
    connect: async () => (state.accept ? (state.permission = true) : false),
    getToken: async () => {
      // Sin detener el cierre de las pruebas: Node no espera a este temporizador.
      if (state.slowMs) await new Promise((done) => setTimeout(done, state.slowMs).unref());
      await state.held;
      if (state.offline) throw googleError('OFFLINE');
      if (!state.permission) throw googleError('NO_ACCESS');
      return 'bueno';
    },
    forget: async () => {
      state.forgotten++;
      state.permission = false;
    },
    fetch: drive.fetch,
  };
}

async function device(root, name, drive, startMs = START, more = {}) {
  let t = startMs;
  const clock = { now: () => new Date(t), advance: (ms) => (t += ms) };
  const base = join(root, name);
  const dataDir = join(base, 'datos');
  const env = { OneDrive: join(base, 'OneDrive') };
  const google = fakeAuth(drive);
  const open = () => createServices({ dataDir, env, now: clock.now, hostName: name, google, ...more });
  return { clock, dataDir, env, google: google.state, open, services: await open() };
}

/** Como el botón de Ajustes. */
async function connect(dev) {
  const place = await dev.services.sync.connectGoogle();
  if (place) await dev.services.settings.set({ syncFolder: place });
  return place;
}
const names = async (dev, worldId) => (await dev.services.markers.list(worldId, 'overworld')).map((m) => m.name).sort();

test('dos PC con la misma cuenta se pasan todo; borrar un mundo hace antes un respaldo', async () => {
  const root = newRoot();
  const drive = fakeGoogleDrive();
  const a = await device(root, 'PC-SALA', drive);
  const b = await device(root, 'PC-ESTUDIO', drive, START + 30_000);
  assert.equal((await a.services.app.info()).capabilities.googleDrive, true);

  const world = await a.services.worlds.add(sampleWorld());
  const casa = await a.services.markers.create(world.id, { dim: 'overworld', category: 'base', name: 'Casa', x: 1, z: 2 });
  assert.equal(await connect(a), GOOGLE_PLACE);
  let status = await a.services.sync.now();
  assert.equal(status.state, 'idle', status.lastError);
  assert.equal(status.folder, GOOGLE_PLACE);
  assert.equal(status.folderLabel, 'Google Drive');
  assert.equal(status.suggestedFolder, join(a.env.OneDrive, 'Bedrock Atlas', 'Sincronización'));

  await connect(b);
  status = await b.services.sync.now();
  assert.equal(status.revision, 1);
  assert.deepEqual(status.devices.map((d) => d.name), ['PC-SALA']);
  assert.deepEqual(await names(b, world.id), ['Casa']);

  b.clock.advance(MIN);
  await b.services.markers.update(casa.id, { name: 'Casa del árbol' });
  await b.services.sync.now();
  a.clock.advance(2 * MIN);
  await a.services.sync.now();
  assert.deepEqual(await names(a, world.id), ['Casa del árbol']);

  a.clock.advance(MIN);
  await a.services.worlds.remove(world.id);
  await a.services.sync.now();
  b.clock.advance(5 * MIN);
  await b.services.sync.now();
  assert.equal(await b.services.worlds.get(world.id), null);
  const safety = (await b.services.backups.list()).filter((x) => x.kind === 'pre-sync');
  assert.equal(safety.length, 1);

  // Restaurarlo lo trae de vuelta en los dos.
  b.clock.advance(MIN);
  await b.services.backups.restore(safety[0].id);
  assert.equal((await b.services.sync.status()).folder, GOOGLE_PLACE);
  await b.services.sync.now();
  a.clock.advance(5 * MIN);
  await a.services.sync.now();
  assert.equal((await a.services.worlds.get(world.id))?.name, 'Mundo de prueba');
  await a.services.close();
  await b.services.close();
});

test('cancelar no cambia nada; desconectar solo olvida el permiso de esta PC', async () => {
  const root = newRoot();
  const drive = fakeGoogleDrive();
  const pc = await device(root, 'PC-SALA', drive);
  pc.google.accept = false;
  assert.equal(await connect(pc), null);
  assert.equal((await pc.services.sync.status()).state, 'off');
  await assert.rejects(pc.services.settings.set({ syncFolder: GOOGLE_PLACE }), { message: GOOGLE_MESSAGES().NO_ACCESS });
  assert.equal((await pc.services.settings.get()).syncFolder, null);

  pc.google.accept = true;
  await connect(pc);
  await pc.services.sync.now();
  await pc.services.settings.set({ syncFolder: null });
  assert.equal(pc.google.forgotten, 1);
  assert.equal(drive.files.length, 1);
  assert.equal((await pc.services.sync.status()).state, 'off');
  await assert.rejects(pc.services.sync.now(), /apagada/);
  await pc.services.close();
});

test('pasar de Google a una carpeta y de vuelta: se usa una cosa o la otra', async () => {
  const root = newRoot();
  const drive = fakeGoogleDrive();
  const pc = await device(root, 'PC-SALA', drive);
  await pc.services.worlds.add(sampleWorld());
  await connect(pc);
  await pc.services.sync.now();
  const shared = join(root, 'Compartida');
  await pc.services.settings.set({ syncFolder: shared });
  assert.equal(pc.google.forgotten, 1);
  const before = drive.requests.length;
  const status = await pc.services.sync.now();
  assert.equal(status.folder, shared);
  assert.equal(status.lastError, null);
  assert.equal(drive.requests.length, before);
  await connect(pc);
  assert.equal((await pc.services.sync.now()).folder, GOOGLE_PLACE);
  await pc.services.close();
});

test('en segundo plano escribe después de un cambio, se recupera sin internet, y al cerrar no se queda esperando', async () => {
  const root = newRoot();
  const drive = fakeGoogleDrive();
  const pc = await device(root, 'PC-SALA', drive, START, { syncTiming: { start: 10, write: 30, retry: 40, interval: 60_000 } });
  await connect(pc);
  pc.services.startBackgroundSync();
  const until = async (check, what) => {
    for (let i = 0; i < 100; i++) {
      if (await check()) return;
      await wait(20);
    }
    assert.fail(what);
  };
  const saved = () => JSON.parse(drive.files[0]?.text ?? '{"worlds":[]}');
  await until(() => drive.files.length === 1, 'la primera vuelta escribe el archivo');
  await pc.services.worlds.add(sampleWorld());
  await until(() => saved().worlds.length === 1, 'un cambio llega solo');

  pc.google.offline = true;
  assert.equal((await pc.services.sync.now()).lastError, GOOGLE_MESSAGES().OFFLINE);
  pc.google.offline = false;
  await until(async () => (await pc.services.sync.status()).lastError === null, 'vuelve a intentar solo');

  await pc.services.settings.set({ deviceName: 'PC del estudio' });
  await pc.services.onQuit();
  assert.equal(saved().device.name, 'PC del estudio');

  // Google no responde: la app cierra igual y hace su respaldo.
  pc.google.slowMs = 60_000;
  await pc.services.settings.set({ deviceName: 'Otro nombre', backupSchedule: 'on-change' });
  const started = Date.now();
  const backup = await pc.services.onQuit();
  assert.ok(Date.now() - started < 30_000, 'no espera a que Google conteste');
  assert.equal(backup?.kind, 'auto');
  await pc.services.close();
});

test('mientras Google tarda, la app sigue respondiendo', { timeout: 30_000 }, async () => {
  const root = newRoot();
  const pc = await device(root, 'PC-SALA', fakeGoogleDrive());
  await connect(pc);
  // Google no contesta hasta que se le diga: si la app lo esperara, la lista nunca llegaría.
  let answer;
  pc.google.held = new Promise((resolve) => (answer = resolve));
  const round = pc.services.sync.now();
  await pc.services.worlds.list();
  assert.equal((await pc.services.sync.status()).state, 'syncing');
  answer();
  assert.equal((await round).lastError, null);
  await pc.services.close();
});

test('al recuperar una base dañada, vuelve lo que solo estaba en el archivo propio de Drive', async () => {
  const root = newRoot();
  const drive = fakeGoogleDrive();
  const pc = await device(root, 'PC-SALA', drive);
  const world = await pc.services.worlds.add(sampleWorld());
  await connect(pc);
  await pc.services.sync.now();
  await pc.services.backups.create();
  pc.clock.advance(MIN);
  await pc.services.markers.create(world.id, { dim: 'overworld', category: 'base', name: 'Casa', x: 0, z: 0 });
  await pc.services.sync.now();
  await pc.services.close();
  writeFileSync(join(pc.dataDir, 'atlas.db'), 'esto ya no es una base');
  const recovery = createRecovery({ dataDir: pc.dataDir, env: pc.env, now: pc.clock.now });
  recovery.recover({ backup: recovery.findHealthyBackup(), aside: recovery.asideFolder() });
  pc.services = await pc.open();
  assert.deepEqual(await names(pc, world.id), []);

  // Antes de unir, cerrar la app no pisa lo que hay en Drive.
  const before = drive.files[0].text;
  await pc.services.onQuit();
  assert.equal(drive.files[0].text, before);
  const status = await pc.services.sync.now();
  assert.equal(status.lastError, null);
  assert.deepEqual(status.devices, []);
  assert.deepEqual(await names(pc, world.id), ['Casa']);
  await pc.services.close();
});

test('una app sin credenciales no ofrece Google y, si estaba elegido, dice qué hacer', async () => {
  const root = newRoot();
  const drive = fakeGoogleDrive();
  const pc = await device(root, 'PC-SALA', drive);
  await connect(pc);
  await pc.services.close();
  const old = await createServices({ dataDir: pc.dataDir, env: pc.env, now: pc.clock.now, hostName: 'PC-SALA' });
  assert.equal((await old.app.info()).capabilities.googleDrive, false);
  assert.equal((await old.sync.status()).lastError, GOOGLE_MESSAGES().OFF);
  assert.equal((await old.sync.now()).lastError, GOOGLE_MESSAGES().OFF);
  await assert.rejects(old.sync.connectGoogle(), /no se puede conectar con Google/);
  await old.settings.set({ syncFolder: null });
  assert.equal((await old.sync.status()).state, 'off');
  assert.equal(existsSync(join(pc.dataDir, 'google.json')), false);
  await old.close();
});
