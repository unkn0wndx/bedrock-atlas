// La base dañada de punta a punta, con archivos de verdad en una carpeta temporal y las
// respuestas del usuario en lugar del diálogo.

import assert from 'node:assert/strict';
import { closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, test } from 'node:test';
import { LATEST_SCHEMA_VERSION, MIGRATIONS, getSchemaVersion } from '../../core/db/index.mjs';
import { useLanguage } from '../../core/i18n/index.mjs';
import { createRecovery } from '../../platform/desktop/recovery.mjs';
import { createServices } from '../../platform/desktop/services.mjs';
import { openWithRecovery } from './recover-database.mjs';

const roots = [];
const opened = [];
after(async () => {
  for (const services of opened) await services.close();
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

async function setup({ folder, name = 'PC', root = mkdtempSync(join(tmpdir(), 'atlas-test-')) } = {}) {
  roots.push(root);
  let t = new Date(2026, 11, 22, 21, 5, 0).getTime();
  const now = () => new Date(t);
  const dataDir = join(root, name);
  const dbPath = join(dataDir, 'atlas.db');
  const env = { OneDrive: join(root, 'OneDrive') };
  /** Opciones de la app instalada: con otras `migrations` es una versión más nueva. */
  const app = {};
  const create = async (options = {}) => {
    const services = await createServices({ dataDir, env, now, hostName: name, ...app, ...options });
    opened.push(services);
    return services;
  };
  const services = await create();
  if (folder) await services.settings.set({ backupFolder: join(root, folder) });
  const asked = [];
  /** Abre la app; `answer` es el texto del botón que elige el usuario. */
  const reopen = (answer) =>
    openWithRecovery({
      create,
      createRecovery: () => createRecovery({ dataDir, env, now }),
      ask: async (options) => {
        asked.push(options);
        const response = options.buttons.findIndex((b) => b.startsWith(answer));
        assert.notEqual(response, -1, `no hay un botón "${answer}" en ${options.buttons}`);
        return { response };
      },
      log: { error: () => {} },
    });
  const asideFiles = () =>
    readdirSync(dataDir)
      .filter((f) => f.startsWith('Datos dañados'))
      .flatMap((f) => readdirSync(join(dataDir, f)).map((x) => `${f}/${x}`));
  return { root, dataDir, dbPath, env, app, services, create, reopen, asked, asideFiles, advance: (ms) => (t += ms) };
}

const world = (name) => ({ name, seed: '4242', platform: 'xbox', gameVersion: '1.21.132' });

/** Escribe basura encima de una parte del archivo. */
function damage(path, offset = 0, length = 200) {
  const fd = openSync(path, 'r+');
  writeSync(fd, Buffer.alloc(length, 0xab), 0, length, offset);
  closeSync(fd);
}

/** Daña solo la página de una tabla o un índice: el archivo abre y lo demás se puede leer. */
function damageTable(path, table) {
  const db = new DatabaseSync(path, { readOnly: true });
  const { rootpage } = db.prepare("SELECT rootpage FROM sqlite_master WHERE name = ?").get(table);
  const { page_size: size } = db.prepare('PRAGMA page_size').get();
  db.close();
  damage(path, (rootpage - 1) * size, size);
}

test('con la base dañada ofrece el último respaldo sano y aparta los archivos sin borrarlos', async () => {
  const s = await setup({ folder: 'Mis copias' });
  await s.services.worlds.add(world('Isla del norte'));
  await s.services.settings.set({ theme: 'light' });
  const good = await s.services.backups.create();
  s.advance(60_000);
  await s.services.worlds.add(world('Otro'));
  const newer = await s.services.backups.create();
  await s.services.close();
  damageTable(join(s.root, 'Mis copias', newer.id), 'deleted_world'); // el más nuevo tampoco sirve
  damage(s.dbPath);
  writeFileSync(`${s.dbPath}-wal`, 'cambios que no alcanzaron a pasar a la base');
  const broken = readFileSync(s.dbPath);

  const services = await s.reopen('Restaurar');
  assert.deepEqual((await services.worlds.list()).map((w) => w.name), ['Isla del norte']);
  // El diálogo dice qué pasó y dónde está cada cosa.
  const [dialog] = s.asked;
  assert.match(dialog.message, /dañados/);
  for (const path of [s.dbPath, join(s.root, 'Mis copias', good.id), join(s.dataDir, 'Datos dañados 2026-12-22 21-06-00')]) {
    assert.ok(dialog.detail.includes(path), `falta ${path}`);
  }
  assert.match(dialog.detail, /22 de diciembre de 2026.*1 mundo y 0 marcadores.*de esta PC/);
  // Lo dañado queda aparte, completo.
  assert.deepEqual(s.asideFiles().map((f) => f.split('/')[1]).sort(), ['atlas.db', 'atlas.db-wal']);
  assert.deepEqual(readFileSync(join(s.dataDir, s.asideFiles().find((f) => f.endsWith('.db')))), broken);
  // Los ajustes de esta PC y el estado de los respaldos siguen bien.
  assert.equal((await services.settings.get()).backupFolder, join(s.root, 'Mis copias'));
  assert.deepEqual(await services.backups.status(), { lastBackupAt: good.createdAt, lastResult: 'ok', lastError: null, folder: join(s.root, 'Mis copias') });
  assert.equal(await services.onQuit().then((b) => b?.kind), 'auto', 'los respaldos siguen');
});

test('cerrar no cambia nada y la próxima vez vuelve a preguntar', async () => {
  const s = await setup();
  await s.services.worlds.add(world('Isla del norte'));
  await s.services.backups.create();
  await s.services.close();
  damage(s.dbPath);
  const before = readdirSync(s.dataDir).sort();
  assert.equal(await s.reopen('Cerrar'), null);
  assert.deepEqual(readdirSync(s.dataDir).sort(), before);
  assert.equal(await s.reopen('Cerrar'), null);
  assert.equal(s.asked.length, 2);
  assert.equal(s.asked[0].cancelId, s.asked[0].buttons.length - 1, 'Esc es cerrar');
});

test('sin respaldos se puede empezar sin datos, y lo dañado queda aparte', async () => {
  const s = await setup({ folder: 'Mis copias' });
  await s.services.close();
  damage(s.dbPath);
  const services = await s.reopen('Empezar');
  assert.deepEqual(await services.worlds.list(), []);
  assert.match(s.asked[0].detail, /No encontramos ningún respaldo/);
  assert.ok(s.asked[0].detail.includes(join(s.root, 'Mis copias')), 'dice dónde buscó');
  assert.equal(s.asked[0].buttons.some((b) => b.startsWith('Restaurar')), false);
  assert.equal(s.asked[0].buttons[s.asked[0].defaultId], 'Cerrar la app');
  assert.equal(s.asideFiles().length, 1);
  assert.equal((await services.settings.get()).backupFolder, join(s.root, 'Mis copias'), 'conserva la carpeta de respaldos');
});

test('si atlas.db desapareció, pregunta en vez de abrir vacía', async () => {
  const s = await setup();
  await s.services.worlds.add(world('Isla del norte'));
  const good = await s.services.backups.create();
  await s.services.close();
  rmSync(s.dbPath);
  assert.equal(await s.reopen('Cerrar'), null);
  assert.equal(existsSync(s.dbPath), false, 'cerrar no crea una base vacía');
  const [dialog] = s.asked;
  assert.match(dialog.message, /No encontramos tus datos/);
  assert.ok(dialog.detail.includes(s.dbPath) && dialog.detail.includes(good.id));
  assert.doesNotMatch(dialog.detail, /dañado/, 'no hay ningún archivo dañado que guardar aparte');

  const services = await s.reopen('Restaurar');
  assert.deepEqual((await services.worlds.list()).map((w) => w.name), ['Isla del norte']);
  assert.deepEqual(s.asideFiles(), []);
  assert.equal(readdirSync(s.dataDir).some((f) => f.startsWith('Datos dañados')), false);

  await services.close();
  rmSync(s.dbPath);
  assert.deepEqual(await (await s.reopen('Empezar')).worlds.list(), []);
});

test('los textos del diálogo siguen el idioma, también la fecha', async (t) => {
  const s = await setup();
  await s.services.backups.create();
  await s.services.close();
  damage(s.dbPath);
  t.after(() => useLanguage('es'));
  await useLanguage('en');
  s.asked.length = 0;
  await openWithRecovery({
    create: s.create,
    createRecovery: () => createRecovery({ dataDir: s.dataDir, env: s.env }),
    ask: async (options) => (s.asked.push(options), { response: options.cancelId }),
    log: { error: () => {} },
  });
  assert.match(s.asked[0].detail, /December 22, 2026/);
});

test('un respaldo de otra PC se ofrece solo si no hay propios, y no trae sus carpetas', async () => {
  const root = mkdtempSync(join(tmpdir(), 'atlas-test-'));
  const other = await setup({ root, name: 'Laptop' });
  await other.services.worlds.add(world('Mundo de la laptop'));
  await other.services.settings.set({ syncFolder: join(root, 'Sincro laptop') });
  const mine = await setup({ root, name: 'PC' });
  await mine.services.worlds.add(world('Mundo de la PC'));
  const own = await mine.services.backups.create();
  other.advance(3600_000);
  const theirs = await other.services.backups.create(); // más nuevo
  await mine.services.close();

  damage(mine.dbPath);
  await mine.reopen('Cerrar');
  assert.ok(mine.asked[0].detail.includes(own.id), 'primero el propio');

  rmSync(join(root, 'OneDrive', 'Bedrock Atlas', 'Respaldos', own.id));
  const services = await mine.reopen('Restaurar');
  assert.ok(mine.asked[1].detail.includes(theirs.id));
  assert.match(mine.asked[1].detail, /otra PC \(«Laptop»\)/);
  assert.deepEqual((await services.worlds.list()).map((w) => w.name), ['Mundo de la laptop']);
  const settings = await services.settings.get();
  assert.equal(settings.syncFolder, null);
  assert.equal(settings.deviceName, 'PC');
  assert.equal((await services.backups.status()).lastBackupAt, null, 'esta PC todavía no tiene respaldos');
});

test('un archivo vacío (apagón) cuenta como dañado: no se pierde el -wal', async () => {
  const s = await setup();
  await s.services.worlds.add(world('Isla del norte'));
  await s.services.backups.create();
  await s.services.close();
  writeFileSync(s.dbPath, '');
  writeFileSync(`${s.dbPath}-wal`, 'cambios');
  const services = await s.reopen('Restaurar');
  assert.equal((await services.worlds.list()).length, 1);
  assert.deepEqual(s.asideFiles().map((f) => f.split('/')[1]).sort(), ['atlas.db', 'atlas.db-wal']);
});

/** Una base con la tabla de marcadores dañada, que todavía abre sin preguntar nada. */
async function partlyDamaged() {
  const s = await setup();
  const w = await s.services.worlds.add(world('Isla del norte'));
  await s.services.backups.create();
  await s.services.markers.create(w.id, { dim: 'overworld', category: 'base', name: 'Casa', x: 0, z: 0 });
  await s.services.close();
  damageTable(s.dbPath, 'marker');
  const services = await s.reopen('no debería preguntar todavía');
  assert.equal(s.asked.length, 0);
  return { ...s, w, services };
}

test('si solo una parte está dañada, el respaldo al cerrar lo descubre y al abrir se puede restaurar o seguir', async () => {
  const s = await partlyDamaged();
  const { w } = s;
  assert.equal(await s.services.onQuit(), null);
  assert.match((await s.services.backups.status()).lastError, /Una parte de tus datos está dañada.*vuelve a abrirlo/);
  await s.services.close();

  const asIs = await s.reopen('Abrir así');
  assert.equal((await asIs.worlds.list()).length, 1);
  await asIs.close();
  const services = await s.reopen('Restaurar');
  assert.deepEqual(await services.markers.list(w.id), [], 'como estaba en el respaldo');
  assert.equal((await services.backups.create()).kind, 'manual');
});

test('un daño en el índice de los ajustes no impide abrir: la próxima vez pregunta', async () => {
  const s = await setup();
  await s.services.worlds.add(world('Isla del norte'));
  await s.services.close();
  damageTable(s.dbPath, 'sqlite_autoindex_setting_1');
  const services = await s.reopen('no debería preguntar todavía');
  assert.equal((await services.worlds.list()).length, 1);
  await services.close();
  await s.reopen('Cerrar');
  assert.match(s.asked[0].message, /Una parte/);
});

test('también lo descubre una llamada que topa con la parte dañada', async () => {
  const s = await partlyDamaged();
  await assert.rejects(s.services.markers.list(s.w.id), /Una parte de tus datos está dañada/);
  await s.services.close();
  await s.reopen('Cerrar');
  assert.match(s.asked[0].message, /Una parte/);
  assert.ok(s.asked[0].buttons.includes('Abrir así por ahora'));
});

/** Las migraciones de una versión más nueva de la app. */
const nextVersion = (up) => [...MIGRATIONS, { version: LATEST_SCHEMA_VERSION + 1, name: 'siguiente', up }];

const schemaOf = (path) => {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    return getSchemaVersion(db);
  } finally {
    db.close();
  }
};

test('al actualizar la app con una parte dañada se puede abrir así, y antes se guarda una copia tal cual', async () => {
  const s = await partlyDamaged();
  await s.services.close();
  s.app.migrations = nextVersion((db) => db.exec('ALTER TABLE world ADD COLUMN extra TEXT'));
  const services = await s.reopen('Abrir así');
  assert.match(s.asked[0].message, /Una parte/);
  assert.deepEqual((await services.worlds.list()).map((w) => w.name), ['Isla del norte']);
  assert.equal(schemaOf(s.dbPath), LATEST_SCHEMA_VERSION + 1);
  const copy = s.asideFiles().find((f) => f.endsWith('/atlas.db'));
  assert.equal(schemaOf(join(s.dataDir, copy)), LATEST_SCHEMA_VERSION, 'la copia es de antes de actualizar');
  assert.deepEqual(readdirSync(s.dataDir).filter((f) => f.includes('.trial')), []);
  await services.close();

  // Sigue dañada: la próxima vez vuelve a preguntar.
  const restored = await s.reopen('Restaurar');
  assert.equal(s.asked.length, 2);
  assert.deepEqual(await restored.markers.list(s.w.id), []);
});

test('si con lo dañado no se puede actualizar, no ofrece abrir así y todo queda como estaba', async () => {
  const s = await partlyDamaged();
  await s.services.close();
  s.app.migrations = nextVersion((db) => db.exec('CREATE TABLE copia AS SELECT * FROM marker'));
  assert.equal(await s.reopen('Cerrar'), null);
  assert.equal(s.asked[0].buttons.some((b) => b.startsWith('Abrir así')), false);
  assert.equal(schemaOf(s.dbPath), LATEST_SCHEMA_VERSION);
  assert.deepEqual(s.asideFiles(), []);
  assert.deepEqual(readdirSync(s.dataDir).filter((f) => f.includes('.trial')), []);
});

test('avisa si al restaurar hay que volver a elegir la carpeta de sincronización', async () => {
  const s = await setup({ folder: 'Mis copias' });
  await s.services.worlds.add(world('Isla del norte'));
  const { id } = await s.services.backups.create();
  await s.services.close();
  damage(s.dbPath);
  await s.reopen('Cerrar');
  assert.doesNotMatch(s.asked[0].detail, /vuelve a elegir la carpeta/);

  // Recién actualizada desde una versión que no anotaba de quién es el respaldo ni los ajustes de la PC.
  const old = join(s.env.OneDrive, 'Bedrock Atlas', 'Respaldos');
  rmSync(join(s.dataDir, 'device-settings.json'));
  mkdirSync(old, { recursive: true });
  renameSync(join(s.root, 'Mis copias', id), join(old, id.replace(/_.*\.db$/, '.db')));
  await s.reopen('Cerrar');
  assert.match(s.asked[1].detail, /Si sincronizas con otros dispositivos, vuelve a elegir la carpeta en Ajustes/);
});

test('si no se puede apartar lo dañado, no se cambia nada', async () => {
  const s = await setup();
  await s.services.worlds.add(world('Isla del norte'));
  await s.services.backups.create();
  await s.services.close();
  damage(s.dbPath);
  const recovery = createRecovery({ dataDir: s.dataDir, env: s.env });
  const backup = recovery.findHealthyBackup();
  const blocked = join(s.root, 'ocupado');
  writeFileSync(blocked, 'un archivo');
  assert.throws(() => recovery.recover({ backup, aside: join(blocked, 'x') }), /No se cambió nada/);
  assert.ok(existsSync(s.dbPath));
  assert.equal(existsSync(`${s.dbPath}.restore`), false);
});

test('otros errores al abrir no pasan por la recuperación', async () => {
  const boom = new Error('otra cosa');
  await assert.rejects(
    openWithRecovery({ create: async () => { throw boom; }, createRecovery: () => assert.fail('no debe buscar respaldos'), ask: () => assert.fail('no debe preguntar') }),
    (error) => error === boom,
  );
});

test('si hay un respaldo más nuevo que ahora no se puede leer, lo dice y Enter no restaura el viejo', async () => {
  const s = await setup({ folder: 'Mis copias' });
  await s.services.worlds.add(world('Isla del norte'));
  await s.services.backups.create();
  s.advance(60_000);
  const newer = await s.services.backups.create();
  await s.services.close();
  damage(s.dbPath);
  const path = join(s.root, 'Mis copias', newer.id);
  const other = new DatabaseSync(path);
  other.exec('PRAGMA journal_mode = DELETE; BEGIN EXCLUSIVE');
  assert.equal(await s.reopen('Cerrar'), null);
  other.exec('ROLLBACK');
  other.close();
  const [busy] = s.asked;
  assert.match(busy.detail, /Hay otro respaldo.*ahora no se puede leer/);
  assert.ok(busy.detail.includes(path));
  assert.equal(busy.defaultId, busy.cancelId);
  // Cuando ya se puede leer, se ofrece ese y no se dice nada más.
  assert.equal(await s.reopen('Cerrar'), null);
  assert.doesNotMatch(s.asked[1].detail, /ahora no se puede leer/);
  assert.ok(s.asked[1].detail.includes(path));
  assert.notEqual(s.asked[1].defaultId, s.asked[1].cancelId);
});
