// Las fotos de los marcadores en la PC: dónde quedan, qué pasa con ellas en los respaldos y cómo vuelven (ADR 0036).

import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { sampleWebp } from '../../core/photos/photo.test-helper.mjs';
import { BACKUP_PHOTOS_DIR } from './backup-photos.mjs';
import { PHOTOS_FOLDER } from './photo-store.mjs';
import { createRecovery } from './recovery.mjs';
import { DB_FILE, createServices } from './services.mjs';

const DAY = 24 * 3600_000;
const roots = [];
const opened = new Set();
after(async () => {
  for (const services of opened) await services.close();
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

/** Una PC. Las de un mismo `root` comparten OneDrive, y con él la carpeta de respaldos. */
async function pc(root = mkdtempSync(join(tmpdir(), 'atlas-fotos-')), name = 'PC de prueba') {
  if (!roots.includes(root)) roots.push(root);
  let t = new Date(2026, 11, 1, 10).getTime();
  const clock = { now: () => new Date((t += 1000)), advance: (ms) => (t += ms) };
  const dataDir = join(root, name, 'datos');
  const env = { OneDrive: join(root, 'OneDrive') };
  const backupDir = join(root, 'OneDrive', 'Bedrock Atlas', 'Respaldos');
  const open = async (options = {}) => {
    const services = await createServices({ dataDir, env, now: clock.now, hostName: name, ...options });
    opened.add(services);
    return services;
  };
  const close = async (services) => {
    await services.close();
    opened.delete(services);
  };
  const names = (dir) => (existsSync(dir) ? readdirSync(dir).sort() : []);
  return {
    root, clock, env, dataDir, backupDir, open, close,
    here: () => names(join(dataDir, PHOTOS_FOLDER)),
    saved: () => names(join(backupDir, BACKUP_PHOTOS_DIR)),
    services: await open(),
  };
}

const save = (services, seed) => services.photos.save({ bytes: sampleWebp(seed), width: 640, height: 480 });
async function worldWith(services, photos) {
  const world = await services.worlds.add({ name: 'Mundo de prueba', seed: '4242', platform: 'xbox', gameVersion: '26.60' });
  const marker = await services.markers.create(world.id, { dim: 'overworld', category: 'base', name: 'Casa', x: 0, z: 0, photos });
  return { world, marker };
}
const file = (photo) => `${photo.id}.webp`;
const until = async (check, what) => {
  for (let i = 0; i < 400; i++) {
    if (await check()) return;
    await new Promise((done) => setTimeout(done, 10));
  }
  assert.fail(`No pasó a tiempo: ${what}`);
};

test('las fotos van junto a la base, y cada una una sola vez en los respaldos', async () => {
  const a = await pc();
  const [one, two, loose] = [await save(a.services, 1), await save(a.services, 2), await save(a.services, 3)];
  const { marker } = await worldWith(a.services, [one, two]);
  assert.deepEqual(a.here(), [one, two, loose].map(file).sort());

  const first = await a.services.backups.create();
  assert.deepEqual(a.saved(), [one, two].map(file).sort(), 'las que ningún marcador usa no van');
  assert.deepEqual(readFileSync(join(a.backupDir, BACKUP_PHOTOS_DIR, file(one))), Buffer.from(sampleWebp(1)));
  const written = statSync(join(a.backupDir, BACKUP_PHOTOS_DIR, file(one))).mtimeMs;
  await a.services.markers.update(marker.id, { photos: [one, two, loose] });
  await a.services.backups.create();
  assert.equal(a.saved().length, 3);
  assert.equal(statSync(join(a.backupDir, BACKUP_PHOTOS_DIR, file(one))).mtimeMs, written, 'la que ya estaba no se copia otra vez');
  assert.deepEqual((await a.services.backups.list()).map((b) => b.problem), [null, null], '«Fotos» no estorba en la lista');
  assert.ok(first.sizeBytes > 0);
});

test('restaurar un respaldo trae de vuelta las fotos que ya no estaban', async () => {
  const a = await pc();
  const [one, two] = [await save(a.services, 1), await save(a.services, 2)];
  const { marker } = await worldWith(a.services, [one, two]);
  const backup = await a.services.backups.create();
  await a.services.markers.remove(marker.id);
  for (const photo of [one, two]) rmSync(join(a.dataDir, PHOTOS_FOLDER, file(photo)));
  writeFileSync(join(a.backupDir, BACKUP_PHOTOS_DIR, file(two)), sampleWebp(9)); // se dañó en la nube

  await a.services.backups.restore(backup.id);
  const [restored] = await a.services.markers.list((await a.services.worlds.list())[0].id);
  assert.deepEqual(restored.photos, [one, two]);
  assert.deepEqual([await a.services.photos.read(one.id), await a.services.photos.read(two.id)], [sampleWebp(1), null], 'una dañada no entra');
});

test('si la base se dañó y se recuperó de un respaldo, las fotos también vuelven', async () => {
  const a = await pc();
  const one = await save(a.services, 1);
  await worldWith(a.services, [one]);
  await a.services.backups.create();
  await a.close(a.services);
  writeFileSync(join(a.dataDir, DB_FILE), 'esto no es una base');
  rmSync(join(a.dataDir, PHOTOS_FOLDER), { recursive: true });
  const recovery = createRecovery({ dataDir: a.dataDir, env: a.env });
  recovery.recover({ backup: recovery.findHealthyBackup(), aside: recovery.asideFolder() });

  const again = await a.open();
  await until(async () => (await again.photos.read(one.id)) !== null, 'no volvió la foto');
  assert.deepEqual(await again.photos.read(one.id), sampleWebp(1));
});

test('si las fotos no se pueden copiar, el respaldo queda hecho y se dice', async () => {
  const a = await pc();
  await worldWith(a.services, [await save(a.services, 1)]);
  mkdirSync(a.backupDir, { recursive: true });
  writeFileSync(join(a.backupDir, BACKUP_PHOTOS_DIR), 'un archivo donde va la carpeta');
  assert.ok((await a.services.backups.create()).id);
  const status = await a.services.backups.status();
  assert.equal(status.lastResult, 'error');
  assert.match(status.lastError, /El respaldo se hizo, pero no se pudieron guardar todas las fotos/);
  rmSync(join(a.backupDir, BACKUP_PHOTOS_DIR));
  await a.services.backups.create();
  assert.deepEqual([(await a.services.backups.status()).lastResult, a.saved().length], ['ok', 1]);
});

test('en los respaldos, una foto se borra cuando ninguno la usa, de esta PC ni de otra', async () => {
  const a = await pc();
  const b = await pc(a.root, 'Laptop');
  const [one, two, three] = [await save(a.services, 1), await save(a.services, 2), await save(a.services, 3)];
  const { marker } = await worldWith(a.services, [one, two]);
  const backup = await a.services.backups.create();
  await worldWith(b.services, [await save(b.services, 3)]);
  await b.services.backups.create();
  await a.services.markers.update(marker.id, { photos: [one] });
  const photoAt = (photo) => join(a.backupDir, BACKUP_PHOTOS_DIR, file(photo));
  const backupAt = join(a.backupDir, backup.id);
  const bytes = readFileSync(backupAt);
  await a.close(a.services);

  /** Abre la app, espera la revisión de los respaldos y la cierra. */
  const session = async () => {
    const services = await a.open({ backupTiming: { start: 1, interval: 3_600_000 } });
    services.startBackgroundBackups();
    await new Promise((done) => setTimeout(done, 150));
    await a.close(services);
    return a.saved();
  };
  const all = [one, two, three].map(file).sort();
  a.clock.advance(-20 * DAY + (Date.now() - new Date(2026, 11, 1, 10).getTime()));
  rmSync(backupAt);
  assert.deepEqual(await session(), all, 'son de hace poco: otra PC puede estar por usarlas');
  for (const photo of [one, two, three]) utimesSync(photoAt(photo), new Date(0), new Date(0));
  writeFileSync(backupAt, 'no se puede leer');
  assert.deepEqual(await session(), all, 'con un respaldo que no se puede leer no se borra nada');
  writeFileSync(backupAt, bytes);
  assert.deepEqual(await session(), all, 'ese respaldo todavía la usa');
  rmSync(backupAt);
  assert.deepEqual(await session(), [one, three].map(file).sort());
});
