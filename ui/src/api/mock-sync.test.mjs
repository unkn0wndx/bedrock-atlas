// Sincronización con la API en memoria: dos "dispositivos" que comparten el mismo Map de archivos.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { syncFileName } from '../../../core/sync/index.mjs';
import { createMockAtlas } from './mock.js';

const FOLDER = 'C:\\Users\\Usuario\\OneDrive\\Bedrock Atlas\\Sincronización';
const PC = '11111111-1111-4111-8111-111111111111';
const PHONE = '22222222-2222-4222-8222-222222222222';

/** Reloj que avanza un segundo en cada lectura. */
function clock(start) {
  let t = Date.parse(start);
  return () => new Date((t += 1000));
}

async function pair({ empty = true } = {}) {
  const files = new Map();
  const genVersions = async () => ['1.21.60', '26.60'];
  const pc = createMockAtlas({ empty, files, genVersions, deviceId: PC, deviceName: 'PC de la sala', now: clock('2026-12-22T18:00:00.000Z') });
  const phone = createMockAtlas({ empty: true, files, genVersions, deviceId: PHONE, deviceName: 'Teléfono', now: clock('2026-12-22T18:00:30.000Z') });
  await pc.settings.set({ syncFolder: FOLDER });
  await phone.settings.set({ syncFolder: FOLDER });
  return { files, pc, phone };
}

test('apagada al principio; la carpeta tiene que ser completa', async () => {
  const atlas = createMockAtlas({ empty: true });
  const status = await atlas.sync.status();
  assert.equal(status.state, 'off');
  assert.equal(status.folder, null);
  assert.equal(status.suggestedFolder, FOLDER);
  assert.equal(status.deviceName, 'Este dispositivo');
  assert.match(status.deviceId, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  await assert.rejects(atlas.sync.now(), /apagada/);
  await assert.rejects(atlas.settings.set({ syncFolder: 'carpeta' }), /carpeta completa/);
  await assert.rejects(atlas.settings.set({ deviceName: ' ' }), /nombre/);
  assert.equal((await atlas.settings.set({ deviceName: '  Mi   PC ' })).deviceName, 'Mi PC');
  structuredClone(status);
});

test('los datos de ejemplo pasan al otro dispositivo y repetir no cambia nada', async () => {
  const { files, pc, phone } = await pair({ empty: false });
  await pc.sync.now();
  assert.ok(files.has(`${FOLDER}\\${syncFileName(PC)}`));

  const status = await phone.sync.now();
  assert.equal(status.revision, 1);
  assert.deepEqual(status.devices.map((d) => [d.deviceId, d.name, d.problem]), [[PC, 'PC de la sala', null]]);
  const pcWorlds = await pc.worlds.list();
  const phoneWorlds = await phone.worlds.list();
  assert.deepEqual(phoneWorlds.map((w) => w.id).sort(), pcWorlds.map((w) => w.id).sort());
  for (const w of pcWorlds) {
    const other = phoneWorlds.find((x) => x.id === w.id);
    assert.deepEqual(other.stats, w.stats, w.name);
    assert.equal(other.sourceFolder, null); // la carpeta del juego es de cada PC
  }
  // Las fotos del mapa no se sincronizan.
  assert.deepEqual(await phone.snapshots.list(pcWorlds[0].id), []);

  const text = files.get(`${FOLDER}\\${syncFileName(PHONE)}`);
  assert.equal((await phone.sync.now()).revision, 1);
  assert.equal((await pc.sync.now()).revision, 0);
  assert.equal(files.get(`${FOLDER}\\${syncFileName(PHONE)}`), text);
});

test('ediciones y borrados viajan; un mundo borrado deja un respaldo pre-sync', async () => {
  const { pc, phone } = await pair();
  const world = await pc.worlds.add({ name: 'Isla', seed: '4242', platform: 'xbox', genVersion: '26.60' });
  const casa = await pc.markers.create(world.id, { dim: 'overworld', category: 'base', name: 'Casa', x: 1, z: 2 });
  await pc.marks.set(world.id, { dim: 'overworld', type: 'village', predX: 96, predZ: -208, status: 'found', genVersion: '26.60' });
  await pc.sync.now();
  await phone.sync.now();

  await phone.markers.update(casa.id, { name: 'Casa nueva' });
  await pc.marks.clear(world.id, { dim: 'overworld', type: 'village', predX: 96, predZ: -208 });
  await phone.sync.now();
  await pc.sync.now();
  await phone.sync.now();
  for (const atlas of [pc, phone]) {
    assert.deepEqual((await atlas.markers.list(world.id)).map((m) => m.name), ['Casa nueva']);
    assert.deepEqual(await atlas.marks.list(world.id, 'overworld'), []);
  }

  await phone.worlds.remove(world.id);
  await phone.sync.now();
  const status = await pc.sync.now();
  assert.equal(status.lastChanges.removed, 1);
  assert.deepEqual(await pc.worlds.list(), []);
  const [safety] = (await pc.backups.list()).filter((b) => b.kind === 'pre-sync');
  assert.equal(safety.summary.worlds, 1);

  // Restaurarlo lo trae de vuelta, también al otro.
  await pc.backups.restore(safety.id);
  await pc.sync.now();
  assert.equal((await pc.worlds.list()).length, 1);
  await phone.sync.now();
  assert.deepEqual((await phone.worlds.list()).map((w) => w.name), ['Isla']);
});

test('un archivo dañado de otro dispositivo se salta con un mensaje claro', async () => {
  const { files, pc, phone } = await pair();
  await pc.worlds.add({ name: 'Isla', seed: '4242', platform: 'xbox', genVersion: '26.60' });
  await pc.sync.now();
  const path = `${FOLDER}\\${syncFileName(PC)}`;
  const good = files.get(path);
  await phone.sync.now();
  files.set(path, good.slice(0, 50));
  let status = await phone.sync.now();
  assert.equal(status.state, 'idle');
  assert.match(status.devices[0].problem, /incompleto/);
  assert.equal(status.devices[0].name, 'PC de la sala'); // el de la vez anterior
  assert.equal((await phone.worlds.list()).length, 1); // lo que ya llegó no se borra
  files.set(path, good);
  status = await phone.sync.now();
  assert.equal(status.devices[0].problem, null);
  assert.equal((await phone.worlds.list()).length, 1);
});

test('la plataforma viaja y no se ve la fecha que usa la sincronización', async () => {
  const { pc, phone } = await pair();
  const world = await pc.worlds.add({ name: 'Isla', seed: '4242', platform: 'xbox', genVersion: '26.60' });
  await pc.sync.now();
  await phone.sync.now();
  const edited = await phone.worlds.update(world.id, { platform: 'playstation' });
  assert.equal('platformAt' in edited, false);
  await phone.sync.now();
  await pc.sync.now();
  assert.deepEqual((await pc.worlds.list()).map((w) => [w.id, w.platform]), [[world.id, 'playstation']]);
});

test('un cambio sobre datos de un reloj adelantado gana, y lo restaurado no se vuelve a borrar', async () => {
  const { files, pc } = await pair();
  const genVersions = async () => ['1.21.60', '26.60'];
  const late = createMockAtlas({ empty: true, files, genVersions, deviceId: '33333333-3333-4333-8333-333333333333', now: clock('2026-12-22T10:00:00.000Z') });
  await late.settings.set({ syncFolder: FOLDER });
  const world = await pc.worlds.add({ name: 'Isla', seed: '4242', platform: 'xbox', genVersion: '26.60' });
  const casa = await pc.markers.create(world.id, { dim: 'overworld', category: 'base', name: 'Casa', x: 1, z: 2 });
  const pozo = await pc.markers.create(world.id, { dim: 'overworld', category: 'base', name: 'Pozo', x: 5, z: 6 });
  await pc.marks.set(world.id, { dim: 'overworld', type: 'village', predX: 96, predZ: -208, status: 'found', genVersion: '26.60' });
  await pc.sync.now();
  await late.sync.now();
  const backup = await late.backups.create();
  await late.markers.update(casa.id, { name: 'Casa nueva' });
  await late.markers.remove(pozo.id);
  await late.marks.clear(world.id, { dim: 'overworld', type: 'village', predX: 96, predZ: -208 });
  await late.sync.now();
  await pc.sync.now();
  assert.deepEqual((await pc.markers.list(world.id)).map((m) => m.name), ['Casa nueva']);
  assert.deepEqual(await pc.marks.list(world.id, 'overworld'), []);

  // La PC está apagada cuando se restaura: su archivo, con las lápidas, llega después.
  const pcPath = `${FOLDER}\\${syncFileName(PC)}`;
  const saved = files.get(pcPath);
  files.delete(pcPath);
  await late.backups.restore(backup.id);
  await late.sync.now();
  files.set(pcPath, saved);
  await late.sync.now();
  assert.deepEqual((await late.markers.list(world.id)).map((m) => m.name).sort(), ['Casa nueva', 'Pozo']);
});

test('importar un archivo recupera lo borrado aunque el otro dispositivo tenga la lápida', async () => {
  const { pc, phone } = await pair();
  const world = await pc.worlds.add({ name: 'Isla', seed: '4242', platform: 'xbox', genVersion: '26.60' });
  const casa = await pc.markers.create(world.id, { dim: 'overworld', category: 'base', name: 'Casa', x: 1, z: 2 });
  const { file } = await pc.worlds.export(world.id, 'D:\\isla.atlas.json');
  await pc.markers.remove(casa.id);
  await pc.sync.now();
  await phone.sync.now();
  await pc.worlds.import(file, { mode: 'merge', targetWorldId: world.id });
  for (const atlas of [pc, phone, pc]) await atlas.sync.now();
  for (const atlas of [pc, phone]) assert.deepEqual((await atlas.markers.list(world.id)).map((m) => m.name), ['Casa']);
});

test('el archivo propio vaciado se vuelve a escribir, y de las copias "(1)" se usa la más nueva', async () => {
  const { files, pc, phone } = await pair();
  const world = await pc.worlds.add({ name: 'Isla', seed: '4242', platform: 'xbox', genVersion: '26.60' });
  await pc.sync.now();
  const path = `${FOLDER}\\${syncFileName(PC)}`;
  const old = files.get(path);
  files.set(path, '');
  await pc.sync.now();
  assert.equal(JSON.parse(files.get(path)).worlds.length, 1);

  await pc.worlds.update(world.id, { name: 'Isla nueva' });
  await pc.sync.now();
  files.set(path.replace('.json', ' (1).json'), files.get(path));
  files.set(path, old);
  assert.equal((await phone.sync.now()).devices.length, 1);
  assert.equal((await phone.worlds.get(world.id)).name, 'Isla nueva');
});

test('el mapa real pasa como referencia: el otro dispositivo sabe cuál es aunque todavía no lo tenga', async () => {
  const files = new Map();
  const options = { empty: true, files, genVersions: async () => ['1.21.60', '26.60'], realMapDelay: 0 };
  const pc = createMockAtlas({ ...options, deviceId: PC, now: clock('2026-12-22T18:00:00.000Z') });
  const phone = createMockAtlas({ ...options, deviceId: PHONE, now: clock('2026-12-22T18:00:30.000Z') });
  for (const atlas of [pc, phone]) await atlas.settings.set({ syncFolder: FOLDER });
  const world = await pc.worlds.add({ name: 'Mundo de prueba', seed: '4242', platform: 'xbox', gameVersion: '26.60' });
  const { id } = await pc.realMaps.read('C:\\Copias\\mundo.mcworld');
  const linked = await pc.realMaps.link(world.id, id);
  await pc.sync.now();
  const status = await phone.sync.now();
  assert.deepEqual([status.realMaps, status.realMapsError], [null, null]);
  const got = await phone.worlds.get(world.id);
  assert.deepEqual([got.realMap, got.isCustomMap], [linked.realMap, true]);
  assert.equal(await phone.realMaps.index(id), null);

  await phone.realMaps.link(world.id, null);
  await phone.sync.now();
  await pc.sync.now();
  assert.equal((await pc.worlds.get(world.id)).realMap, null);
});
