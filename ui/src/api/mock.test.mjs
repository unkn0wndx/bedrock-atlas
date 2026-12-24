import { test } from 'node:test';
import assert from 'node:assert/strict';
import { API_METHODS } from '../../../core/api/contract.mjs';
import { createMockAtlas } from './mock.js';

/** Reloj que avanza un segundo en cada lectura, para que el orden por fecha sea estable. */
function clock(start = '2026-12-22T18:00:00.000Z') {
  let t = Date.parse(start);
  return () => new Date((t += 1000));
}

function setup(options = {}) {
  return createMockAtlas({ now: clock(), ...options });
}

const call = (atlas, name, ...args) => {
  const [ns, fn] = name.split('.');
  return atlas[ns][fn](...args);
};

test('implementa todos los métodos del contrato', () => {
  const atlas = setup();
  for (const name of API_METHODS) {
    const [ns, fn] = name.split('.');
    assert.equal(typeof atlas[ns]?.[fn], 'function', `falta ${name}`);
  }
});

test('lo que devuelve se puede clonar, como exige el IPC', async () => {
  const atlas = setup();
  const worlds = await atlas.worlds.list();
  const snaps = await atlas.snapshots.list(worlds[0].id);
  const results = await Promise.all([
    call(atlas, 'app.info'),
    call(atlas, 'worlds.list'),
    call(atlas, 'worlds.get', worlds[0].id),
    call(atlas, 'worlds.detectLocal'),
    call(atlas, 'marks.list', worlds[0].id, 'overworld'),
    call(atlas, 'markers.list', worlds[0].id),
    call(atlas, 'search.query', worlds[0].id, 'base'),
    call(atlas, 'snapshots.list', worlds[0].id),
    call(atlas, 'snapshots.read', snaps[0].id),
    call(atlas, 'backups.status'),
    call(atlas, 'backups.list'),
    call(atlas, 'settings.get'),
  ]);
  for (const r of results) assert.doesNotThrow(() => structuredClone(r));
});

test('app.info informa la generación más nueva del motor', async () => {
  const atlas = setup({ version: '9.9.9', dataDir: 'C:\\datos' });
  const info = await atlas.app.info();
  assert.equal(info.version, '9.9.9');
  assert.equal(info.dataDir, 'C:\\datos');
  assert.match(info.newestGenVersion, /^\d+\.\d+/);
  assert.equal(info.newestGenVersion, '26.60');
});

test('trae los mundos de ejemplo del diseño, el último abierto primero', async () => {
  const atlas = setup();
  const worlds = await atlas.worlds.list();
  assert.deepEqual(
    worlds.map((w) => [w.name, w.platform, w.seed, w.gameVersion, w.genVersion]),
    [
      ['Mundo principal', 'pc', '4242', '1.21.132', '1.21.60'],
      ['Isla del norte', 'xbox', '-1835621934', '26.60', '26.60'],
      ['Mundo creativo', 'pc', '777', '26.60', '1.21.60'],
    ],
  );
  const main = worlds[0];
  assert.equal(main.stats.markers, 4);
  const { unchecked, ...revised } = main.stats.marks;
  assert.equal(Object.values(revised).reduce((a, b) => a + b, 0), 7);
  assert.equal(unchecked, 8);
  assert.equal(worlds[2].stats.markers, 0);
});

test('worlds.add valida la seed como entero de 64 bits y la guarda como texto', async () => {
  const atlas = setup();
  await assert.rejects(atlas.worlds.add({ name: 'A', seed: 'abc', platform: 'xbox', gameVersion: '26.60' }), /no numérica/);
  await assert.rejects(atlas.worlds.add({ name: '  ', seed: '1', platform: 'xbox', gameVersion: '26.60' }), /Nombre/);
  await assert.rejects(atlas.worlds.add({ name: 'A', seed: '1', platform: 'atari' }), /Plataforma/);

  const w = await atlas.worlds.add({ name: '  Mundo nuevo ', seed: '-9223372036854775808', platform: 'xbox', gameVersion: '26.60' });
  assert.equal(w.name, 'Mundo nuevo');
  assert.equal(w.seed, '-9223372036854775808');
  assert.equal(typeof w.seed, 'string');
  assert.equal(w.genVersion, '26.60');
  assert.deepEqual(w.stats, { marks: { unchecked: 0, found: 0, completed: 0, missing: 0, moved: 0 }, markers: 0 });

  const normalized = await atlas.worlds.add({ name: 'B', seed: '-0012', platform: 'xbox', gameVersion: '1.21.132' });
  assert.equal(normalized.seed, '-12');
  assert.equal(normalized.genVersion, '1.21.60', 'sin genVersion, se calcula con el motor');

  const pinned = await atlas.worlds.add({ name: 'C', seed: '5', platform: 'otro', gameVersion: '26.60', genVersion: '26.40' });
  assert.equal(pinned.genVersion, '26.40');
  assert.equal((await atlas.worlds.list()).length, 6);
});

test('los mundos detectados se marcan como agregados y no se agregan dos veces', async () => {
  const atlas = setup();
  const detected = await atlas.worlds.detectLocal();
  assert.equal(detected.length, 3);
  assert.ok(detected.find((d) => d.name === 'Mapa de aventura').isCustomMap);
  const d = detected[0];
  assert.equal(d.alreadyAdded, false);
  await atlas.worlds.add({ name: d.name, seed: d.seed, platform: 'pc', gameVersion: d.gameVersion, sourceFolder: d.sourceFolder });
  assert.equal((await atlas.worlds.detectLocal())[0].alreadyAdded, true);
  await assert.rejects(
    atlas.worlds.add({ name: d.name, seed: d.seed, platform: 'pc', gameVersion: d.gameVersion, sourceFolder: d.sourceFolder }),
    /ya está/,
  );
});

test('detectar los mundos de la PC anota la versión nueva del juego sin cambiar el mapa', async () => {
  const atlas = createMockAtlas();
  const [found] = await atlas.worlds.detectLocal();
  const input = { name: 'Mi nombre', seed: found.seed, platform: 'pc', gameVersion: '1.21.60', sourceFolder: found.sourceFolder };
  const world = await atlas.worlds.add(input);
  await atlas.worlds.detectLocal({ sizes: false });
  const after = await atlas.worlds.get(world.id);
  assert.deepEqual([after.name, after.gameVersion, after.genVersion], ['Mi nombre', found.gameVersion, world.genVersion]);
});

test('detectar no baja la versión del juego que ya tiene el mundo, y puede no medir las carpetas', async () => {
  const atlas = setup();
  const [found] = await atlas.worlds.detectLocal();
  assert.ok(found.sizeBytes > 0);
  const world = await atlas.worlds.add({ name: found.name, seed: found.seed, platform: 'pc', gameVersion: '26.60', sourceFolder: found.sourceFolder });
  assert.equal((await atlas.worlds.detectLocal({ sizes: false }))[0].sizeBytes, 0);
  assert.equal((await atlas.worlds.get(world.id)).gameVersion, '26.60');
});

test('como teléfono, dice lo que no tiene y que el sistema no cuida sus datos', async () => {
  const info = await setup({ phone: true }).app.info();
  assert.deepEqual([info.platform, info.capabilities.backups, info.capabilities.googleDrive, info.dataProtected], ['android', false, true, false]);
});

test('cambiar la generación hace antes un respaldo pre-gen-change', async () => {
  const atlas = setup();
  const before = (await atlas.backups.list()).length;
  const w = await atlas.worlds.update('world-creativo', { genVersion: '26.60' });
  assert.equal(w.genVersion, '26.60');
  const list = await atlas.backups.list();
  assert.equal(list.length, before + 1);
  assert.equal(list[0].kind, 'pre-gen-change');

  // El respaldo guarda el estado de antes del cambio.
  await atlas.backups.restore(list[0].id);
  assert.equal((await atlas.worlds.get('world-creativo')).genVersion, '1.21.60');

  await assert.rejects(atlas.worlds.update('world-creativo', { genVersion: '99.1' }), /no existe/);
  await assert.rejects(atlas.worlds.update('world-creativo', { seed: '1' }), /"seed" no se puede guardar/);
  await assert.rejects(atlas.worlds.update('nada', { name: 'x' }), /No existe/);

  // Cambios que no tocan la generación no respaldan.
  const count = (await atlas.backups.list()).length;
  await atlas.worlds.update('world-principal', { name: 'Mi mundo', lastOpenedAt: '2026-12-22T19:00:00.000Z' });
  assert.equal((await atlas.backups.list()).length, count);
  assert.equal((await atlas.worlds.get('world-principal')).name, 'Mi mundo');
});

test('worlds.remove borra el mundo y todo lo suyo', async () => {
  const atlas = setup();
  await atlas.worlds.remove('world-principal');
  assert.equal(await atlas.worlds.get('world-principal'), null);
  assert.deepEqual(await atlas.markers.list('world-principal'), []);
  const results = await atlas.search.query('world-isla', 'base principal');
  assert.equal(results.length, 0);

  // Antes de borrar guarda un respaldo de este dispositivo, y con él se recupera.
  const [pre] = await atlas.backups.list();
  assert.equal(pre.kind, 'pre-delete');
  assert.equal(pre.device.own, true);
  await atlas.backups.restore(pre.id);
  assert.equal((await atlas.worlds.get('world-principal')).name, 'Mundo principal');
});

test('marks.set reemplaza por (dim, tipo, x, z) y marks.clear vuelve a sin revisar', async () => {
  const atlas = setup();
  const w = await atlas.worlds.add({ name: 'M', seed: '1', platform: 'pc', gameVersion: '26.60' });
  const key = { dim: 'overworld', type: 'village', predX: 100, predZ: -200 };
  await atlas.marks.set(w.id, { ...key, status: 'found', genVersion: '26.60' });
  const moved = await atlas.marks.set(w.id, { ...key, status: 'moved', realX: 110, realY: 70, realZ: -190, note: 'Aquí', genVersion: '26.60' });
  assert.equal(moved.status, 'moved');
  assert.equal(moved.realX, 110);
  assert.equal(moved.worldId, undefined, 'StructureMark no lleva worldId');

  let list = await atlas.marks.list(w.id, 'overworld');
  assert.equal(list.length, 1);
  assert.equal((await atlas.marks.list(w.id, 'nether')).length, 0);
  assert.equal((await atlas.worlds.get(w.id)).stats.marks.moved, 1);

  await assert.rejects(atlas.marks.set(w.id, { ...key, status: 'perdida', genVersion: '26.60' }), /Estado/);
  await assert.rejects(atlas.marks.list(w.id, 'cielo'), /Dimensión/);

  await atlas.marks.clear(w.id, key);
  list = await atlas.marks.list(w.id, 'overworld');
  assert.equal(list.length, 0);
});

test('marcadores: crear, listar por dimensión, editar y borrar', async () => {
  const atlas = setup();
  const w = await atlas.worlds.add({ name: 'M', seed: '1', platform: 'pc', gameVersion: '26.60' });
  const m = await atlas.markers.create(w.id, { dim: 'nether', category: 'portal', name: 'Portal', x: 12, z: -3 });
  assert.equal(m.x, 12);
  assert.equal(m.y, null);
  assert.equal(m.worldId, w.id);
  await atlas.markers.create(w.id, { dim: 'overworld', category: 'base', name: 'Casa', x: 0, y: 64, z: 0 });
  assert.equal((await atlas.markers.list(w.id)).length, 2);
  assert.equal((await atlas.markers.list(w.id, 'nether')).length, 1);

  const edited = await atlas.markers.update(m.id, { name: 'Portal norte', contents: 'Obsidiana' });
  assert.equal(edited.name, 'Portal norte');
  assert.equal(edited.dim, 'nether');
  assert.equal(edited.id, m.id);

  const styled = await atlas.markers.update(m.id, { color: 'purple', icon: 'gem' });
  assert.deepEqual([styled.color, styled.icon, styled.name], ['purple', 'gem', 'Portal norte']);
  const kept = await atlas.markers.update(m.id, { note: 'Junto a la fortaleza' });
  assert.deepEqual([kept.color, kept.icon], ['purple', 'gem'], 'cambiar otra cosa no toca el color ni el ícono');
  assert.deepEqual([(await atlas.markers.update(m.id, { color: null })).color], [null]);

  await assert.rejects(atlas.markers.create(w.id, { dim: 'overworld', category: 'castillo', name: 'X', x: 0, z: 0 }), /Categoría/);
  await assert.rejects(atlas.markers.create(w.id, { dim: 'overworld', category: 'base', name: '', x: 0, z: 0 }), /Nombre/);
  await assert.rejects(atlas.markers.create(w.id, { dim: 'overworld', category: 'base', name: 'X', x: 'a', z: 0 }), /X: debe ser un número/);

  await atlas.markers.remove(m.id);
  assert.equal((await atlas.markers.list(w.id)).length, 1);
});

test('la búsqueda ignora mayúsculas y acentos e incluye las notas de estructuras', async () => {
  const atlas = setup();
  const byContents = await atlas.search.query('world-principal', 'REDSTONE');
  assert.deepEqual(byContents.map((r) => [r.kind, r.title]), [['marker', 'Almacén']]);
  assert.equal(byContents[0].markerId, 'marker-almacen');
  assert.deepEqual([byContents[0].category, byContents[0].color], ['storage', 'blue'], 'para mostrar su ícono y color');

  const byName = await atlas.search.query('world-principal', 'almacen');
  assert.equal(byName[0].title, 'Almacén');

  const byNote = await atlas.search.query('world-principal', 'más al este');
  assert.equal(byNote.length, 1);
  assert.equal(byNote[0].kind, 'mark');
  assert.equal(byNote[0].type, 'shipwreck');
  assert.equal(byNote[0].x, -1098, 'una estructura movida se busca en su posición real');

  assert.deepEqual(await atlas.search.query('world-principal', '   '), []);
});

test('fotos del mapa: guardar, listar y leer el PNG', async () => {
  const atlas = setup();
  const [sample] = await atlas.snapshots.list('world-principal');
  const bytes = await atlas.snapshots.read(sample.id);
  assert.deepEqual([...bytes.slice(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal(sample.png, undefined, 'la lista no trae los bytes');

  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
  const saved = await atlas.snapshots.save('world-principal', { dim: 'overworld', genVersion: '1.21.60', x0: -10, z0: -10, x1: 10, z1: 10, scale: 4, png });
  png[8] = 99; // cambiar el original no cambia lo guardado
  const list = await atlas.snapshots.list('world-principal');
  assert.equal(list[0].id, saved.id, 'la más nueva primero');
  assert.equal((await atlas.snapshots.read(saved.id))[8], 1);
  await assert.rejects(atlas.snapshots.save('world-principal', { dim: 'overworld', genVersion: '1.21.60', x0: 0, z0: 0, x1: 1, z1: 1, scale: 1, png: new Uint8Array() }), /PNG/);
  await assert.rejects(atlas.snapshots.read('nada'), /No existe/);
});

test('respaldos: crear, listar y restaurar con copia de seguridad antes', async () => {
  const atlas = setup();
  const initial = await atlas.backups.list();
  assert.deepEqual(
    initial.map((b) => [b.kind, b.device?.own ?? null, b.problem === null]),
    [
      ['auto', true, true],
      ['manual', true, true],
      ['auto', false, true],
      ['auto', false, false], // la nube todavía no lo baja
      ['pre-gen-change', true, true],
      ['auto', true, false], // dañado
      ['auto', null, true],
    ],
  );
  assert.equal((await atlas.backups.status()).lastBackupAt, initial[0].createdAt);
  assert.ok(initial.every((b) => b.id.endsWith('.db') && b.sizeBytes > 0));
  assert.equal(initial[0].data, undefined, 'no expone los datos internos');

  const manual = await atlas.backups.create();
  assert.equal(manual.kind, 'manual');
  assert.equal(manual.summary.worlds, 3);
  const status = await atlas.backups.status();
  assert.equal(status.lastBackupAt, manual.createdAt);
  assert.equal(status.lastResult, 'ok');
  assert.equal(status.folder, (await atlas.settings.get()).backupFolder);

  await atlas.markers.create('world-principal', { dim: 'overworld', category: 'other', name: 'Nuevo', x: 1, z: 1 });
  assert.equal((await atlas.markers.list('world-principal')).length, 5);
  const before = await atlas.settings.get();
  await atlas.settings.set({ theme: 'light', deviceName: 'PC de prueba' });

  const { safetyBackupId } = await atlas.backups.restore(manual.id);
  const list = await atlas.backups.list();
  assert.equal(list[0].id, safetyBackupId);
  assert.equal(list[0].kind, 'pre-restore');
  assert.equal((await atlas.markers.list('world-principal')).length, 4, 'vuelve a como estaba');
  const { theme, deviceName } = await atlas.settings.get();
  assert.deepEqual([theme, deviceName], [before.theme, 'PC de prueba'], 'los ajustes vuelven, menos los de esta PC');

  // La copia de antes de restaurar sirve para deshacer.
  await atlas.backups.restore(safetyBackupId);
  assert.equal((await atlas.markers.list('world-principal')).length, 5);
  await assert.rejects(atlas.backups.restore('nada.db'), /no es válido/);
  await assert.rejects(atlas.backups.create('semanal'), /Tipo/);
});

test('respaldos: solo los automáticos se rotan', async () => {
  const atlas = setup({ empty: true });
  await atlas.settings.set({ backupKeep: 2 });
  await atlas.backups.create('manual');
  for (let i = 0; i < 4; i++) await atlas.backups.create('auto');
  const kinds = (await atlas.backups.list()).map((b) => b.kind);
  assert.deepEqual(kinds, ['auto', 'auto', 'manual']);
});

test('ajustes: valores por defecto y validación', async () => {
  const atlas = setup();
  const s = await atlas.settings.get();
  assert.deepEqual(
    { theme: s.theme, backupSchedule: s.backupSchedule, backupKeep: s.backupKeep, showUnreliable: s.showUnreliable, showChunkGrid: s.showChunkGrid, showSlimeChunks: s.showSlimeChunks },
    { theme: 'dark', backupSchedule: 'daily-on-close', backupKeep: 30, showUnreliable: false, showChunkGrid: true, showSlimeChunks: false },
  );
  const next = await atlas.settings.set({ theme: 'system', showSlimeChunks: true, backupKeep: 60 });
  assert.equal(next.theme, 'system');
  assert.equal(next.showSlimeChunks, true);
  assert.equal((await atlas.settings.get()).backupKeep, 60);

  await assert.rejects(atlas.settings.set({ theme: 'rosa' }), /Tema/);
  await assert.rejects(atlas.settings.set({ backupKeep: 0 }), /copias/);
  await assert.rejects(atlas.settings.set({ showChunkGrid: 'sí' }), /sí o no/);
  await assert.rejects(atlas.settings.set({ volumen: 3 }), /desconocido/);
  assert.equal((await atlas.settings.get()).theme, 'system', 'un error no deja cambios a medias');
});

test('lo que devuelve es una copia: cambiarlo no cambia los datos', async () => {
  const atlas = setup();
  const [w] = await atlas.worlds.list();
  w.name = 'Cambiado';
  w.stats.markers = 99;
  const s = await atlas.settings.get();
  s.theme = 'light';
  assert.equal((await atlas.worlds.get(w.id)).name, 'Mundo principal');
  assert.equal((await atlas.settings.get()).theme, 'dark');
});

test('sin datos de ejemplo empieza vacío', async () => {
  const atlas = setup({ empty: true });
  assert.deepEqual(await atlas.worlds.list(), []);
  assert.deepEqual(await atlas.worlds.detectLocal(), []);
  assert.deepEqual(await atlas.backups.list(), []);
  assert.deepEqual(await atlas.backups.status(), { lastBackupAt: null, lastResult: null, lastError: null, folder: (await atlas.settings.get()).backupFolder, folderMissing: false });
});

test('dialog.pickFolder simula una carpeta en el navegador', async () => {
  const atlas = setup();
  assert.equal(typeof (await atlas.dialog.pickFolder()), 'string');
});
