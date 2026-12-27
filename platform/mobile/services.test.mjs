// Pruebas de los servicios del teléfono con la misma base que usa la app (sqlite-wasm),
// en memoria. Lo de guardar en OPFS se prueba en el teléfono (docs/android.md).

import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { CAPABILITY_KEYS } from '../../core/api/capabilities.mjs';
import { API_METHODS } from '../../core/api/contract.mjs';
import { LATEST_SCHEMA_VERSION, MIGRATIONS, getSchemaVersion, migrate } from '../../core/db/index.mjs';
import { SIZE, TILE, TILE_BYTES, saveSmallMap } from '../../core/db/real-map.test-helper.mjs';
import { currentLanguage, useLanguage } from '../../core/i18n/index.mjs';
import { createMemoryStore } from '../../core/real-map/store.mjs';
import { loadEngine } from '../../engine/index.mjs';
import { openMemoryDatabase, wrapDatabase } from './sqlite.mjs';
import { MOBILE_HIDDEN_GROUPS, MOBILE_METHODS } from './methods.mjs';
import { UNAVAILABLE, createMobileServices, dispatch } from './services.mjs';

const PNG = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82, 7, 7, 7);
// Una migración más que las de la app, para simular la versión siguiente.
const NEXT_SCHEMA = LATEST_SCHEMA_VERSION + 1;
const MIGRATIONS_NEXT = [...MIGRATIONS, { version: NEXT_SCHEMA, name: 'prueba', up: (db) => db.exec('CREATE TABLE extra (a TEXT)') }];

let sqlite3;
let engine;
before(async () => {
  sqlite3 = await sqlite3InitModule({ print: () => {}, printErr: () => {} });
  engine = await loadEngine();
});

async function setup(options = {}) {
  const db = options.db ?? openMemoryDatabase(sqlite3);
  const copies = [];
  const services = await createMobileServices({
    db,
    appVersion: '0.1.0',
    now: () => new Date('2026-12-22T21:05:00Z'),
    getEngine: async () => engine,
    safetyCopy: async (kind) => copies.push(kind),
    ...options,
  });
  return { db, services, copies };
}

const xboxWorld = (extra = {}) => ({ name: 'Isla de Xbox', seed: '-899768065723880815', platform: 'xbox', gameVersion: '1.21.132', ...extra });

test('implementa cada método del contrato que tiene el teléfono (si se agregan métodos, hay que decidir qué hacer con ellos)', async () => {
  const { services } = await setup();
  for (const name of MOBILE_METHODS) {
    const [group, method] = name.split('.');
    assert.equal(typeof services[group]?.[method], 'function', name);
  }
});

test('los grupos que el teléfono no tiene quedan fuera de window.atlas', async () => {
  const { services } = await setup();
  assert.deepEqual(MOBILE_METHODS, API_METHODS.filter((name) => !MOBILE_HIDDEN_GROUPS.includes(name.split('.')[0])));
  for (const group of MOBILE_HIDDEN_GROUPS) {
    assert.equal(MOBILE_METHODS.some((name) => name.startsWith(`${group}.`)), false, group);
    for (const name of API_METHODS.filter((n) => n.startsWith(`${group}.`))) {
      await assert.rejects(dispatch(services, name, []), /no está disponible/, name);
    }
  }
});

test('app.info dice que es Android y que no tiene lo de la PC', async () => {
  const { services } = await setup();
  const info = await services.app.info();
  assert.equal(info.platform, 'android');
  assert.equal(info.version, '0.1.0');
  assert.equal(info.newestGenVersion, engine.versions[engine.versions.length - 1].name);
  assert.deepEqual(Object.keys(info.capabilities).sort(), [...CAPABILITY_KEYS].sort());
  assert.deepEqual(Object.keys(info.capabilities).filter((key) => info.capabilities[key]), ['updates', 'sync', 'camera']);
});

test('una base nueva queda migrada', async () => {
  const { db, copies } = await setup();
  assert.equal(getSchemaVersion(db), LATEST_SCHEMA_VERSION);
  assert.deepEqual(copies, [], 'una base vacía no necesita copia antes de migrar');
});

test('un mundo escrito a mano: la generación sale de la versión del juego', async () => {
  const { services } = await setup();
  const world = await services.worlds.add(xboxWorld());
  assert.equal(world.platform, 'xbox');
  assert.equal(world.seed, '-899768065723880815');
  assert.equal(world.genVersion, engine.versionForGame('1.21.132').name);
  const latest = await services.worlds.add(xboxWorld({ name: 'Sin versión', gameVersion: null }));
  assert.equal(latest.genVersion, engine.versions[engine.versions.length - 1].name);
  assert.deepEqual((await services.worlds.list()).map((w) => w.name).sort(), ['Isla de Xbox', 'Sin versión']);
  await assert.rejects(services.worlds.add(xboxWorld({ genVersion: '9.9.9' })), /no existe/);
  await assert.rejects(services.worlds.add({ name: 'x', seed: ' ', platform: 'xbox' }), /Falta la semilla/);
});

test('estados de estructuras, marcadores y búsqueda', async () => {
  const { services } = await setup();
  const world = await services.worlds.add(xboxWorld());
  const key = { dim: 'overworld', type: 'village', predX: 136, predZ: -248 };
  await services.marks.set(world.id, { ...key, status: 'found', genVersion: world.genVersion });
  const done = await services.marks.set(world.id, { ...key, status: 'completed', note: 'Ya saqué el botín', genVersion: world.genVersion });
  assert.equal(done.status, 'completed');
  assert.equal(done.note, 'Ya saqué el botín');
  assert.equal((await services.marks.list(world.id, 'overworld')).length, 1);

  const marker = await services.markers.create(world.id, { dim: 'overworld', category: 'base', name: 'Casa', x: 10, z: 20, contents: 'Cofre con diamantes' });
  const edited = await services.markers.update(marker.id, { name: 'Casa del árbol' });
  assert.equal(edited.name, 'Casa del árbol');
  const results = await services.search.query(world.id, 'diamantes');
  assert.equal(results[0].markerId, marker.id);
  assert.equal((await services.search.query(world.id, 'botin'))[0].type, 'village');

  const stats = (await services.worlds.get(world.id)).stats;
  assert.equal(stats.marks.completed, 1);
  assert.equal(stats.markers, 1);

  await services.markers.remove(marker.id);
  await services.marks.clear(world.id, key);
  assert.deepEqual(await services.markers.list(world.id), []);
  assert.deepEqual(await services.marks.list(world.id), []);
});

test('borrar en el teléfono deja la lápida, lista para cuando sincronice', async () => {
  const { db, services } = await setup();
  const world = await services.worlds.add(xboxWorld());
  const marker = await services.markers.create(world.id, { dim: 'overworld', category: 'base', name: 'Casa', x: 1, z: 2 });
  await services.markers.remove(marker.id);
  assert.deepEqual(db.prepare('SELECT id FROM deleted_marker').all(), [{ id: marker.id }]);
  await services.worlds.remove(world.id);
  assert.deepEqual(db.prepare('SELECT id FROM deleted_world').all(), [{ id: world.id }]);
});

test('fotos del mapa: el PNG vuelve igual', async () => {
  const { services } = await setup();
  const world = await services.worlds.add(xboxWorld());
  const snap = await services.snapshots.save(world.id, { dim: 'overworld', genVersion: world.genVersion, x0: 0, z0: 0, x1: 10, z1: 10, scale: 1, png: PNG });
  const png = await services.snapshots.read(snap.id);
  assert.deepEqual([...png], [...PNG]);
  assert.equal((await services.snapshots.list(world.id)).length, 1);
});

test('ajustes: se guardan, menos la carpeta de respaldos', async () => {
  const { services } = await setup();
  const next = await services.settings.set({ theme: 'light', showSlimeChunks: true });
  assert.equal(next.theme, 'light');
  assert.equal((await services.settings.get()).showSlimeChunks, true);
  await assert.rejects(services.settings.set({ backupFolder: '/sdcard/x' }), { message: UNAVAILABLE().backups });
});

test('lo que no está en el teléfono falla con un mensaje en español, sin romper nada', async () => {
  const { services } = await setup();
  const cases = [
    [() => services.worlds.detectLocal(), UNAVAILABLE().localWorlds],
    [() => services.realMaps.read('/sdcard/mundo.mcworld'), UNAVAILABLE().worldCopies],
    [() => services.worlds.export('x', '/a.atlas.json'), UNAVAILABLE().worldFiles],
    [() => services.worlds.previewImport('/a.atlas.json'), UNAVAILABLE().worldFiles],
    [() => services.worlds.import('/a.atlas.json', { mode: 'new' }), UNAVAILABLE().worldFiles],
    [() => services.backups.status(), UNAVAILABLE().backups],
    [() => services.backups.list(), UNAVAILABLE().backups],
    [() => services.backups.create('manual'), UNAVAILABLE().backups],
    [() => services.backups.restore('x'), UNAVAILABLE().backups],
    [() => services.dialog.pickFolder(), UNAVAILABLE().dialogs],
    [() => services.dialog.saveFile({}), UNAVAILABLE().dialogs],
    [() => services.dialog.openFile({}), UNAVAILABLE().dialogs],
    [() => services.app.showInFolder('/x'), UNAVAILABLE().showInFolder],
    [() => services.updates.install(), UNAVAILABLE().updates],
  ];
  for (const [call, message] of cases) await assert.rejects(call(), { message });
  assert.equal((await services.updates.status()).state, 'unsupported');
  assert.equal((await services.updates.check()).currentVersion, '0.1.0');
  // Y la base sigue funcionando.
  assert.deepEqual(await services.worlds.list(), []);
});

test('los mensajes salen en el idioma de cuando se piden, no en el de cuando se abrió', async () => {
  const { services } = await setup({ dataDir: () => `datos:${currentLanguage()}` });
  await useLanguage('en');
  try {
    assert.equal((await services.app.info()).dataDir, 'datos:en');
    await assert.rejects(services.backups.status(), { message: UNAVAILABLE().backups });
  } finally {
    await useLanguage('es');
  }
  await assert.rejects(services.backups.status(), { message: UNAVAILABLE().backups });
});

test('dispatch solo llama métodos del contrato', async () => {
  const { services } = await setup();
  assert.deepEqual(await dispatch(services, 'worlds.list', []), []);
  for (const bad of ['close.call', 'worlds.constructor', 'worlds', '__proto__.x', 'nada.list', 42]) {
    await assert.rejects(dispatch(services, bad, []), /no está disponible/);
  }
  assert.deepEqual(await services.worlds.list(), [], 'la base sigue abierta');
});

test('cambiar la generación de un mundo hace antes una copia interna', async () => {
  const { services, copies } = await setup();
  const world = await services.worlds.add(xboxWorld({ gameVersion: '1.21.120' }));
  const newest = engine.versions[engine.versions.length - 1].name;
  await services.worlds.update(world.id, { lastOpenedAt: '2026-12-22T21:05:00.000Z' });
  assert.deepEqual(copies, [], 'abrir el mundo no copia nada');
  const updated = await services.worlds.update(world.id, { genVersion: newest });
  assert.equal(updated.genVersion, newest);
  assert.deepEqual(copies, ['pre-gen-change']);
});

test('borrar un mundo hace antes una copia interna; si no se puede, no lo borra y lo explica', async () => {
  const { services, copies } = await setup();
  const world = await services.worlds.add(xboxWorld());
  await services.worlds.remove(world.id);
  assert.deepEqual(copies, ['pre-delete']);
  assert.deepEqual(await services.worlds.list(), []);
  await services.worlds.remove(world.id); // ya no está
  assert.deepEqual(copies, ['pre-delete']);

  const full = await setup({
    safetyCopy: async () => {
      throw new Error('No queda espacio.');
    },
  });
  const kept = await full.services.worlds.add(xboxWorld());
  await assert.rejects(full.services.worlds.remove(kept.id), /No se borró «Isla de Xbox».*No queda espacio/);
  assert.equal((await full.services.worlds.list()).length, 1);
});

test('una base con esquema viejo se copia antes de migrar', async () => {
  const db = openMemoryDatabase(sqlite3);
  migrate(db); // esquema actual, con datos
  db.prepare(
    "INSERT INTO world (id, name, seed, platform, gen_version, created_at, updated_at) VALUES ('w', 'Viejo', '1', 'xbox', '1.21.60', 'x', 'x')",
  ).run();
  const { copies } = await setup({ db, migrations: MIGRATIONS_NEXT });
  assert.deepEqual(copies, ['pre-migration']);
  assert.equal(getSchemaVersion(db), NEXT_SCHEMA);
});

test('una base de una versión más nueva de la app no se abre', async () => {
  const db = openMemoryDatabase(sqlite3);
  migrate(db, MIGRATIONS_NEXT);
  await assert.rejects(setup({ db }), /versión más nueva de la app/);
});

test('los datos siguen ahí al cerrar y volver a abrir la base', async () => {
  // En Node no hay OPFS: se guarda la base en el sistema de archivos en memoria de sqlite-wasm.
  const file = `/reabrir-${Date.now()}.db`;
  const first = await setup({ db: wrapDatabase(new sqlite3.oo1.DB(file, 'c')) });
  const world = await first.services.worlds.add(xboxWorld());
  await first.services.markers.create(world.id, { dim: 'nether', category: 'portal', name: 'Portal', x: 1, z: 2 });
  await first.services.marks.set(world.id, { dim: 'overworld', type: 'igloo', predX: 5, predZ: 6, status: 'missing', genVersion: world.genVersion });
  await first.services.close();

  const second = await setup({ db: wrapDatabase(new sqlite3.oo1.DB(file, 'w')) });
  assert.equal((await second.services.worlds.list())[0].name, 'Isla de Xbox');
  assert.equal((await second.services.markers.list(world.id, 'nether'))[0].name, 'Portal');
  assert.equal((await second.services.marks.list(world.id, 'overworld'))[0].status, 'missing');
  await second.services.close();
  await assert.rejects(second.services.worlds.list(), /cerrada/);
});

test('sin copia interna no se borra un mundo ni se cambia su generación', async () => {
  const { services } = await setup({ safetyCopy: undefined });
  const w = await services.worlds.add(xboxWorld());
  await assert.rejects(services.worlds.remove(w.id), /copia de seguridad interna/);
  await assert.rejects(services.worlds.update(w.id, { genVersion: '1.21.50' }), /copia de seguridad interna/);
  assert.equal((await services.worlds.get(w.id)).genVersion, w.genVersion);
  assert.equal((await services.worlds.update(w.id, { name: 'Otro nombre' })).name, 'Otro nombre');
});

test('un mapa real que llegó se liga y se dibuja; al abrir se borra el que nadie usa desde hace más de 30 días', async () => {
  let time = Date.parse('2026-12-22T21:05:00Z');
  const now = () => new Date(time);
  const mapStore = createMemoryStore();
  const used = await saveSmallMap(mapStore);
  await saveSmallMap(mapStore); // sin ligar
  const file = `/mapas-${Date.now()}.db`;
  const first = await setup({ db: wrapDatabase(new sqlite3.oo1.DB(file, 'c')), mapStore, now });
  const world = await first.services.worlds.add(xboxWorld());
  assert.deepEqual((await first.services.realMaps.link(world.id, used.id)).realMap, { id: used.id, name: used.name, readAt: used.readAt, parts: 2, sizeBytes: SIZE });
  assert.deepEqual(await first.services.realMaps.tile(used.id, TILE), TILE_BYTES);
  assert.equal(await first.services.realMaps.progress(), null);
  await first.services.close();
  assert.equal((await mapStore.list()).length, 2);

  // Al abrir se anota que nadie usa el segundo; 31 días después se borra.
  for (const left of [2, 1]) {
    const { services } = await setup({ db: wrapDatabase(new sqlite3.oo1.DB(file, 'w')), mapStore, now });
    await services.close(); // espera la limpieza
    assert.equal((await mapStore.list()).length, left);
    time += 31 * 24 * 3600_000;
  }
  assert.deepEqual(await mapStore.list(), [used.id]);
});

test('un almacén de mapas reales que falla no impide abrir la app', async () => {
  const fail = async () => {
    throw new Error('sin permiso');
  };
  const { services } = await setup({ mapStore: { ...createMemoryStore(), list: fail, files: fail } });
  const world = await services.worlds.add(xboxWorld());
  await assert.rejects(services.realMaps.link(world.id, '5a3c1d10-0000-4000-8000-000000000001'), /sin permiso/);
  assert.deepEqual(await services.worlds.list(), [world]);
  await services.close();
});
