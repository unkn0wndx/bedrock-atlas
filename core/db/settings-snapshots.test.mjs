import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { DEFAULT_SETTINGS, createRepositories, migrate } from './index.mjs';

const PNG = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82);

function setup(settingsDefaults) {
  const db = new DatabaseSync(':memory:');
  migrate(db);
  let t = Date.parse('2026-12-22T12:00:00.000Z');
  const repos = createRepositories(db, { now: () => new Date((t += 1000)), settingsDefaults });
  return { db, repos };
}

test('los ajustes empiezan con los valores por defecto', () => {
  const { repos } = setup({ backupFolder: 'C:\\Usuarios\\test-user\\OneDrive\\Bedrock Atlas\\Respaldos' });
  assert.deepEqual(repos.settings.get(), {
    theme: 'dark',
    language: 'system',
    backupFolder: 'C:\\Usuarios\\test-user\\OneDrive\\Bedrock Atlas\\Respaldos',
    backupSchedule: 'daily-on-close',
    backupKeep: 30,
    showUnreliable: false,
    showChunkGrid: true,
    showSlimeChunks: false,
    showTerrain: false,
    showRealMap: true,
    checkUpdates: true,
    syncFolder: null,
    deviceName: 'Este dispositivo',
  });
  assert.equal(DEFAULT_SETTINGS.backupKeep, 30);
});

test('guarda solo lo que cambió y como JSON', () => {
  const { db, repos } = setup({ backupFolder: '/respaldos' });
  const s = repos.settings.set({ theme: 'light', backupKeep: 10, showSlimeChunks: true });
  assert.equal(s.theme, 'light');
  assert.equal(s.backupKeep, 10);
  assert.equal(s.showSlimeChunks, true);
  assert.equal(s.showChunkGrid, true);
  assert.deepEqual(
    db.prepare('SELECT key, value FROM setting ORDER BY key').all().map((r) => [r.key, r.value]),
    [['backupKeep', '10'], ['showSlimeChunks', 'true'], ['theme', '"light"']],
  );
});

test('un ajuste no válido no guarda nada del cambio', () => {
  const { repos } = setup({ backupFolder: '/respaldos' });
  assert.throws(() => repos.settings.set({ theme: 'light', backupKeep: 0 }), /entre 1 y 1000/);
  assert.equal(repos.settings.get().theme, 'dark');
  assert.throws(() => repos.settings.set({ idioma: 'es' }), /Ajuste desconocido/);
  assert.throws(() => repos.settings.set({ backupSchedule: 'hourly' }), /Respaldo automático: "hourly" no es una opción válida/);
  assert.throws(() => repos.settings.set({ showChunkGrid: 'sí' }), /sí o no/);
});

test('el idioma se guarda y se lee', () => {
  const { repos } = setup({ backupFolder: '/respaldos' });
  assert.equal(repos.settings.get().language, 'system');
  repos.settings.set({ language: 'pt-BR' });
  assert.equal(repos.settings.get().language, 'pt-BR');
  assert.throws(() => repos.settings.set({ language: 'klingon' }), /no es una opción válida/);
});

test('un valor guardado dañado se ignora y se usa el valor por defecto', () => {
  const { db, repos } = setup({ backupFolder: '/respaldos' });
  db.prepare("INSERT INTO setting (key, value) VALUES ('theme', '{no es json'), ('backupKeep', '\"muchas\"')").run();
  assert.equal(repos.settings.get().theme, 'dark');
  assert.equal(repos.settings.get().backupKeep, 30);
});

test('las fotos del mapa guardan el PNG dentro de la base', () => {
  const { repos } = setup();
  const w = repos.worlds.add({ name: 'Mundo de prueba', seed: '4242', platform: 'pc', genVersion: '1.21.60' });
  const a = repos.snapshots.save(w.id, { dim: 'overworld', genVersion: '1.21.60', x0: -512, z0: -512, x1: 512, z1: 512, scale: 4, png: PNG });
  const b = repos.snapshots.save(w.id, { dim: 'nether', genVersion: '1.21.60', x0: 0, z0: 0, x1: 64, z1: 64, scale: 0.5, png: PNG.buffer });
  assert.deepEqual(a, {
    id: a.id, worldId: w.id, dim: 'overworld', genVersion: '1.21.60',
    x0: -512, z0: -512, x1: 512, z1: 512, scale: 4, createdAt: a.createdAt,
  });
  assert.deepEqual(repos.snapshots.list(w.id).map((s) => s.id), [b.id, a.id]);
  const bytes = repos.snapshots.read(a.id);
  assert.ok(bytes instanceof Uint8Array);
  assert.deepEqual([...bytes], [...PNG]);
  assert.equal(repos.snapshots.get(b.id).scale, 0.5);
  assert.throws(() => repos.snapshots.read('no-existe'), /No existe esa foto/);
});

test('rechaza fotos que no son PNG', () => {
  const { repos } = setup();
  const w = repos.worlds.add({ name: 'Mundo de prueba', seed: '4242', platform: 'pc', genVersion: '1.21.60' });
  const base = { dim: 'overworld', genVersion: '1.21.60', x0: 0, z0: 0, x1: 1, z1: 1, scale: 1 };
  assert.throws(() => repos.snapshots.save(w.id, { ...base, png: Uint8Array.of(1, 2, 3, 4, 5, 6, 7, 8, 9) }), /PNG/);
  assert.throws(() => repos.snapshots.save(w.id, { ...base, png: 'iVBORw0KGgo' }), /PNG/);
  assert.throws(() => repos.snapshots.save(w.id, { ...base, scale: 0, png: PNG }), /escala/);
  assert.equal(repos.snapshots.list(w.id).length, 0);
});
