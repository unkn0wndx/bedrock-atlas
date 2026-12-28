// Pruebas de punta a punta de los servicios: base real de SQLite en una carpeta temporal.

import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, test } from 'node:test';
import { DESKTOP_CAPABILITIES } from '../../core/api/capabilities.mjs';
import { API_METHODS, MAIN_PROCESS_METHODS } from '../../core/api/contract.mjs';
import { LATEST_SCHEMA_VERSION, MIGRATIONS, getSchemaVersion } from '../../core/db/index.mjs';
import { TAG } from '../../core/worlds/leveldat.mjs';
import { loadEngine } from '../../engine/index.mjs';
import { createServices } from './services.mjs';

// La versión sale de package.json: así la prueba no se rompe al subir de versión.
const APP_VERSION = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version;

const HOUR = 3600 * 1000;
const PNG = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82, 7, 7, 7);
const NEXT_SCHEMA = LATEST_SCHEMA_VERSION + 1;
const MIGRATIONS_NEXT = [...MIGRATIONS, { version: NEXT_SCHEMA, name: 'prueba', up: (db) => db.exec('CREATE TABLE extra (a TEXT)') }];

const roots = [];
after(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

/** Carpeta temporal, reloj controlado y servicios abiertos. */
async function setup({ env: extraEnv = {}, ...options } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'atlas-test-'));
  roots.push(root);
  let t = new Date(2026, 11, 22, 21, 5, 0).getTime();
  const clock = { now: () => new Date(t), advance: (ms) => (t += ms) };
  const env = { OneDrive: join(root, 'OneDrive'), ...extraEnv };
  const dataDir = join(root, 'datos');
  const open = (more = {}) => createServices({ dataDir, env, now: clock.now, hostName: 'PC de prueba', ...options, ...more });
  const services = await open();
  return { root, dataDir, env, clock, services, open, backupDir: join(root, 'OneDrive', 'Bedrock Atlas', 'Respaldos') };
}

const sampleWorld = (extra = {}) => ({ name: 'Mundo de prueba', seed: '4242', platform: 'pc', gameVersion: '1.21.132', ...extra });

const byKind = (list, kind) => list.filter((b) => b.kind === kind);

test('implementa cada método del contrato (menos los del proceso principal)', async (t) => {
  const { services } = await setup();
  t.after(() => services.close());
  for (const name of API_METHODS) {
    if (MAIN_PROCESS_METHODS.includes(name)) continue;
    const [group, method] = name.split('.');
    assert.equal(typeof services[group]?.[method], 'function', name);
  }
  assert.equal(typeof services.onQuit, 'function');
  assert.equal(typeof services.close, 'function');
});

test('una base nueva queda migrada, sin respaldos, y app.info dice las versiones', async () => {
  const { services, dataDir, backupDir } = await setup();
  const engine = await loadEngine();
  assert.deepEqual(await services.app.info(), {
    version: APP_VERSION,
    newestGenVersion: engine.versions[engine.versions.length - 1].name,
    dataDir,
    capabilities: { ...DESKTOP_CAPABILITIES, googleDrive: false },
  });
  assert.deepEqual(await services.worlds.list(), []);
  assert.deepEqual(await services.backups.list(), []);
  assert.deepEqual(await services.backups.status(), { lastBackupAt: null, lastResult: null, lastError: null, folder: backupDir });
  await services.close();
  const db = new DatabaseSync(join(dataDir, 'atlas.db'), { readOnly: true });
  assert.equal(getSchemaVersion(db), LATEST_SCHEMA_VERSION);
  db.close();
  assert.equal(existsSync(backupDir), false);
  await assert.rejects(services.worlds.list(), /cerrada/);
});

test('agrega mundos y calcula la generación con el motor si no viene', async (t) => {
  const { services } = await setup();
  t.after(() => services.close());
  const engine = await loadEngine();
  const newest = engine.versions[engine.versions.length - 1].name;

  const pc = await services.worlds.add(sampleWorld({ seed: ' 4242 ' }));
  assert.equal(pc.seed, '4242');
  assert.equal(pc.genVersion, engine.versionForGame('1.21.132').name);
  assert.equal(pc.genVersion, '1.21.60');

  const xbox = await services.worlds.add({ name: 'Isla del norte', seed: '-899768065723880815', platform: 'xbox' });
  assert.equal(xbox.genVersion, newest);
  assert.equal(xbox.seed, '-899768065723880815');

  const pinned = await services.worlds.add(sampleWorld({ genVersion: '1.21.50' }));
  assert.equal(pinned.genVersion, '1.21.50');

  await assert.rejects(services.worlds.add(sampleWorld({ genVersion: '9.9' })), /no existe/);
  await assert.rejects(services.worlds.add(sampleWorld({ seed: 'hola' })), /Seed no numérica/);
  await assert.rejects(services.worlds.add(sampleWorld({ seed: '' })), /Falta la semilla/);
  await assert.rejects(services.worlds.add(sampleWorld({ gameVersion: 'reciente' })), /Versión del juego no válida/);
  assert.equal((await services.worlds.list()).length, 3);

  await services.worlds.remove(pinned.id);
  assert.equal(await services.worlds.get(pinned.id), null);
});

test('marcas, marcadores, búsqueda y fotos sobreviven a cerrar y abrir la app', async () => {
  const { services, open } = await setup();
  const w = await services.worlds.add(sampleWorld());
  const key = { dim: 'overworld', type: 'village', predX: 96, predZ: -208 };
  await services.marks.set(w.id, { ...key, status: 'moved', realX: 120, realY: 70, realZ: -190, note: 'Aldea con herrería', genVersion: '1.21.60' });
  await services.marks.set(w.id, { dim: 'nether', type: 'fortress', predX: 0, predZ: 16, status: 'completed', genVersion: '1.21.60' });
  await assert.rejects(services.marks.set(w.id, { ...key, status: 'found', genVersion: '0.0.1' }), /no existe/);
  const chest = await services.markers.create(w.id, { dim: 'overworld', category: 'storage', name: 'Bodega', x: 10, y: 64, z: 20, contents: 'Diamantes y hierro' });
  const snap = await services.snapshots.save(w.id, { dim: 'overworld', genVersion: '1.21.60', x0: -256, z0: -256, x1: 256, z1: 256, scale: 2, png: PNG });
  await services.close();

  const again = await open();
  try {
    const [moved] = await again.marks.list(w.id, 'overworld');
    assert.deepEqual([moved.status, moved.predX, moved.predZ, moved.realX, moved.realY, moved.realZ], ['moved', 96, -208, 120, 70, -190]);
    assert.equal((await again.marks.list(w.id, 'nether')).length, 1);
    assert.deepEqual((await again.markers.list(w.id)).map((m) => m.id), [chest.id]);
    assert.deepEqual((await again.worlds.get(w.id)).stats, {
      marks: { unchecked: 0, found: 0, completed: 1, missing: 0, moved: 1, hidden: 0 },
      markers: 1,
    });

    const results = await again.search.query(w.id, 'diam');
    assert.deepEqual(results.map((r) => [r.kind, r.markerId]), [['marker', chest.id]]);
    const [village] = await again.search.query(w.id, 'herreria');
    assert.deepEqual([village.kind, village.x, village.z, village.type], ['mark', 120, -190, 'village']);

    assert.deepEqual((await again.snapshots.list(w.id)).map((s) => s.id), [snap.id]);
    const png = await again.snapshots.read(snap.id);
    assert.ok(png instanceof Uint8Array);
    assert.deepEqual([...png], [...PNG]);
    // Todo lo que devuelven los servicios se puede mandar por IPC.
    structuredClone(await again.worlds.list());
    structuredClone(results);

    await again.marks.clear(w.id, key);
    assert.equal((await again.marks.list(w.id, 'overworld')).length, 0);
    await again.markers.update(chest.id, { name: 'Bodega grande' });
    await again.markers.remove(chest.id);
    assert.deepEqual(await again.markers.list(w.id), []);
  } finally {
    await again.close();
  }
});

test('los ajustes usan OneDrive por defecto y revisan la carpeta nueva', async (t) => {
  const { services, root, backupDir } = await setup();
  t.after(() => services.close());
  const s = await services.settings.get();
  assert.equal(s.backupFolder, backupDir);
  assert.equal(s.backupKeep, 30);
  assert.equal(s.theme, 'dark');

  await assert.rejects(services.settings.set({ backupFolder: 'Respaldos' }), /carpeta completa/);
  const other = join(root, 'Otra carpeta', 'Respaldos');
  const changed = await services.settings.set({ backupFolder: other, backupSchedule: 'weekly' });
  assert.equal(changed.backupFolder, other);
  assert.equal(changed.backupSchedule, 'weekly');
  assert.ok(existsSync(other));
  assert.equal((await services.backups.status()).folder, other);
  await assert.rejects(services.settings.set({ theme: 'rosa' }), /no es una opción válida/);
});

test('sin OneDrive, la carpeta por defecto está en Documentos', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'atlas-test-'));
  roots.push(root);
  const services = await createServices({ dataDir: join(root, 'datos'), env: { USERPROFILE: join(root, 'test-user') } });
  t.after(() => services.close());
  assert.equal((await services.settings.get()).backupFolder, join(root, 'test-user', 'Documents', 'Bedrock Atlas', 'Respaldos'));
});

test('un respaldo manual es un solo archivo con la fecha, el tipo y su resumen', async (t) => {
  const { services, backupDir } = await setup();
  t.after(() => services.close());
  const w = await services.worlds.add(sampleWorld());
  await services.markers.create(w.id, { dim: 'overworld', category: 'base', name: 'Casa', x: 0, z: 0 });

  const b = await services.backups.create();
  assert.match(b.id, /^atlas-2026-12-22T21-05-00-manual_PC de prueba_[0-9a-f]{8}\.db$/);
  assert.deepEqual(b.device, { name: 'PC de prueba', own: true });
  assert.equal(b.kind, 'manual');
  assert.equal(b.createdAt, new Date(2026, 11, 22, 21, 5, 0).toISOString());
  assert.deepEqual(b.summary, { worlds: 1, markers: 1, marks: 0, snapshots: 0 });
  assert.ok(b.sizeBytes > 0);
  assert.deepEqual(readdirSync(backupDir), [b.id]); // sin -wal, -shm ni .tmp

  const copy = new DatabaseSync(join(backupDir, b.id), { readOnly: true });
  assert.equal(copy.prepare('PRAGMA journal_mode').get().journal_mode, 'delete');
  assert.equal(copy.prepare('SELECT name FROM world').get().name, 'Mundo de prueba');
  copy.close();

  assert.deepEqual(await services.backups.list(), [b]);
  assert.deepEqual(await services.backups.status(), { lastBackupAt: b.createdAt, lastResult: 'ok', lastError: null, folder: backupDir });

  // Otro en el mismo segundo no pisa al primero.
  const second = await services.backups.create('manual');
  assert.equal(second.id, b.id.replace('-manual_', '-manual-2_'));
  assert.deepEqual((await services.backups.list()).map((x) => x.id), [second.id, b.id]);
  await assert.rejects(services.backups.create('semanal'), /Tipo de respaldo no válido/);
});

test('si el respaldo falla, el error queda en el estado y cerrar la app no falla', async (t) => {
  const { services, root, clock } = await setup();
  t.after(() => services.close());
  await services.worlds.add(sampleWorld());
  const ok = await services.backups.create();
  const usb = join(root, 'usb');
  await services.settings.set({ backupFolder: join(usb, 'Respaldos') });
  rmSync(usb, { recursive: true, force: true });
  writeFileSync(usb, 'un archivo donde iba la carpeta');

  await assert.rejects(services.backups.create(), /No se pudo hacer el respaldo/);
  const status = await services.backups.status();
  assert.equal(status.lastResult, 'error');
  assert.ok(status.lastError);
  assert.equal(status.lastBackupAt, ok.createdAt); // el último que sí salió
  clock.advance(48 * HOUR);
  assert.equal(await services.onQuit(), null);
  assert.equal((await services.backups.status()).lastResult, 'error');
});

test('el resumen de un respaldo se lee del archivo (también de otra sesión)', async () => {
  const { services, open } = await setup();
  const w = await services.worlds.add(sampleWorld());
  await services.marks.set(w.id, { dim: 'overworld', type: 'igloo', predX: 0, predZ: 0, status: 'found', genVersion: '1.21.60' });
  await services.snapshots.save(w.id, { dim: 'overworld', genVersion: '1.21.60', x0: 0, z0: 0, x1: 1, z1: 1, scale: 1, png: PNG });
  const b = await services.backups.create();
  await services.close();
  const again = await open();
  try {
    assert.deepEqual(await again.backups.list(), [b]);
    assert.deepEqual(b.summary, { worlds: 1, markers: 0, marks: 1, snapshots: 1 });
  } finally {
    await again.close();
  }
});

test('al cerrar la app solo hay respaldo automático cuando toca', async (t) => {
  const { services, clock } = await setup();
  t.after(() => services.close());
  assert.equal(await services.onQuit(), null, 'sin datos no hay nada que respaldar');

  const w = await services.worlds.add(sampleWorld());
  const first = await services.onQuit();
  assert.equal(first.kind, 'auto');
  assert.equal(await services.onQuit(), null);
  clock.advance(19 * HOUR);
  assert.equal(await services.onQuit(), null);
  clock.advance(2 * HOUR);
  assert.equal((await services.onQuit()).kind, 'auto');

  await services.settings.set({ backupSchedule: 'manual' });
  clock.advance(48 * HOUR);
  assert.equal(await services.onQuit(), null);

  // "Cada vez que cambie algo": cambiar el ajuste ya es un cambio.
  await services.settings.set({ backupSchedule: 'on-change' });
  clock.advance(1000);
  assert.ok(await services.onQuit());
  clock.advance(1000);
  assert.equal(await services.onQuit(), null);
  await services.worlds.update(w.id, { lastOpenedAt: clock.now().toISOString() });
  assert.equal(await services.onQuit(), null, 'abrir un mundo no es un cambio');
  await services.markers.create(w.id, { dim: 'overworld', category: 'base', name: 'Casa', x: 0, z: 0 });
  clock.advance(1000);
  assert.ok(await services.onQuit());
  // Un respaldo manual también cuenta como "ya respaldado".
  await services.markers.create(w.id, { dim: 'overworld', category: 'base', name: 'Casa 2', x: 0, z: 0 });
  await services.backups.create('manual');
  assert.equal(await services.onQuit(), null);
});

test('la rotación conserva los automáticos más nuevos y nunca borra los demás', async (t) => {
  const { services, clock } = await setup();
  t.after(() => services.close());
  await services.settings.set({ backupKeep: 2 });
  const w = await services.worlds.add(sampleWorld());
  const manual = await services.backups.create('manual');
  const autos = [];
  for (let i = 0; i < 3; i++) {
    clock.advance(21 * HOUR);
    if (i === 1) await services.worlds.update(w.id, { genVersion: '26.60' });
    autos.push(await services.onQuit());
  }
  const list = await services.backups.list();
  assert.deepEqual(byKind(list, 'auto').map((b) => b.id), [autos[2].id, autos[1].id]);
  assert.deepEqual(byKind(list, 'manual').map((b) => b.id), [manual.id]);
  assert.equal(byKind(list, 'pre-gen-change').length, 1);
});

test('cambiar la generación de un mundo hace antes un respaldo pre-gen-change', async (t) => {
  const { services, clock } = await setup();
  t.after(() => services.close());
  const w = await services.worlds.add(sampleWorld());
  await services.marks.set(w.id, { dim: 'overworld', type: 'village', predX: 0, predZ: 0, status: 'completed', genVersion: '1.21.60' });

  await assert.rejects(services.worlds.update(w.id, { genVersion: '9.9' }), /no existe/);
  assert.deepEqual(await services.backups.list(), []);

  clock.advance(1000);
  const updated = await services.worlds.update(w.id, { genVersion: '26.60' });
  assert.equal(updated.genVersion, '26.60');
  const [pre] = await services.backups.list();
  assert.equal(pre.kind, 'pre-gen-change');
  assert.deepEqual(pre.summary, { worlds: 1, markers: 0, marks: 1, snapshots: 0 });
  // El respaldo tiene el mundo como estaba antes del cambio.
  const { backupFolder } = await services.settings.get();
  const copy = new DatabaseSync(join(backupFolder, pre.id), { readOnly: true });
  assert.equal(copy.prepare('SELECT gen_version FROM world').get().gen_version, '1.21.60');
  copy.close();

  // Sin cambio de generación no hay respaldo; la marca sigue ahí (regla 5).
  await services.worlds.update(w.id, { genVersion: '26.60', name: 'Mundo principal' });
  assert.equal((await services.backups.list()).length, 1);
  assert.equal((await services.marks.list(w.id, 'overworld'))[0].genVersion, '1.21.60');
});

test('restaurar devuelve los datos y antes guarda una copia que permite deshacerlo', async (t) => {
  const { services, clock, dataDir } = await setup();
  t.after(() => services.close());
  const w = await services.worlds.add(sampleWorld({ name: 'Mundo principal' }));
  await services.markers.create(w.id, { dim: 'overworld', category: 'storage', name: 'Bodega', x: 0, z: 0, contents: 'Diamantes' });
  const before = await services.backups.create();

  clock.advance(60_000);
  await services.markers.create(w.id, { dim: 'overworld', category: 'farm', name: 'Granja nueva', x: 50, z: 50 });
  await services.worlds.update(w.id, { name: 'Mundo renombrado' });
  await services.marks.set(w.id, { dim: 'overworld', type: 'igloo', predX: 0, predZ: 0, status: 'found', genVersion: '1.21.60' });

  clock.advance(60_000);
  const { safetyBackupId } = await services.backups.restore(before.id);
  assert.match(safetyBackupId, /^atlas-2026-12-22T21-07-00-pre-restore_/);
  assert.equal((await services.worlds.get(w.id)).name, 'Mundo principal');
  assert.deepEqual((await services.markers.list(w.id)).map((m) => m.name), ['Bodega']);
  assert.deepEqual(await services.marks.list(w.id), []);
  assert.equal((await services.search.query(w.id, 'diamantes')).length, 1);
  assert.equal((await services.search.query(w.id, 'granja')).length, 0);

  const safety = (await services.backups.list()).find((b) => b.id === safetyBackupId);
  assert.deepEqual(safety.summary, { worlds: 1, markers: 2, marks: 1, snapshots: 0 });
  assert.equal((await services.backups.status()).lastResult, 'ok');
  assert.deepEqual(readdirSync(dataDir).filter((f) => f.includes('restore')), []);

  // Deshacer: restaurar la copia de seguridad trae de vuelta lo nuevo.
  clock.advance(60_000);
  await services.backups.restore(safetyBackupId);
  assert.equal((await services.worlds.get(w.id)).name, 'Mundo renombrado');
  assert.equal((await services.markers.list(w.id)).length, 2);
  assert.equal((await services.marks.list(w.id)).length, 1);
  assert.equal(byKind(await services.backups.list(), 'pre-restore').length, 2);
  // Lo restaurado ya está respaldado: no queda como cambio pendiente.
  await services.settings.set({ backupSchedule: 'on-change' });
  assert.ok(await services.onQuit());
  assert.equal(await services.onQuit(), null);
});

test('restaurar conserva la carpeta de respaldos de esta PC y trae el resto de los ajustes', async (t) => {
  const { services, root, clock } = await setup();
  t.after(() => services.close());
  const folderB = join(root, 'PC vieja', 'Respaldos');
  await services.settings.set({ backupFolder: folderB, theme: 'light' });
  await services.worlds.add(sampleWorld());
  const old = await services.backups.create();

  // En "otra PC": otra carpeta, otro tema, y el respaldo copiado ahí.
  const folderC = join(root, 'PC nueva', 'Respaldos');
  await services.settings.set({ backupFolder: folderC, theme: 'dark' });
  copyFileSync(join(folderB, old.id), join(folderC, old.id));
  clock.advance(1000);
  await services.backups.restore(old.id);

  const s = await services.settings.get();
  assert.equal(s.backupFolder, folderC);
  assert.equal(s.theme, 'light');
  assert.equal((await services.backups.status()).folder, folderC);
});

test('restaurar rechaza ids raros y respaldos de una versión más nueva de la app', async (t) => {
  const { services, backupDir } = await setup();
  t.after(() => services.close());
  await services.worlds.add(sampleWorld());
  await assert.rejects(services.backups.restore('../datos/atlas.db'), /no es válido/);
  await assert.rejects(services.backups.restore('atlas-2026-01-01T00-00-00-auto.db'), /ya no está/);

  const b = await services.backups.create();
  const file = new DatabaseSync(join(backupDir, b.id));
  file.prepare("UPDATE meta SET value = '99' WHERE key = 'schema_version'").run();
  file.close();
  await assert.rejects(services.backups.restore(b.id), /versión más nueva/);

  writeFileSync(join(backupDir, 'atlas-2026-01-01T00-00-00-manual.db'), 'no soy una base de datos');
  await assert.rejects(services.backups.restore('atlas-2026-01-01T00-00-00-manual.db'), /no es un respaldo|dañado|abrir/);
  // Ninguno de los intentos hizo respaldo pre-restore ni cambió los datos.
  assert.equal(byKind(await services.backups.list(), 'pre-restore').length, 0);
  assert.equal((await services.worlds.list()).length, 1);
});

test('abrir una base con un esquema viejo hace antes un respaldo pre-migration', async () => {
  const { services, open, dataDir } = await setup();
  const w = await services.worlds.add(sampleWorld());
  await services.close();

  const migrated = await open({ migrations: MIGRATIONS_NEXT });
  try {
    const [pre] = await migrated.backups.list();
    assert.equal(pre.kind, 'pre-migration');
    assert.deepEqual(pre.summary, { worlds: 1, markers: 0, marks: 0, snapshots: 0 });
    assert.equal((await migrated.worlds.get(w.id)).name, 'Mundo de prueba');
    // Restaurar ese respaldo (esquema anterior) lo vuelve a migrar.
    await migrated.backups.restore(pre.id);
    assert.equal((await migrated.worlds.list()).length, 1);
  } finally {
    await migrated.close();
  }
  const db = new DatabaseSync(join(dataDir, 'atlas.db'), { readOnly: true });
  assert.equal(getSchemaVersion(db), NEXT_SCHEMA);
  db.close();

  // Abrir otra vez con el mismo esquema no hace más respaldos.
  const again = await open({ migrations: MIGRATIONS_NEXT });
  assert.equal(byKind(await again.backups.list(), 'pre-migration').length, 1);
  await again.close();
});

test('si la carpeta de respaldos no está, el pre-migration queda junto a la base', async () => {
  const { services, open, root, dataDir } = await setup();
  const usb = join(root, 'usb');
  await services.settings.set({ backupFolder: join(usb, 'Respaldos') });
  await services.worlds.add(sampleWorld());
  await services.close();
  rmSync(usb, { recursive: true, force: true });
  writeFileSync(usb, 'un archivo donde iba la carpeta');

  const migrated = await open({ migrations: MIGRATIONS_NEXT });
  await migrated.close();
  const local = readdirSync(join(dataDir, 'Respaldos'));
  assert.equal(local.length, 1);
  assert.match(local[0], /-pre-migration_.*\.db$/);
});

test('no abre una base de una versión más nueva de la app', async () => {
  const { services, open, dataDir } = await setup();
  await services.close();
  const db = new DatabaseSync(join(dataDir, 'atlas.db'));
  db.prepare("UPDATE meta SET value = '99' WHERE key = 'schema_version'").run();
  db.close();
  await assert.rejects(open(), /versión más nueva/);
});

// ---------------------------------------------------------------- mundos de la PC

function buildLevelDat({ name, seed, version }) {
  const parts = [];
  const u8 = (v) => parts.push(Uint8Array.of(v));
  const num = (bytes, set) => {
    const b = new Uint8Array(bytes);
    set(new DataView(b.buffer));
    parts.push(b);
  };
  const str = (s) => {
    const e = new TextEncoder().encode(s);
    num(2, (d) => d.setUint16(0, e.length, true));
    parts.push(e);
  };
  u8(TAG.Compound); str('');
  u8(TAG.String); str('LevelName'); str(name);
  u8(TAG.Long); str('RandomSeed'); num(8, (d) => d.setBigInt64(0, seed, true));
  u8(TAG.List); str('lastOpenedWithVersion'); u8(TAG.Int); num(4, (d) => d.setInt32(0, version.length, true));
  for (const v of version) num(4, (d) => d.setInt32(0, v, true));
  u8(TAG.End);
  const size = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(8 + size);
  const dv = new DataView(out.buffer);
  dv.setInt32(0, 10, true);
  dv.setInt32(4, size, true);
  let o = 8;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

function snapshotTree(dir) {
  return readdirSync(dir, { recursive: true })
    .map((f) => {
      const st = statSync(join(dir, f));
      return `${f}:${st.size}:${st.mtimeMs}`;
    })
    .sort();
}

test('worlds.player lee la carpeta del mundo que vino de esta PC', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'atlas-test-'));
  roots.push(root);
  const place = { dim: 'nether', x: 1, y: 2, z: 3, bed: null, savedAt: '2026-12-20T10:00:00.000Z' };
  const asked = [];
  const services = await createServices({
    dataDir: join(root, 'datos'),
    env: {},
    readWorldPlayer: async (folder) => {
      asked.push(folder);
      return place;
    },
  });
  t.after(() => services.close());
  const pc = await services.worlds.add({ name: 'Mundo', seed: '1', platform: 'pc', gameVersion: '26.60', sourceFolder: join(root, 'mundo1') });
  const console = await services.worlds.add({ name: 'Otro', seed: '2', platform: 'xbox', gameVersion: '26.60' });
  assert.deepEqual(await services.worlds.player(pc.id), place);
  assert.equal(await services.worlds.player(console.id), null);
  assert.deepEqual(asked, [join(root, 'mundo1')]);
});

test('al detectar, anota la versión nueva del juego en los mundos ya agregados y no cambia su mapa', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'atlas-test-'));
  roots.push(root);
  const folder = join(root, 'AppData', 'Minecraft Bedrock', 'Users', '1234', 'games', 'com.mojang', 'minecraftWorlds', 'mundo1');
  mkdirSync(folder, { recursive: true });
  const play = (version) => writeFileSync(join(folder, 'level.dat'), buildLevelDat({ name: 'Mundo', seed: 4242n, version }));
  play([1, 21, 132, 1, 0]);

  let time = new Date(2026, 11, 22, 12, 0, 0).getTime();
  const services = await createServices({
    dataDir: join(root, 'datos'),
    env: { OneDrive: join(root, 'OneDrive'), APPDATA: join(root, 'AppData') },
    now: () => new Date((time += 1000)),
  });
  t.after(() => services.close());
  const [found] = await services.worlds.detectLocal();
  const pc = await services.worlds.add({ name: 'Mundo', seed: found.seed, platform: 'pc', gameVersion: found.gameVersion, sourceFolder: found.sourceFolder });
  const byHand = await services.worlds.add({ name: 'Otro', seed: '4242', platform: 'playstation', gameVersion: '1.21.120' });
  assert.equal(pc.genVersion, '1.21.60');

  // Misma versión: no se toca nada (si no, la sincronización mandaría un cambio que no existe).
  await services.worlds.detectLocal();
  assert.deepEqual(await services.worlds.get(pc.id), pc);

  // El juego se actualizó y el mundo se abrió con la versión nueva.
  play([1, 26, 60, 1, 0]);
  const [quick] = await services.worlds.detectLocal({ sizes: false });
  assert.equal(quick.sizeBytes, 0);
  const updated = await services.worlds.get(pc.id);
  assert.equal(updated.gameVersion, '26.60');
  assert.equal(updated.genVersion, '1.21.60', 'el mapa no cambia solo');
  assert.equal(updated.updatedAt, pc.updatedAt, 'no es una edición');
  assert.deepEqual(await services.worlds.get(byHand.id), byHand);

  // La otra numeración es la misma versión.
  play([26, 60, 0, 1, 0]);
  await services.worlds.detectLocal();
  assert.deepEqual(await services.worlds.get(pc.id), updated);

  // Una versión más vieja (la misma partida en otra PC sin actualizar) no la baja.
  play([1, 21, 132, 1, 0]);
  await services.worlds.detectLocal();
  assert.deepEqual(await services.worlds.get(pc.id), updated);

  // Un archivo dañado no borra la versión que ya se sabía.
  writeFileSync(join(folder, 'level.dat'), Uint8Array.of(1, 2, 3));
  await services.worlds.detectLocal();
  assert.equal((await services.worlds.get(pc.id)).gameVersion, '26.60');
});

test('anotar la versión nueva al abrir no pisa un nombre que se cambió en otro dispositivo', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'atlas-test-'));
  roots.push(root);
  const shared = join(root, 'Compartida');
  const folder = join(root, 'AppData', 'Minecraft Bedrock', 'Users', '1234', 'games', 'com.mojang', 'minecraftWorlds', 'mundo1');
  mkdirSync(folder, { recursive: true });
  const play = (version) => writeFileSync(join(folder, 'level.dat'), buildLevelDat({ name: 'Mundo', seed: 4242n, version }));
  play([1, 21, 132, 1, 0]);
  let time = new Date(2026, 11, 22, 12, 0, 0).getTime();
  const now = () => new Date((time += 1000));
  const openPc = () =>
    createServices({
      dataDir: join(root, 'pc'),
      env: { OneDrive: join(root, 'OneDrive'), APPDATA: join(root, 'AppData') },
      now,
      syncTiming: { start: 60_000, watch: 60_000, write: 60_000 }, // en la prueba nada corre solo
    });

  let pc = await openPc();
  const [found] = await pc.worlds.detectLocal();
  const world = await pc.worlds.add({ name: 'Mundo', seed: found.seed, platform: 'pc', gameVersion: found.gameVersion, sourceFolder: found.sourceFolder });
  await pc.settings.set({ syncFolder: shared });
  await pc.sync.now();
  await pc.close();

  // Con la PC cerrada, el teléfono le cambia el nombre y el juego se actualiza.
  const phone = await createServices({ dataDir: join(root, 'telefono'), env: { OneDrive: join(root, 'OneDrive2') }, now });
  t.after(() => phone.close());
  await phone.settings.set({ syncFolder: shared });
  await phone.sync.now();
  await phone.worlds.update(world.id, { name: 'Casa nueva' });
  await phone.sync.now();
  play([1, 26, 60, 1, 0]);

  pc = await openPc();
  t.after(() => pc.close());
  pc.startBackgroundSync();
  // Aunque no se pueda sincronizar se anota: no cuenta como edición y no le gana a la del teléfono.
  renameSync(shared, `${shared}-lejos`);
  writeFileSync(shared, 'aquí no se puede abrir una carpeta');
  await pc.worlds.detectLocal({ sizes: false });
  assert.equal((await pc.worlds.get(world.id)).gameVersion, '26.60');
  rmSync(shared);
  renameSync(`${shared}-lejos`, shared);
  await pc.sync.now();
  await pc.worlds.detectLocal({ sizes: false });
  const after = await pc.worlds.get(world.id);
  assert.deepEqual([after.name, after.gameVersion, after.genVersion], ['Casa nueva', '26.60', '1.21.60']);
});

test('encuentra los mundos de la PC sin escribir en la carpeta del juego', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'atlas-test-'));
  roots.push(root);
  const worldsDir = join(root, 'AppData', 'Minecraft Bedrock', 'Users', '1234', 'games', 'com.mojang', 'minecraftWorlds');
  const good = join(worldsDir, 'Ab3dE+f=');
  mkdirSync(join(good, 'db'), { recursive: true });
  writeFileSync(join(good, 'level.dat'), buildLevelDat({ name: 'Supervivencia', seed: 4242n, version: [1, 21, 132, 1, 0] }));
  writeFileSync(join(good, 'levelname.txt'), 'Supervivencia con amigos');
  writeFileSync(join(good, 'db', '000005.ldb'), new Uint8Array(1000));
  const broken = join(worldsDir, 'roto');
  mkdirSync(broken, { recursive: true });
  writeFileSync(join(broken, 'level.dat'), Uint8Array.of(1, 2, 3));
  const before = snapshotTree(worldsDir);

  const services = await createServices({
    dataDir: join(root, 'datos'),
    env: { OneDrive: join(root, 'OneDrive'), APPDATA: join(root, 'AppData') },
  });
  t.after(() => services.close());

  const found = await services.worlds.detectLocal();
  assert.equal(found.length, 2);
  const world = found.find((w) => w.sourceFolder === good);
  const expectedSize = statSync(join(good, 'level.dat')).size + statSync(join(good, 'levelname.txt')).size + 1000;
  assert.deepEqual(
    { ...world, lastPlayedAt: typeof world.lastPlayedAt },
    {
      sourceFolder: good,
      name: 'Supervivencia con amigos',
      seed: '4242',
      gameVersion: '1.21.132',
      sizeBytes: expectedSize,
      lastPlayedAt: 'string',
      alreadyAdded: false,
      isCustomMap: false,
      error: null,
    },
  );
  const bad = found.find((w) => w.sourceFolder === broken);
  assert.equal(bad.name, 'roto');
  assert.equal(bad.seed, null);
  assert.ok(bad.error);

  await services.worlds.add({ name: world.name, seed: world.seed, platform: 'pc', gameVersion: world.gameVersion, sourceFolder: world.sourceFolder });
  assert.equal((await services.worlds.detectLocal()).find((w) => w.sourceFolder === good).alreadyAdded, true);
  await assert.rejects(
    services.worlds.add({ name: 'Otra vez', seed: '4242', platform: 'pc', sourceFolder: good }),
    /ya está en tus mundos/,
  );
  assert.deepEqual(snapshotTree(worldsDir), before);
});

test('un mundo de un respaldo de otra PC no se duplica al agregar el de esta', async (t) => {
  const { services, root } = await setup();
  t.after(() => services.close());
  const here = join(root, 'mundos', 'aqui');
  mkdirSync(here, { recursive: true });
  const old = await services.worlds.add(sampleWorld({ sourceFolder: join(root, 'otra-pc', 'mundo') }));
  const same = await services.worlds.add(sampleWorld({ name: ' mundo DE prueba', sourceFolder: here }));
  assert.equal(same.id, old.id);
  assert.equal(same.sourceFolder, here);
  // Si su carpeta sí está, son dos mundos distintos (una copia, por ejemplo).
  const copy = join(root, 'mundos', 'copia');
  mkdirSync(copy, { recursive: true });
  assert.notEqual((await services.worlds.add(sampleWorld({ sourceFolder: copy }))).id, old.id);
});

test('si la carpeta de respaldos se movió, no crea otra vacía y lo dice sin esperar al próximo respaldo', async (t) => {
  const { services, backupDir } = await setup();
  t.after(() => services.close());
  await services.worlds.add(sampleWorld());
  await services.backups.create();
  renameSync(backupDir, `${backupDir}-movida`);
  const status = await services.backups.status();
  assert.equal(status.lastResult, 'error');
  assert.match(status.lastError, /No se encuentra la carpeta de respaldos/);
  await assert.rejects(services.backups.create(), /No se encuentra la carpeta de respaldos/);
  assert.equal(existsSync(backupDir), false);
  // De vuelta en su lugar, todo sigue; y elegir la misma otra vez la crea.
  renameSync(`${backupDir}-movida`, backupDir);
  await services.backups.create();
  assert.equal((await services.backups.list()).length, 2);
  renameSync(backupDir, `${backupDir}-movida`);
  await services.settings.set({ backupFolder: backupDir });
  assert.equal((await services.backups.create()).kind, 'manual');
});

test('los respaldos que no se pueden leer salen en la lista y dicen por qué', async (t) => {
  const { services, backupDir, clock } = await setup();
  t.after(() => services.close());
  await services.worlds.add(sampleWorld());
  const made = [];
  for (let i = 0; i < 3; i++) {
    made.push(await services.backups.create());
    clock.advance(HOUR);
  }
  const [good, damaged, busy] = made;
  writeFileSync(join(backupDir, damaged.id), 'esto no es una base');
  const later = new Date(2026, 11, 24);
  utimesSync(join(backupDir, busy.id), later, later); // que no use el resumen que ya tenía
  const other = new DatabaseSync(join(backupDir, busy.id));
  other.exec('PRAGMA journal_mode = DELETE; BEGIN EXCLUSIVE');
  const list = await services.backups.list();
  const by = (b) => list.find((x) => x.id === b.id);
  assert.equal(by(good).problem, null);
  assert.equal(by(damaged).summary, null);
  assert.match(by(damaged).problem, /dañado/);
  assert.match(by(busy).problem, /Ahora no se puede leer/);
  await assert.rejects(services.backups.restore(busy.id), /Ahora no se puede leer/);
  other.exec('ROLLBACK');
  other.close();
  assert.equal((await services.backups.list()).find((x) => x.id === busy.id).problem, null);
});

test('un respaldo con una generación que este motor no conoce no se restaura', async (t) => {
  const { services, backupDir } = await setup();
  t.after(() => services.close());
  const w = await services.worlds.add(sampleWorld());
  const backup = await services.backups.create();
  const db = new DatabaseSync(join(backupDir, backup.id));
  db.exec("UPDATE world SET gen_version = '99.10'");
  db.close();
  const before = (await services.backups.list()).length;
  await assert.rejects(services.backups.restore(backup.id), /generación 99\.10.*Actualiza/);
  assert.equal((await services.worlds.get(w.id)).genVersion, '1.21.60');
  assert.equal((await services.backups.list()).length, before, 'ni siquiera hace la copia de antes');
});
