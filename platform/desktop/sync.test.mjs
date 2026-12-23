// Sincronización por carpeta de punta a punta: dos "dispositivos" (dos carpetas de datos,
// cada uno con su base y su reloj) que comparten una carpeta, como dos PCs con OneDrive.

import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { SYNC_FILE_FORMAT } from '../../core/api/contract.mjs';
import { syncFileName } from '../../core/sync/index.mjs';
import { createServices } from './services.mjs';
import { DEVICE_FILE } from './sync-folder.mjs';

const MIN = 60_000;
const roots = [];
after(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

function newRoot() {
  const root = mkdtempSync(join(tmpdir(), 'atlas-sync-'));
  roots.push(root);
  return { root, shared: join(root, 'Compartida', 'Bedrock Atlas', 'Sincronización') };
}

/** Un dispositivo: su carpeta de datos, su OneDrive (para los respaldos) y su reloj. */
async function device(root, name, startMs, more = {}) {
  let t = startMs;
  const clock = { now: () => new Date(t), advance: (ms) => (t += ms) };
  const base = join(root, name);
  const env = { OneDrive: join(base, 'OneDrive') };
  const dataDir = join(base, 'datos');
  const open = (extra = {}) => createServices({ dataDir, env, now: clock.now, hostName: name, ...more, ...extra });
  const dev = { name, clock, dataDir, env, open, backupDir: join(base, 'OneDrive', 'Bedrock Atlas', 'Respaldos'), services: await open() };
  return dev;
}

const START = Date.UTC(2026, 11, 22, 21, 5);
const sampleWorld = (extra = {}) => ({ name: 'Mundo de prueba', seed: '-899768065723880815', platform: 'pc', gameVersion: '1.21.132', ...extra });

async function pair() {
  const { root, shared } = newRoot();
  const pc = await device(root, 'PC-SALA', START);
  const phone = await device(root, 'Telefono', START + 30_000);
  await pc.services.settings.set({ syncFolder: shared });
  await phone.services.settings.set({ syncFolder: shared, deviceName: 'Teléfono de prueba' });
  return { root, shared, pc, phone };
}

const close = async (...devs) => {
  for (const d of devs) await d.services.close();
};

const tick = (...devs) => devs.forEach((d) => d.clock.advance(MIN));

test('sin carpeta la sincronización está apagada; el id del dispositivo no cambia al reabrir', async () => {
  const { root } = newRoot();
  const pc = await device(root, 'PC-SALA', START);
  const status = await pc.services.sync.status();
  assert.equal(status.state, 'off');
  assert.equal(status.folder, null);
  assert.equal(status.deviceName, 'PC-SALA');
  assert.equal(status.suggestedFolder, join(pc.env.OneDrive, 'Bedrock Atlas', 'Sincronización'));
  assert.match(status.deviceId, /^[0-9a-f-]{36}$/);
  await assert.rejects(pc.services.sync.now(), /apagada/);

  // El id vive fuera de la base, en device.json.
  assert.equal(JSON.parse(readFileSync(join(pc.dataDir, DEVICE_FILE), 'utf8')).deviceId, status.deviceId);
  await pc.services.close();
  pc.services = await pc.open();
  assert.equal((await pc.services.sync.status()).deviceId, status.deviceId);

  // La carpeta tiene que ser completa y no puede ser la del juego ni la de datos.
  await assert.rejects(pc.services.settings.set({ syncFolder: 'Sincronización' }), /carpeta completa/);
  await assert.rejects(pc.services.settings.set({ syncFolder: join(pc.dataDir, 'sync') }), /fuera de los datos/);
  await assert.rejects(pc.services.settings.set({ deviceName: '   ' }), /nombre/);
  await pc.services.close();
});

test('lo que se crea, edita y borra en un dispositivo llega al otro, y repetir no cambia nada', async () => {
  const { shared, pc, phone } = await pair();
  const pcId = (await pc.services.sync.status()).deviceId;

  const world = await pc.services.worlds.add(sampleWorld());
  const casa = await pc.services.markers.create(world.id, { dim: 'overworld', category: 'base', name: 'Casa', x: 10, z: -20 });
  const bodega = await pc.services.markers.create(world.id, { dim: 'overworld', category: 'storage', name: 'Bodega', x: 30, z: 5, contents: 'Diamantes' });
  const aldea = { dim: 'overworld', type: 'village', predX: 96, predZ: -208 };
  await pc.services.marks.set(world.id, { ...aldea, status: 'moved', realX: 120, realZ: -190, note: 'Con herrería', genVersion: world.genVersion });

  let status = await pc.services.sync.now();
  assert.equal(status.state, 'idle');
  assert.equal(status.lastError, null);
  assert.deepEqual(status.devices, []); // el teléfono todavía no escribió su archivo
  const pcFile = join(shared, syncFileName(pcId));
  const raw = JSON.parse(readFileSync(pcFile, 'utf8'));
  assert.equal(raw.format, SYNC_FILE_FORMAT);
  assert.equal(raw.device.name, 'PC-SALA');
  assert.equal(raw.worlds[0].seed, '-899768065723880815');

  status = await phone.services.sync.now();
  assert.equal(status.revision, 1);
  assert.deepEqual(status.lastChanges, { worlds: 1, marks: 1, markers: 2, removed: 0 });
  assert.deepEqual(status.devices.map((d) => [d.deviceId, d.name, d.problem]), [[pcId, 'PC-SALA', null]]);
  const onPhone = await phone.services.worlds.get(world.id);
  assert.equal(onPhone.name, 'Mundo de prueba');
  assert.equal(onPhone.genVersion, world.genVersion);
  assert.equal(onPhone.sourceFolder, null);
  assert.deepEqual(
    (await phone.services.markers.list(world.id, 'overworld')).map((m) => [m.id, m.name, m.updatedAt]).sort(),
    [[casa.id, 'Casa', casa.updatedAt], [bodega.id, 'Bodega', bodega.updatedAt]].sort(),
  );
  const [mark] = await phone.services.marks.list(world.id, 'overworld');
  assert.equal(mark.status, 'moved');
  assert.equal(mark.note, 'Con herrería');
  assert.equal(mark.genVersion, world.genVersion);

  // Otra vez sin cambios: no se reescribe ningún archivo ni sube la revisión.
  const pcRevision = (await pc.services.sync.now()).revision;
  const before = statSync(pcFile).mtimeMs;
  tick(pc, phone);
  assert.equal((await phone.services.sync.now()).revision, 1);
  assert.equal((await pc.services.sync.now()).revision, pcRevision);
  assert.equal(statSync(pcFile).mtimeMs, before);
  assert.equal(readdirSync(shared).filter((n) => n.endsWith('.tmp')).length, 0);

  // El teléfono edita la casa y la marca; la PC borra la bodega.
  tick(pc, phone);
  await phone.services.markers.update(casa.id, { name: 'Casa del árbol' });
  await phone.services.marks.set(world.id, { ...aldea, status: 'completed', genVersion: world.genVersion });
  await pc.services.markers.remove(bodega.id);
  await phone.services.sync.now();
  status = await pc.services.sync.now();
  assert.deepEqual(status.lastChanges, { worlds: 0, marks: 1, markers: 1, removed: 0 });
  await phone.services.sync.now();
  for (const d of [pc, phone]) {
    assert.deepEqual((await d.services.markers.list(world.id, 'overworld')).map((m) => m.name), ['Casa del árbol'], d.name);
    assert.equal((await d.services.marks.list(world.id, 'overworld'))[0].status, 'completed', d.name);
  }

  // Quitar la marca también viaja.
  tick(pc, phone);
  await pc.services.marks.clear(world.id, aldea);
  await pc.services.sync.now();
  await phone.services.sync.now();
  assert.deepEqual(await phone.services.marks.list(world.id, 'overworld'), []);

  await close(pc, phone);
});

test('borrar un mundo viaja con un respaldo pre-sync, y restaurarlo lo trae de vuelta en todos', async () => {
  const { pc, phone } = await pair();
  const world = await pc.services.worlds.add(sampleWorld());
  await pc.services.markers.create(world.id, { dim: 'nether', category: 'portal', name: 'Portal', x: 1, z: 1 });
  await pc.services.sync.now();
  await phone.services.sync.now();

  tick(pc, phone);
  await phone.services.worlds.remove(world.id);
  await phone.services.sync.now();
  const status = await pc.services.sync.now();
  assert.deepEqual(status.lastChanges, { worlds: 0, marks: 0, markers: 0, removed: 1 });
  assert.equal(await pc.services.worlds.get(world.id), null);
  const safety = (await pc.services.backups.list()).filter((b) => b.kind === 'pre-sync');
  assert.equal(safety.length, 1);
  assert.equal(safety[0].summary.worlds, 1);

  // Sin más cambios, no hay más respaldos.
  tick(pc, phone);
  await pc.services.sync.now();
  assert.equal((await pc.services.backups.list()).filter((b) => b.kind === 'pre-sync').length, 1);

  // La PC restaura el respaldo: el mundo vuelve aquí y no se vuelve a borrar al sincronizar.
  tick(pc, phone);
  await pc.services.backups.restore(safety[0].id);
  // La carpeta de sincronización es de este dispositivo: restaurar no la cambia.
  assert.notEqual((await pc.services.sync.status()).folder, null);
  await pc.services.sync.now();
  assert.equal((await pc.services.worlds.get(world.id))?.name, 'Mundo de prueba');
  await phone.services.sync.now();
  assert.equal((await phone.services.worlds.get(world.id))?.name, 'Mundo de prueba');
  assert.equal((await phone.services.markers.list(world.id, 'nether')).length, 1);
  await close(pc, phone);
});

test('el mismo mundo agregado en los dos se une en uno, sin duplicarlo', async () => {
  const { pc, phone } = await pair();
  const xbox = { name: 'Isla del norte', seed: '4242', platform: 'xbox', gameVersion: '1.21.132' };
  const a = await pc.services.worlds.add(xbox);
  await pc.services.markers.create(a.id, { dim: 'overworld', category: 'base', name: 'Faro', x: 0, z: 0 });
  const b = await phone.services.worlds.add({ ...xbox, name: 'isla del Norte' });
  await phone.services.markers.create(b.id, { dim: 'overworld', category: 'farm', name: 'Granja', x: 5, z: 5 });

  await pc.services.sync.now();
  await phone.services.sync.now();
  await pc.services.sync.now();
  for (const [d, id] of [[pc, a.id], [phone, b.id]]) {
    const worlds = await d.services.worlds.list();
    assert.deepEqual(worlds.map((w) => w.id), [id], d.name);
    assert.deepEqual((await d.services.markers.list(id, 'overworld')).map((m) => m.name).sort(), ['Faro', 'Granja'], d.name);
  }
  // Cada uno conserva su id; el nombre más nuevo queda en los dos.
  assert.equal((await pc.services.worlds.get(a.id)).name, (await phone.services.worlds.get(b.id)).name);
  await close(pc, phone);
});

test('el otro dispositivo se pone al día después de estar apagado o sin la carpeta', async () => {
  const { root, shared, pc, phone } = await pair();
  const world = await pc.services.worlds.add(sampleWorld());
  await pc.services.sync.now();
  await phone.services.sync.now();
  await phone.services.close();

  // Con el teléfono apagado, la PC sigue cambiando cosas.
  tick(pc, phone);
  await pc.services.worlds.update(world.id, { name: 'Mundo renombrado' });
  const portal = await pc.services.markers.create(world.id, { dim: 'nether', category: 'portal', name: 'Portal', x: 8, z: 8 });
  await pc.services.onQuit(); // al cerrar se escribe el archivo
  await pc.services.close();

  // El teléfono vuelve, pero su carpeta no está (sin conexión): no pasa nada malo.
  phone.services = await phone.open();
  const away = join(root, 'fuera');
  renameSync(join(root, 'Compartida'), away);
  rmSync(join(root, 'Compartida'), { recursive: true, force: true });
  // Que la carpeta no se pueda crear: un archivo en su lugar.
  writeFileSync(join(root, 'Compartida'), 'no es carpeta');
  let status = await phone.services.sync.now();
  assert.equal(status.state, 'error');
  assert.match(status.lastError, /carpeta de sincronización/);
  await phone.services.markers.create(world.id, { dim: 'overworld', category: 'other', name: 'Hecho sin conexión', x: 0, z: 0 });

  // La carpeta vuelve: se pone al día en los dos sentidos.
  rmSync(join(root, 'Compartida'));
  renameSync(away, join(root, 'Compartida'));
  status = await phone.services.sync.now();
  assert.equal(status.state, 'idle');
  assert.equal(status.lastError, null);
  assert.equal((await phone.services.worlds.get(world.id)).name, 'Mundo renombrado');
  assert.equal((await phone.services.markers.list(world.id, 'nether'))[0].id, portal.id);

  pc.services = await pc.open();
  await pc.services.sync.now();
  assert.deepEqual((await pc.services.markers.list(world.id, 'overworld')).map((m) => m.name), ['Hecho sin conexión']);
  assert.ok(existsSync(shared));
  await close(pc, phone);
});

test('un archivo a medias, dañado o de una versión más nueva se salta sin romper nada', async () => {
  const { shared, pc, phone } = await pair();
  const world = await pc.services.worlds.add(sampleWorld());
  await pc.services.sync.now();
  const pcId = (await pc.services.sync.status()).deviceId;
  const pcFile = join(shared, syncFileName(pcId));
  const good = readFileSync(pcFile, 'utf8');

  // A medias (OneDrive todavía lo baja).
  writeFileSync(pcFile, good.slice(0, 200));
  // Una copia de conflicto de OneDrive y un .tmp no cuentan como dispositivos.
  writeFileSync(join(shared, `atlas-sync-${pcId}-PC-SALA.json`), good);
  writeFileSync(join(shared, `${syncFileName('99999999-9999-4999-8999-999999999999')}.tmp`), '{');
  // De una versión más nueva de la app.
  const newerId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  writeFileSync(join(shared, syncFileName(newerId)), JSON.stringify({ ...JSON.parse(good), format: SYNC_FILE_FORMAT + 1, device: { id: newerId, name: 'Tableta' } }));
  // Con una generación que este motor no conoce.
  const futureId = 'bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  const future = JSON.parse(good);
  future.device = { id: futureId, name: 'PC nueva' };
  future.worlds[0].genVersion = '99.0';
  writeFileSync(join(shared, syncFileName(futureId)), JSON.stringify(future));

  let status = await phone.services.sync.now();
  assert.equal(status.state, 'idle');
  const problems = Object.fromEntries(status.devices.map((d) => [d.deviceId, d.problem]));
  assert.deepEqual(Object.keys(problems).sort(), [pcId, newerId, futureId].sort());
  assert.match(problems[pcId], /incompleto/);
  assert.match(problems[newerId], /versión más nueva/);
  assert.match(problems[futureId], /99\.0/);
  assert.deepEqual(await phone.services.worlds.list(), []);

  // Cuando el archivo termina de llegar, se usa.
  writeFileSync(pcFile, good);
  status = await phone.services.sync.now();
  assert.equal(status.devices.find((d) => d.deviceId === pcId).problem, null);
  assert.equal((await phone.services.worlds.get(world.id)).name, 'Mundo de prueba');

  // Si otra vez llega a medias, se sigue viendo su nombre y no se borra nada.
  writeFileSync(pcFile, good.slice(0, 100));
  status = await phone.services.sync.now();
  const again = status.devices.find((d) => d.deviceId === pcId);
  assert.equal(again.name, 'PC-SALA');
  assert.match(again.problem, /incompleto/);
  assert.equal((await phone.services.worlds.get(world.id)).name, 'Mundo de prueba');
  await close(pc, phone);
});

test('cambiar la generación en otro dispositivo hace antes un respaldo aquí (regla 4)', async () => {
  const { pc, phone } = await pair();
  const world = await pc.services.worlds.add(sampleWorld({ genVersion: '1.21.60' }));
  await pc.services.sync.now();
  await phone.services.sync.now();
  tick(pc, phone);
  const newest = (await pc.services.app.info()).newestGenVersion;
  await pc.services.worlds.update(world.id, { genVersion: newest });
  await pc.services.sync.now();
  await phone.services.sync.now();
  assert.equal((await phone.services.worlds.get(world.id)).genVersion, newest);
  assert.equal((await phone.services.backups.list()).filter((b) => b.kind === 'pre-gen-change').length, 1);
  await close(pc, phone);
});

test('en segundo plano escribe el archivo poco después de un cambio, y al cerrar', async () => {
  const { root, shared } = newRoot();
  const pc = await device(root, 'PC-SALA', START, { syncTiming: { start: 10, write: 30, watch: 10, interval: 60_000 } });
  await pc.services.settings.set({ syncFolder: shared });
  const id = (await pc.services.sync.status()).deviceId;
  const file = join(shared, syncFileName(id));
  pc.services.startBackgroundSync();
  await new Promise((done) => setTimeout(done, 150));
  assert.ok(existsSync(file), 'la primera sincronización escribe el archivo');

  await pc.services.worlds.add(sampleWorld());
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).worlds.length, 0);
  await new Promise((done) => setTimeout(done, 150));
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).worlds.length, 1);

  // Un cambio justo antes de cerrar llega igual (onQuit no espera al temporizador).
  await pc.services.settings.set({ deviceName: 'PC del estudio' });
  await pc.services.onQuit();
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).device.name, 'PC del estudio');
  await pc.services.close();
});
