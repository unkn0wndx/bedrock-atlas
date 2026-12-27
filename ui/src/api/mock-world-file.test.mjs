// Exportar e importar un mundo con la API en memoria: los archivos viven en un Map por ruta.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMockAtlas } from './mock.js';

/** Reloj que avanza un segundo en cada lectura. */
function clock(start = '2026-12-22T18:00:00.000Z') {
  let t = Date.parse(start);
  return () => new Date((t += 1000));
}

const setup = (options = {}) => createMockAtlas({ now: clock(), ...options });

test('exportar y volver a importar como nuevo copia el mundo de ejemplo', async () => {
  const atlas = setup();
  const [main] = await atlas.worlds.list();
  const path = await atlas.dialog.saveFile({ defaultName: 'Mundo principal - 2026-12-22.atlas.json' });
  const exported = await atlas.worlds.export(main.id, path);
  assert.equal(exported.file, 'D:\\Exportados\\Mundo principal - 2026-12-22.atlas.json');
  assert.deepEqual(exported.counts, { marks: 7, markers: 4, snapshots: 1, photos: 0 }, 'sin contar las que quedaron sin revisar');
  assert.ok(exported.sizeBytes > 0);
  assert.equal(await atlas.dialog.openFile({}), exported.file); // el selector simulado ofrece el último

  const preview = await atlas.worlds.previewImport(exported.file);
  assert.deepEqual(preview.world, { name: 'Mundo principal', seed: '4242', platform: 'pc', gameVersion: '1.21.132', genVersion: '1.21.60' });
  assert.deepEqual(preview.counts, exported.counts);
  assert.deepEqual(preview.sameSeed, [{ id: main.id, name: 'Mundo principal' }]);
  structuredClone(preview);

  const result = await atlas.worlds.import(exported.file, { mode: 'new' });
  assert.equal(result.mode, 'new');
  assert.equal(result.world.name, 'Mundo principal (importado)');
  assert.equal(result.world.sourceFolder, null);
  const { photos, ...added } = exported.counts;
  assert.deepEqual(result.added, added);
  assert.deepEqual(result.world.stats, main.stats);
  structuredClone(result);

  const [pre] = await atlas.backups.list();
  assert.equal(pre.kind, 'pre-import');
  assert.equal(pre.id, result.safetyBackupId);
  // Los marcadores de la copia tienen otros ids: los originales ya eran del otro mundo.
  const original = (await atlas.markers.list(main.id)).map((m) => m.id);
  const copy = (await atlas.markers.list(result.world.id)).map((m) => m.id);
  assert.equal(copy.length, 4);
  assert.equal(copy.some((id) => original.includes(id)), false);
  assert.equal((await atlas.search.query(result.world.id, 'hierro')).length, 2);
  const [snap] = await atlas.snapshots.list(result.world.id);
  assert.deepEqual(await atlas.snapshots.read(snap.id), await atlas.snapshots.read('snapshot-principal'));
});

test('unir lo de otro dispositivo: se queda lo más reciente, agrega lo que falta y no borra; repetirlo no cambia nada', async () => {
  const disk = new Map(); // las dos API comparten el "disco", como una carpeta de OneDrive
  const pc = setup({ files: disk });
  const { file } = await pc.worlds.export('world-principal', 'D:\\Exportados\\principal');
  assert.equal(file, 'D:\\Exportados\\principal.atlas.json');

  // El otro dispositivo empieza vacío, importa el archivo y cambia cosas al día siguiente.
  const phone = setup({ empty: true, files: disk, now: clock('2026-12-23T08:00:00.000Z') });
  assert.deepEqual((await phone.worlds.previewImport(file)).sameSeed, []);
  const { world: copy } = await phone.worlds.import(file, { mode: 'new' });
  assert.equal(copy.name, 'Mundo principal');
  await phone.markers.update('marker-base', { name: 'Base renombrada' });
  await phone.markers.create(copy.id, { dim: 'nether', category: 'portal', name: 'Portal del Nether', x: 1, z: 1 });
  await phone.markers.remove('marker-almacen');
  const back = await phone.worlds.export(copy.id, 'D:\\Exportados\\desde-telefono.atlas.json');

  const merged = await pc.worlds.import(back.file, { mode: 'merge', targetWorldId: 'world-principal' });
  assert.equal(merged.mode, 'merge');
  assert.equal(merged.world.id, 'world-principal');
  assert.deepEqual(merged.added, { marks: 0, markers: 1, snapshots: 0 });
  assert.deepEqual(merged.updated, { marks: 0, markers: 1 });
  const names = (await pc.markers.list('world-principal')).map((m) => m.name).sort();
  assert.deepEqual(names, ['Almacén', 'Base renombrada', 'Granja de hierro', 'Portal al Nether', 'Portal del Nether']);

  const again = await pc.worlds.import(back.file, { mode: 'merge', targetWorldId: 'world-principal' });
  assert.deepEqual(again.added, { marks: 0, markers: 0, snapshots: 0 });
  assert.deepEqual(again.updated, { marks: 0, markers: 0 });
  assert.equal((await pc.markers.list('world-principal')).length, 5);
  assert.equal((await pc.backups.list()).filter((b) => b.kind === 'pre-import').length, 2);
});

test('no une mundos de otra seed y rechaza archivos que no existen o están dañados', async () => {
  const disk = new Map([
    ['D:\\roto.atlas.json', '{"format": 1, "world": {'],
    ['D:\\nuevo.atlas.json', JSON.stringify({ format: 99, world: {} })],
  ]);
  const atlas = setup({ files: disk });
  await assert.rejects(atlas.worlds.previewImport('D:\\roto.atlas.json'), /no es de Bedrock Atlas/);
  await assert.rejects(atlas.worlds.import('D:\\nuevo.atlas.json', { mode: 'new' }), /versión más nueva de la app/);
  const { file } = await atlas.worlds.export('world-principal', 'D:\\Exportados\\principal.atlas.json');
  const backupsBefore = (await atlas.backups.list()).length;
  await assert.rejects(atlas.worlds.import(file, { mode: 'merge', targetWorldId: 'world-isla' }), /otra semilla/);
  await assert.rejects(atlas.worlds.import(file, { mode: 'merge', targetWorldId: 'no-existe' }), /No existe el mundo/);
  await assert.rejects(atlas.worlds.import(file, { mode: 'reemplazar' }), /mundo nuevo o se une/);
  await assert.rejects(atlas.worlds.previewImport('D:\\no-esta.atlas.json'), /No se encontró el archivo/);
  assert.equal((await atlas.backups.list()).length, backupsBefore);
  assert.equal((await atlas.worlds.list()).length, 3);
});
