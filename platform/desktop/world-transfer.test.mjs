// Exportar e importar un mundo de punta a punta: servicios reales sobre SQLite en una carpeta temporal.

import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, test } from 'node:test';
import { WORLD_FILE_FORMAT } from '../../core/api/contract.mjs';
import { createServices } from './services.mjs';

const APP_VERSION = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version;

const PNG = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82, 7, 7, 7);
const MINUTE = 60_000;

const roots = [];
after(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

/** Una "PC" con su carpeta de datos, su OneDrive y su reloj. Comparte `root` para pasar archivos. */
async function device(root, name, start = new Date(2026, 11, 22, 21, 5, 0)) {
  let t = start.getTime();
  const clock = { now: () => new Date(t), advance: (ms) => (t += ms) };
  const env = { OneDrive: join(root, name, 'OneDrive'), APPDATA: join(root, name, 'AppData', 'Roaming') };
  const services = await createServices({ dataDir: join(root, name, 'datos'), env, now: clock.now });
  return { services, clock, env, dataDir: join(root, name, 'datos'), backupDir: join(root, name, 'OneDrive', 'Bedrock Atlas', 'Respaldos') };
}

async function setup() {
  const root = mkdtempSync(join(tmpdir(), 'atlas-transfer-'));
  roots.push(root);
  const exports = join(root, 'Exportados');
  mkdirSync(exports);
  const pc = await device(root, 'pc');
  return { root, exports, pc, open: (name, start) => device(root, name, start) };
}

async function fillWorld(services, extra = {}) {
  const w = await services.worlds.add({ name: 'Mundo de prueba', seed: '-899768065723880815', platform: 'pc', gameVersion: '1.21.132', ...extra });
  await services.marks.set(w.id, { dim: 'overworld', type: 'village', predX: 96, predZ: -208, status: 'moved', realX: 120, realY: 70, realZ: -190, note: 'Aldea con herrería', genVersion: '1.21.60' });
  await services.marks.set(w.id, { dim: 'nether', type: 'fortress', predX: 0, predZ: 16, status: 'completed', genVersion: '1.21.60' });
  const base = await services.markers.create(w.id, { dim: 'overworld', category: 'base', name: 'Casa', x: 0, y: 64, z: 0 });
  const chest = await services.markers.create(w.id, { dim: 'overworld', category: 'storage', name: 'Bodega', x: 10, z: 20, contents: 'Diamantes y hierro' });
  await services.snapshots.save(w.id, { dim: 'overworld', genVersion: '1.21.60', x0: -256, z0: -256, x1: 256, z1: 256, scale: 2, png: PNG });
  return { world: w, base, chest };
}

const byKind = (list, kind) => list.filter((b) => b.kind === kind);

test('exportar escribe un .atlas.json legible, sin archivos temporales', async (t) => {
  const { pc, exports } = await setup();
  t.after(() => pc.services.close());
  const { world } = await fillWorld(pc.services);

  const result = await pc.services.worlds.export(world.id, join(exports, 'Mundo de prueba - 2026-12-22'));
  assert.equal(result.file, join(exports, 'Mundo de prueba - 2026-12-22.atlas.json'));
  assert.deepEqual(result.counts, { marks: 2, markers: 2, snapshots: 1, photos: 0 });
  assert.deepEqual(readdirSync(exports), ['Mundo de prueba - 2026-12-22.atlas.json']);
  const text = readFileSync(result.file, 'utf8');
  assert.equal(result.sizeBytes, Buffer.byteLength(text));

  const raw = JSON.parse(text);
  assert.equal(raw.format, 1);
  assert.equal(raw.app.version, APP_VERSION);
  assert.equal(raw.exportedAt, new Date(2026, 11, 22, 21, 5, 0).toISOString());
  assert.deepEqual(raw.world, { name: 'Mundo de prueba', seed: '-899768065723880815', platform: 'pc', gameVersion: '1.21.132', genVersion: '1.21.60', isCustomMap: false });
  assert.equal(raw.marks.length, 2);
  assert.equal(raw.snapshots[0].png, Buffer.from(PNG).toString('base64'));
  structuredClone(result); // viaja por IPC

  // Con la extensión ya puesta se respeta el nombre (y se reemplaza: el diálogo ya lo confirmó).
  const again = await pc.services.worlds.export(world.id, result.file);
  assert.equal(again.file, result.file);
  // Si al agregar la extensión el nombre choca con otro archivo, no lo pisa.
  const third = await pc.services.worlds.export(world.id, join(exports, 'Mundo de prueba - 2026-12-22'));
  assert.equal(third.file, join(exports, 'Mundo de prueba - 2026-12-22 (2).atlas.json'));
  // Exportar no es un cambio: no hace respaldos.
  assert.deepEqual(await pc.services.backups.list(), []);
});

test('exportar rechaza rutas raras, mundos que no existen y la carpeta del juego', async (t) => {
  const { pc, exports } = await setup();
  t.after(() => pc.services.close());
  const { world } = await fillWorld(pc.services);
  await assert.rejects(pc.services.worlds.export('no-existe', join(exports, 'x.atlas.json')), /No existe ese mundo/);
  await assert.rejects(pc.services.worlds.export(world.id, 'relativo.atlas.json'), /carpeta completa/);
  await assert.rejects(pc.services.worlds.export(world.id, ''), /Falta dónde guardar/);
  await assert.rejects(pc.services.worlds.export(world.id, join(exports, 'no-existe', 'x.atlas.json')), /No existe la carpeta/);
  const game = join(pc.env.APPDATA, 'Minecraft Bedrock', 'Users', 'Shared', 'games', 'com.mojang', 'minecraftWorlds');
  mkdirSync(game, { recursive: true });
  await assert.rejects(pc.services.worlds.export(world.id, join(game, 'mundo.atlas.json')), /carpeta de mundos del juego/);
  assert.deepEqual(readdirSync(game), []);
  assert.deepEqual(readdirSync(exports), []);
});

test('ver el archivo antes de importar no cambia nada y avisa de los mundos con la misma seed', async (t) => {
  const { pc, exports } = await setup();
  t.after(() => pc.services.close());
  const { world } = await fillWorld(pc.services);
  await pc.services.worlds.add({ name: 'Otro', seed: '777', platform: 'xbox' });
  const { file } = await pc.services.worlds.export(world.id, join(exports, 'mundo.atlas.json'));

  const preview = await pc.services.worlds.previewImport(file);
  assert.deepEqual(preview, {
    format: 1,
    exportedAt: new Date(2026, 11, 22, 21, 5, 0).toISOString(),
    world: { name: 'Mundo de prueba', seed: '-899768065723880815', platform: 'pc', gameVersion: '1.21.132', genVersion: '1.21.60' },
    counts: { marks: 2, markers: 2, snapshots: 1, photos: 0 },
    sameSeed: [{ id: world.id, name: 'Mundo de prueba' }],
  });
  structuredClone(preview);
  assert.equal((await pc.services.worlds.list()).length, 2);
  assert.deepEqual(await pc.services.backups.list(), []);
  await assert.rejects(pc.services.worlds.previewImport(join(exports, 'no-esta.atlas.json')), /No se encontró el archivo/);
});

test('importar como nuevo en otra PC trae todo y antes hace un respaldo pre-import', async (t) => {
  const { pc, exports, open } = await setup();
  const other = await open('pc2');
  t.after(() => Promise.all([pc.services.close(), other.services.close()]));
  const { world, chest } = await fillWorld(pc.services);
  const { file } = await pc.services.worlds.export(world.id, join(exports, 'mundo.atlas.json'));

  const preview = await other.services.worlds.previewImport(file);
  assert.deepEqual(preview.sameSeed, []);
  const result = await other.services.worlds.import(file, { mode: 'new' });
  assert.equal(result.mode, 'new');
  assert.deepEqual(result.added, { marks: 2, markers: 2, snapshots: 1 });
  assert.deepEqual(result.updated, { marks: 0, markers: 0 });
  assert.equal(result.world.name, 'Mundo de prueba');
  assert.equal(result.world.seed, '-899768065723880815');
  assert.equal(result.world.genVersion, '1.21.60');
  assert.equal(result.world.sourceFolder, null);
  assert.deepEqual(result.world.stats, { marks: { unchecked: 0, found: 0, completed: 1, missing: 0, moved: 1, hidden: 0 }, markers: 2 });
  structuredClone(result);

  // El respaldo de antes de importar está en la lista y tiene la base como estaba (vacía).
  const [pre] = byKind(await other.services.backups.list(), 'pre-import');
  assert.equal(pre.id, result.safetyBackupId);
  assert.match(pre.id, /-pre-import_.*\.db$/);
  assert.deepEqual(pre.summary, { worlds: 0, markers: 0, marks: 0, snapshots: 0 });

  const [moved] = await other.services.marks.list(result.world.id, 'overworld');
  assert.deepEqual([moved.status, moved.realX, moved.realY, moved.realZ, moved.note], ['moved', 120, 70, -190, 'Aldea con herrería']);
  assert.ok(await other.services.markers.list(result.world.id).then((l) => l.some((m) => m.id === chest.id)));
  const [snap] = await other.services.snapshots.list(result.world.id);
  assert.deepEqual([...(await other.services.snapshots.read(snap.id))], [...PNG]);
  assert.equal((await other.services.search.query(result.world.id, 'diamantes')).length, 1);
  // Importar es un cambio: con "cada vez que cambie algo" toca respaldo al cerrar.
  await other.services.settings.set({ backupSchedule: 'on-change' });
  other.clock.advance(1000);
  assert.ok(await other.services.onQuit());
});

test('en la misma PC, importar como nuevo agrega " (importado)" y no toca el original', async (t) => {
  const { pc, exports } = await setup();
  t.after(() => pc.services.close());
  const { world } = await fillWorld(pc.services);
  const { file } = await pc.services.worlds.export(world.id, join(exports, 'mundo.atlas.json'));
  const result = await pc.services.worlds.import(file, { mode: 'new' });
  assert.equal(result.world.name, 'Mundo de prueba (importado)');
  assert.notEqual(result.world.id, world.id);
  const ids = async (id) => (await pc.services.markers.list(id)).map((m) => m.id);
  const [original, copy] = [await ids(world.id), await ids(result.world.id)];
  assert.equal(original.length, 2);
  assert.equal(copy.length, 2);
  assert.equal(original.some((id) => copy.includes(id)), false);
});

test('unir se queda con lo más reciente, agrega lo que falta, nunca borra y repetirlo no cambia nada', async (t) => {
  const { pc, exports, open } = await setup();
  // El otro dispositivo va una hora adelante: sus cambios son más nuevos que los de la PC antes de unir.
  const phone = await open('telefono', new Date(2026, 11, 22, 22, 5, 0));
  t.after(() => Promise.all([pc.services.close(), phone.services.close()]));
  const { world, base, chest } = await fillWorld(pc.services);
  const { file } = await pc.services.worlds.export(world.id, join(exports, 'desde-pc.atlas.json'));
  const { world: copy } = await phone.services.worlds.import(file, { mode: 'new' });

  // En el teléfono: renombra la casa, agrega un portal, marca un iglú y borra la bodega.
  phone.clock.advance(MINUTE);
  await phone.services.markers.update(base.id, { name: 'Casa grande' });
  await phone.services.markers.create(copy.id, { dim: 'nether', category: 'portal', name: 'Portal', x: 1, z: 1 });
  await phone.services.marks.set(copy.id, { dim: 'overworld', type: 'igloo', predX: 10, predZ: 10, status: 'found', genVersion: '1.21.60' });
  await phone.services.markers.remove(chest.id);
  const back = await phone.services.worlds.export(copy.id, join(exports, 'desde-telefono.atlas.json'));

  // En la PC, más tarde que todo eso: cambia la fortaleza (gana la PC) y agrega algo en el End.
  pc.clock.advance(2 * 60 * MINUTE);
  await pc.services.marks.set(world.id, { dim: 'nether', type: 'fortress', predX: 0, predZ: 16, status: 'missing', genVersion: '1.21.60' });
  await pc.services.marks.set(world.id, { dim: 'end', type: 'end_city', predX: 100, predZ: 100, status: 'found', genVersion: '1.21.60' });

  const preview = await pc.services.worlds.previewImport(back.file);
  assert.deepEqual(preview.sameSeed, [{ id: world.id, name: 'Mundo de prueba' }]);
  const merged = await pc.services.worlds.import(back.file, { mode: 'merge', targetWorldId: world.id });
  assert.equal(merged.mode, 'merge');
  assert.equal(merged.world.id, world.id);
  assert.deepEqual(merged.added, { marks: 1, markers: 1, snapshots: 0 });
  assert.deepEqual(merged.updated, { marks: 0, markers: 1 });
  assert.match(merged.safetyBackupId, /-pre-import_.*\.db$/);

  const names = (await pc.services.markers.list(world.id)).map((m) => m.name).sort();
  assert.deepEqual(names, ['Bodega', 'Casa grande', 'Portal']);
  const marks = await Promise.all(['overworld', 'nether', 'end'].map((d) => pc.services.marks.list(world.id, d)));
  assert.deepEqual(marks.flat().map((m) => `${m.type}:${m.status}`).sort(), ['end_city:found', 'fortress:missing', 'igloo:found', 'village:moved']);
  const kept = await pc.services.worlds.get(world.id);
  assert.deepEqual([kept.name, kept.genVersion], ['Mundo de prueba', '1.21.60']);

  // Otra vez el mismo archivo: nada nuevo, nada actualizado.
  const again = await pc.services.worlds.import(back.file, { mode: 'merge', targetWorldId: world.id });
  assert.deepEqual(again.added, { marks: 0, markers: 0, snapshots: 0 });
  assert.deepEqual(again.updated, { marks: 0, markers: 0 });
  assert.equal((await pc.services.markers.list(world.id)).length, 3);
  assert.equal(byKind(await pc.services.backups.list(), 'pre-import').length, 2);
});

test('no une con un mundo de otra seed ni con uno que no existe, y no respalda en vano', async (t) => {
  const { pc, exports } = await setup();
  t.after(() => pc.services.close());
  const { world } = await fillWorld(pc.services);
  const other = await pc.services.worlds.add({ name: 'Otro', seed: '777', platform: 'xbox' });
  const { file } = await pc.services.worlds.export(world.id, join(exports, 'mundo.atlas.json'));
  await assert.rejects(pc.services.worlds.import(file, { mode: 'merge', targetWorldId: other.id }), /otra semilla/);
  await assert.rejects(pc.services.worlds.import(file, { mode: 'merge', targetWorldId: 'no-existe' }), /No existe el mundo/);
  await assert.rejects(pc.services.worlds.import(file, { mode: 'merge' }), /No existe el mundo/);
  await assert.rejects(pc.services.worlds.import(file, { mode: 'todo' }), /mundo nuevo o se une/);
  await assert.rejects(pc.services.worlds.import(file), /mundo nuevo o se une/);
  assert.deepEqual(await pc.services.backups.list(), []);
  assert.equal((await pc.services.markers.list(other.id)).length, 0);
});

test('un archivo roto, ajeno o de una versión más nueva no cambia nada', async (t) => {
  const { pc, exports } = await setup();
  t.after(() => pc.services.close());
  const { world } = await fillWorld(pc.services);
  const { file } = await pc.services.worlds.export(world.id, join(exports, 'mundo.atlas.json'));
  const raw = JSON.parse(readFileSync(file, 'utf8'));
  const write = (name, content) => {
    const path = join(exports, name);
    writeFileSync(path, typeof content === 'string' ? content : JSON.stringify(content));
    return path;
  };
  const cases = [
    [write('cortado.atlas.json', readFileSync(file, 'utf8').slice(0, 300)), /no es de Bedrock Atlas/],
    [write('otro.json', { hola: 'mundo' }), /no es de Bedrock Atlas/],
    [write('nuevo.atlas.json', { ...raw, format: WORLD_FILE_FORMAT + 1 }), /versión más nueva de la app/],
    [write('gen.atlas.json', { ...raw, world: { ...raw.world, genVersion: '99.1' } }), /generación 99\.1.*Actualiza/],
    [write('seed.atlas.json', { ...raw, world: { ...raw.world, seed: '18446744073709551615' } }), /semilla/],
    [write('estado.atlas.json', { ...raw, marks: [...raw.marks, { ...raw.marks[0], predX: 1, status: 'perdida' }] }), /marca 3.*"perdida"/],
  ];
  const before = JSON.stringify(await pc.services.worlds.list());
  for (const [path, error] of cases) {
    await assert.rejects(pc.services.worlds.previewImport(path), error, path);
    await assert.rejects(pc.services.worlds.import(path, { mode: 'new' }), error, path);
    await assert.rejects(pc.services.worlds.import(path, { mode: 'merge', targetWorldId: world.id }), error, path);
  }
  assert.equal(JSON.stringify(await pc.services.worlds.list()), before);
  assert.deepEqual(await pc.services.backups.list(), []);
});

test('si la base falla a la mitad de importar, todo queda como estaba', async (t) => {
  const { pc, exports } = await setup();
  t.after(() => pc.services.close());
  const { world } = await fillWorld(pc.services);
  const { file } = await pc.services.worlds.export(world.id, join(exports, 'mundo.atlas.json'));
  const before = JSON.stringify(await pc.services.worlds.list());

  // Desde otra conexión: la base rechaza las fotos nuevas, que se guardan al final.
  const side = new DatabaseSync(join(pc.dataDir, 'atlas.db'));
  side.exec("CREATE TRIGGER prueba_falla BEFORE INSERT ON snapshot BEGIN SELECT RAISE(ABORT, 'disco lleno'); END;");
  try {
    await assert.rejects(pc.services.worlds.import(file, { mode: 'new' }), /No se pudo importar el archivo \(disco lleno\)\. Tus datos quedaron como estaban/);
  } finally {
    side.exec('DROP TRIGGER prueba_falla');
    side.close();
  }
  assert.equal(JSON.stringify(await pc.services.worlds.list()), before);
  assert.equal((await pc.services.worlds.list()).length, 1);
  // El respaldo de antes sí quedó, y después de quitar la falla se puede importar.
  assert.equal(byKind(await pc.services.backups.list(), 'pre-import').length, 1);
  const ok = await pc.services.worlds.import(file, { mode: 'new' });
  assert.equal(ok.added.snapshots, 1);
});

test('si no se puede hacer el respaldo de antes, no importa', async (t) => {
  const { pc, exports, root } = await setup();
  t.after(() => pc.services.close());
  const { world } = await fillWorld(pc.services);
  const { file } = await pc.services.worlds.export(world.id, join(exports, 'mundo.atlas.json'));
  const usb = join(root, 'usb');
  await pc.services.settings.set({ backupFolder: join(usb, 'Respaldos') });
  rmSync(usb, { recursive: true, force: true });
  writeFileSync(usb, 'un archivo donde iba la carpeta');
  await assert.rejects(pc.services.worlds.import(file, { mode: 'new' }), /No se pudo hacer el respaldo/);
  assert.equal((await pc.services.worlds.list()).length, 1);
  assert.equal(existsSync(join(usb, 'Respaldos')), false);
});
