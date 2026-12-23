// Cuidado de los datos en el escritorio (ADR 0015): respaldos de varias PC en la misma carpeta,
// respaldos con la app abierta, restaurar cuando algo falla y borrar un mundo.

import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, test } from 'node:test';
import { createServices } from './services.mjs';

const HOUR = 3600 * 1000;
const roots = [];
const opened = [];
after(async () => {
  for (const services of opened) await services.close();
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

function tempDir() {
  const root = mkdtempSync(join(tmpdir(), 'atlas-test-'));
  roots.push(root);
  return root;
}

/** Una PC: su carpeta de datos y su reloj. Las de un mismo `root` comparten OneDrive. */
async function pc(root, name, options = {}) {
  let t = new Date(2026, 11, 1, 10, 0, 0).getTime();
  const clock = { now: () => new Date(t), advance: (ms) => (t += ms) };
  const env = { OneDrive: join(root, 'OneDrive'), APPDATA: join(root, name, 'Roaming') };
  const dataDir = join(root, name, 'datos');
  const open = async (more = {}) => {
    const services = await createServices({ dataDir, env, now: clock.now, hostName: name, ...options, ...more });
    opened.push(services);
    return services;
  };
  return { services: await open(), open, clock, env, dataDir, backupDir: join(root, 'OneDrive', 'Bedrock Atlas', 'Respaldos') };
}

const world = (name = 'Mundo de prueba') => ({ name, seed: '4242', platform: 'xbox', gameVersion: '1.21.132' });
const marker = (name) => ({ dim: 'overworld', category: 'base', name, x: 0, z: 0 });
const until = async (check, what) => {
  for (let i = 0; i < 400; i++) {
    const value = await check();
    if (value) return value;
    await new Promise((done) => setTimeout(done, 10));
  }
  throw new Error(`No pasó a tiempo: ${what}`);
};

// ---------------------------------------------------------------- varias PC, una carpeta

test('dos PC con la misma carpeta: cada una hace y rota solo sus automáticos', async () => {
  const root = tempDir();
  const a = await pc(root, 'PC de la sala');
  const b = await pc(root, 'Laptop');
  await a.services.worlds.add(world('Mundo A'));
  await b.services.worlds.add(world('Mundo B'));
  await a.services.settings.set({ backupKeep: 3 });
  await b.services.settings.set({ backupKeep: 3 });
  b.clock.advance(2 * HOUR); // B siempre cierra dos horas después que A
  for (let day = 0; day < 6; day++) {
    assert.ok(await a.services.onQuit(), `A respalda el día ${day}`);
    assert.ok(await b.services.onQuit(), `B respalda el día ${day}`);
    a.clock.advance(24 * HOUR);
    b.clock.advance(24 * HOUR);
  }
  const list = await b.services.backups.list();
  assert.equal(list.length, 6);
  assert.deepEqual(list.filter((x) => x.device.own).map((x) => x.device.name), Array(3).fill('Laptop'));
  assert.deepEqual(list.filter((x) => !x.device.own).map((x) => x.device.name), Array(3).fill('PC de la sala'));

  // Usar solo A no borra los de B.
  for (let day = 0; day < 6; day++) {
    a.clock.advance(24 * HOUR);
    assert.ok(await a.services.onQuit());
  }
  assert.equal((await a.services.backups.list()).filter((x) => x.device.name === 'Laptop').length, 3);
});

test('los respaldos con el nombre viejo se ven y se restauran, pero ni cuentan ni se borran', async () => {
  const root = tempDir();
  const { services, clock, backupDir } = await pc(root, 'PC');
  await services.worlds.add(world());
  await services.settings.set({ backupKeep: 1 });
  // Lo que dejó la 0.5.0: podrían ser de esta PC o de otra.
  mkdirSync(backupDir, { recursive: true });
  const old = ['atlas-2026-11-29T21-00-00-auto.db', 'atlas-2026-11-30T21-00-00-auto.db', 'atlas-2026-12-01T09-30-00-auto.db'];
  const source = new DatabaseSync(join(root, 'PC', 'datos', 'atlas.db'));
  for (const name of old) source.exec(`VACUUM INTO '${join(backupDir, name).replaceAll("'", "''")}'`);
  source.close();

  assert.ok(await services.onQuit(), 'hay uno viejo de hace media hora, pero puede ser de otra PC');
  clock.advance(24 * HOUR);
  assert.ok(await services.onQuit());
  const list = await services.backups.list();
  assert.deepEqual(list.filter((b) => b.device === null).map((b) => b.id), [...old].reverse());
  assert.equal(list.filter((b) => b.device?.own).length, 1, 'los propios sí rotan');
  await services.backups.restore(old[0]);
  assert.equal((await services.worlds.list()).length, 1);
});

test('cambiarle el nombre a la PC no la hace perder la cuenta de sus respaldos', async () => {
  const { services, clock } = await pc(tempDir(), 'PC');
  await services.worlds.add(world());
  await services.onQuit();
  await services.settings.set({ deviceName: 'PC nueva' });
  clock.advance(HOUR);
  assert.equal(await services.onQuit(), null);
  clock.advance(24 * HOUR);
  await services.onQuit();
  assert.deepEqual((await services.backups.list()).map((b) => b.device), [{ name: 'PC nueva', own: true }, { name: 'PC', own: true }]);
});

// ---------------------------------------------------------------- con la app abierta

test('si la app no se cerró bien, el respaldo que tocaba se hace al volver a abrirla', async () => {
  const first = await pc(tempDir(), 'PC', { backupTiming: { start: 5, interval: 60_000 } });
  const w = await first.services.worlds.add(world());
  await first.services.onQuit();
  first.clock.advance(24 * HOUR);
  await first.services.markers.create(w.id, marker('Casa'));
  await first.services.close(); // Windows se apagó: onQuit no corrió

  const again = await first.open();
  assert.equal((await again.backups.list()).length, 1);
  again.startBackgroundBackups();
  const list = await until(async () => (await again.backups.list()).length === 2 && again.backups.list(), 'el respaldo al abrir');
  assert.equal(list[0].kind, 'auto');
  assert.equal(list[0].summary.markers, 1);

  // Lo que se anota después sí queda respaldado al cerrar, aunque el de hoy ya esté hecho.
  await again.markers.create(w.id, marker('Granja'));
  first.clock.advance(HOUR);
  const closing = await again.onQuit();
  assert.equal(closing?.summary.markers, 2);
  assert.equal(await again.onQuit(), null, 'y solo una vez');
});

test('con la app abierta varios días, se respalda cada día que hubo cambios', async () => {
  const { services, clock } = await pc(tempDir(), 'PC', { backupTiming: { start: 60_000, interval: 5 } });
  const w = await services.worlds.add(world());
  services.startBackgroundBackups();
  const count = async () => (await services.backups.list()).length;
  await until(async () => (await count()) === 1, 'el primero');
  clock.advance(24 * HOUR); // un día sin cambios
  await new Promise((done) => setTimeout(done, 60));
  assert.equal(await count(), 1);
  await services.markers.create(w.id, marker('Casa'));
  await until(async () => (await count()) === 2, 'el del día con cambios');
  await services.markers.create(w.id, marker('Granja')); // el mismo día: ya hay uno
  await new Promise((done) => setTimeout(done, 60));
  assert.equal(await count(), 2);
});

test('después de un cierre normal, abrir la app no hace otro respaldo', async () => {
  const first = await pc(tempDir(), 'PC', { backupTiming: { start: 1, interval: 5 } });
  await first.services.worlds.add(world());
  await first.services.onQuit();
  await first.services.close();
  first.clock.advance(48 * HOUR);
  const again = await first.open();
  again.startBackgroundBackups();
  await new Promise((done) => setTimeout(done, 60));
  assert.equal((await again.backups.list()).length, 1);
});

test('al abrir se limpian los .tmp viejos de esta PC', async () => {
  const { services, backupDir, clock } = await pc(tempDir(), 'PC', { backupTiming: { start: 1, interval: 10_000 } });
  await services.worlds.add(world());
  const b = await services.backups.create();
  const tmp = join(backupDir, `${b.id.replace('-manual_', '-auto_')}.tmp`);
  writeFileSync(tmp, 'a medias');
  const at = new Date(clock.now().getTime() - 48 * HOUR);
  utimesSync(tmp, at, at);
  services.startBackgroundBackups();
  await until(() => !existsSync(tmp), 'borrar el .tmp');
  assert.ok(existsSync(join(backupDir, b.id)));
});

// ---------------------------------------------------------------- restaurar

test('restaurar con atlas.db abierta por otro programa falla sin dejar la app inservible', async () => {
  const { services, dataDir } = await pc(tempDir(), 'PC');
  const w = await services.worlds.add(world());
  const backup = await services.backups.create();
  await services.markers.create(w.id, marker('Casa'));
  const other = new DatabaseSync(join(dataDir, 'atlas.db'));
  other.prepare('SELECT count(*) FROM world').get();
  try {
    await assert.rejects(services.backups.restore(backup.id), /otro programa tiene abierto.*Tus datos quedaron como estaban\.$/);
    // La base que sigue en el disco se vuelve a abrir, con todo.
    assert.deepEqual((await services.markers.list(w.id)).map((m) => m.name), ['Casa']);
    await services.markers.create(w.id, marker('Granja'));
  } finally {
    other.close();
  }
  await services.backups.restore(backup.id);
  assert.deepEqual(await services.markers.list(w.id), []);
  assert.deepEqual(readdirSync(dataDir).filter((f) => f.includes('restore')), []);
});

test('si el respaldo no se puede abrir después de ponerlo, vuelve lo que había', async () => {
  const { services, backupDir } = await pc(tempDir(), 'PC');
  const w = await services.worlds.add(world());
  const backup = await services.backups.create();
  await services.markers.create(w.id, marker('Casa'));
  // Pasa la revisión (es una base sana), pero al migrarla falla: dice ser de la versión 1 y ya tiene lo de la 2.
  const file = new DatabaseSync(join(backupDir, backup.id));
  file.prepare("UPDATE meta SET value = '1' WHERE key = 'schema_version'").run();
  file.close();
  await assert.rejects(services.backups.restore(backup.id), /Tus datos quedaron como estaban/);
  assert.deepEqual((await services.markers.list(w.id)).map((m) => m.name), ['Casa']);
});

// ---------------------------------------------------------------- carpeta del juego

test('exportar, respaldar y sincronizar rechazan la carpeta de mundos del juego', async () => {
  const { services, env } = await pc(tempDir(), 'PC');
  const game = join(env.APPDATA, 'Minecraft Bedrock', 'Users', '1234', 'games', 'com.mojang', 'minecraftWorlds');
  mkdirSync(game, { recursive: true });
  const w = await services.worlds.add(world());
  const before = await services.settings.get();
  const refused = /carpeta de mundos del juego/;
  await assert.rejects(services.settings.set({ backupFolder: game }), refused);
  await assert.rejects(services.settings.set({ backupFolder: join(game.toUpperCase(), 'Respaldos') }), refused);
  await assert.rejects(services.settings.set({ syncFolder: game }), refused);
  await assert.rejects(services.worlds.export(w.id, join(game, 'mundo.atlas.json')), refused);
  assert.deepEqual(await services.settings.get(), before);
  assert.deepEqual(readdirSync(game), []);
});

test('si la carpeta del juego ya estaba elegida de antes, tampoco se escribe ahí', async () => {
  const first = await pc(tempDir(), 'PC');
  const game = join(first.env.APPDATA, 'Minecraft Bedrock', 'Users', 'Respaldos');
  mkdirSync(game, { recursive: true });
  await first.services.worlds.add(world());
  await first.services.close();
  const db = new DatabaseSync(join(first.dataDir, 'atlas.db'));
  db.prepare("INSERT INTO setting (key, value) VALUES ('backupFolder', ?)").run(JSON.stringify(game));
  db.close();
  const again = await first.open();
  await assert.rejects(again.backups.create(), /carpeta de mundos del juego/);
  assert.match((await again.backups.status()).lastError, /Elige otra/);
  assert.deepEqual(readdirSync(game), []);
});

// ---------------------------------------------------------------- borrar un mundo

test('borrar un mundo hace antes un respaldo pre-delete que no rota y permite recuperarlo', async () => {
  const { services, clock } = await pc(tempDir(), 'PC');
  await services.settings.set({ backupKeep: 1 });
  const w = await services.worlds.add(world('Isla del norte'));
  await services.markers.create(w.id, marker('Casa'));
  await services.worlds.remove(w.id);
  assert.deepEqual(await services.worlds.list(), []);
  const [pre] = await services.backups.list();
  assert.equal(pre.kind, 'pre-delete');
  assert.deepEqual(pre.summary, { worlds: 1, markers: 1, marks: 0, snapshots: 0 });

  await services.worlds.remove(w.id); // ya no está: no falla ni respalda otra vez
  assert.equal((await services.backups.list()).length, 1);

  await services.worlds.add(world('Otro'));
  for (let i = 0; i < 3; i++) {
    clock.advance(24 * HOUR);
    await services.onQuit();
  }
  assert.ok((await services.backups.list()).some((b) => b.id === pre.id), 'no se borra solo');
  await services.backups.restore(pre.id);
  assert.deepEqual((await services.worlds.list()).map((x) => x.name), ['Isla del norte']);
});

test('si no se puede respaldar, el mundo no se borra y se explica', async () => {
  const root = tempDir();
  const { services } = await pc(root, 'PC');
  const w = await services.worlds.add(world('Isla del norte'));
  const usb = join(root, 'usb');
  await services.settings.set({ backupFolder: join(usb, 'Respaldos') });
  rmSync(usb, { recursive: true, force: true });
  writeFileSync(usb, 'un archivo donde iba la carpeta');
  await assert.rejects(services.worlds.remove(w.id), /No se borró «Isla del norte».*respaldo/);
  assert.equal((await services.worlds.get(w.id)).name, 'Isla del norte');
});
