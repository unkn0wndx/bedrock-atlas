// Los mapas reales en la PC, de punta a punta: leer una copia (con una lectura de mentira), cancelar, cerrar la app
// a la mitad, borrar lo que ya no se usa y comparar los mundos encontrados con su semilla (ADR 0031).
// Cómo se lee una copia de verdad se prueba en real-map/read.test.mjs.

import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { after, test } from 'node:test';
import { PARTS, SIZE, TILE, TILE_BYTES, readSmallCopy, smallIndex } from '../../core/db/real-map.test-helper.mjs';
import { createCopyChecks } from './local-worlds.mjs';
import { createServices } from './services.mjs';

const DAY = 24 * 3600_000;
const COPY = resolve('/copias/mundo');
const WORLD = { name: 'Mundo de prueba', seed: '4242', platform: 'xbox', gameVersion: '26.60' };

const roots = [];
const closers = [];
after(async () => {
  for (const close of closers) await close();
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

function folders() {
  const root = mkdtempSync(join(tmpdir(), 'atlas-real-'));
  roots.push(root);
  const dataDir = join(root, 'datos');
  return { root, dataDir, mapsDir: join(dataDir, 'mapas-reales'), tempDir: join(dataDir, 'temporal') };
}

async function setup({ at = folders(), ...options } = {}) {
  const services = await createServices({
    dataDir: at.dataDir,
    env: { OneDrive: join(at.root, 'OneDrive'), APPDATA: join(at.root, 'AppData') },
    hostName: 'PC de prueba',
    readWorldCopy: readSmallCopy(),
    checkWorldCopy: async () => null,
    ...options,
  });
  closers.push(() => services.close());
  return { ...at, services, saved: () => (existsSync(at.mapsDir) ? readdirSync(at.mapsDir) : []) };
}

/** Una lectura que se queda a la mitad hasta que la cancelan (o hasta `finish`). */
function slowCopy() {
  const started = Promise.withResolvers();
  const gate = Promise.withResolvers();
  return {
    started: started.promise,
    finish: gate.resolve,
    async readWorldCopy(options) {
      mkdirSync(options.tempDir, { recursive: true });
      writeFileSync(join(options.tempDir, 'level.dat'), 'temporal');
      await options.writeFile(1, PARTS[0]);
      options.onProgress({ step: 'reading', done: 0.25 });
      started.resolve(options);
      options.signal.addEventListener('abort', () => gate.reject(options.signal.reason));
      await gate.promise;
      return readSmallCopy()(options);
    },
  };
}

test('leer una copia la guarda en este dispositivo sin ligarla; queda lista para ligar, dibujar y volver a abrir', async () => {
  let asked;
  const { services, root, dataDir, mapsDir, tempDir, saved } = await setup({
    readWorldCopy: async (options) => ((asked = options), readSmallCopy({ name: 'La copia' })(options)),
  });
  const info = await services.realMaps.read(`  ${COPY} `);
  assert.equal(asked.path, COPY);
  assert.equal(asked.id, info.id);
  assert.ok(asked.tempDir.startsWith(tempDir));
  assert.ok(asked.now() instanceof Date);
  assert.deepEqual([info.name, info.seed, info.parts, info.sizeBytes, info.custom], ['La copia', '4242', 2, SIZE, null]);
  assert.deepEqual(saved(), [info.id]);
  assert.deepEqual(readdirSync(join(mapsDir, info.id)).sort(), ['1.bin', '2.bin', 'index.json']);
  assert.equal(existsSync(tempDir), false);
  assert.equal(await services.realMaps.progress(), null);
  assert.deepEqual(await services.worlds.list(), []);

  const world = await services.worlds.add(WORLD);
  const linked = await services.realMaps.link(world.id, info.id);
  assert.deepEqual(linked, { ...world, realMap: { id: info.id, name: 'La copia', readAt: info.readAt, parts: 2, sizeBytes: SIZE } });
  await services.close();

  const again = await setup({ at: { root, dataDir, mapsDir, tempDir } });
  assert.deepEqual(await again.services.worlds.get(world.id), linked);
  assert.deepEqual(await again.services.realMaps.tile(info.id, TILE), TILE_BYTES);
});

test('mientras se lee, la app sigue respondiendo y no se empieza otra', async () => {
  const copy = slowCopy();
  const { services, saved } = await setup({ readWorldCopy: copy.readWorldCopy });
  for (const bad of [undefined, null, '', '  ', 7]) await assert.rejects(services.realMaps.read(bad), /Falta la carpeta o el archivo/);
  const reading = services.realMaps.read(COPY);
  await copy.started;
  assert.deepEqual(await services.realMaps.progress(), { step: 'reading', done: 0.25 });
  assert.equal((await services.worlds.add(WORLD)).name, WORLD.name);
  await assert.rejects(services.realMaps.read(COPY), /Ya se está leyendo otra copia/);
  copy.finish();
  const info = await reading;
  assert.deepEqual(saved(), [info.id]);
  await services.realMaps.read(COPY); // y después ya se puede
  assert.equal(saved().length, 2);
});

test('cancelar no deja nada guardado, y se puede leer otra', async () => {
  const copy = slowCopy();
  const { services, tempDir, saved } = await setup({ readWorldCopy: copy.readWorldCopy });
  await services.realMaps.cancel(); // sin nada en curso no hace nada
  const reading = services.realMaps.read(COPY);
  const { tempDir: mine } = await copy.started;
  assert.ok(existsSync(mine));
  assert.equal(saved().length, 1);
  await services.realMaps.cancel();
  await services.realMaps.cancel();
  await assert.rejects(reading, /Se canceló la lectura de la copia/);
  assert.deepEqual([saved(), existsSync(tempDir), await services.realMaps.progress()], [[], false, null]);
});

test('si se cancela y la lectura no se da cuenta, tampoco queda nada', async () => {
  const go = Promise.withResolvers();
  const deaf = async (options) => {
    await options.writeFile(1, PARTS[0]);
    await go.promise;
    return readSmallCopy()({ ...options, writeFile: async () => {} });
  };
  const { services, saved } = await setup({ readWorldCopy: deaf });
  const reading = services.realMaps.read(COPY);
  while (!(await services.realMaps.progress())) await new Promise((done) => setTimeout(done, 5));
  await services.realMaps.cancel();
  go.resolve();
  await assert.rejects(reading, /Se canceló/);
  assert.deepEqual(saved(), []);
});

test('un error al leer llega tal cual y borra lo que se había guardado', async () => {
  let fail = async () => {
    throw new Error('Esta copia está cifrada.');
  };
  const { services, tempDir, saved } = await setup({
    async readWorldCopy(options) {
      mkdirSync(options.tempDir, { recursive: true });
      await options.writeFile(1, PARTS[0]);
      void options.writeFile(2, PARTS[1]).catch(() => {}); // todavía escribiendo cuando falla
      return fail(options);
    },
  });
  await assert.rejects(services.realMaps.read(COPY), { message: 'Esta copia está cifrada.' });
  assert.deepEqual([saved(), existsSync(tempDir), await services.realMaps.progress()], [[], false, null]);
  // Un índice que después no se podría abrir tampoco se guarda.
  fail = async ({ id }) => ({ index: smallIndex({ id, dims: /** @type {any} */ ({}) }), sizeBytes: SIZE });
  await assert.rejects(services.realMaps.read(COPY));
  assert.deepEqual(saved(), []);
});

test('cerrar la app a la mitad cancela la lectura y borra lo que llevaba', async () => {
  for (const end of ['onQuit', 'close']) {
    const copy = slowCopy();
    const { services, tempDir, saved } = await setup({ readWorldCopy: copy.readWorldCopy });
    const reading = services.realMaps.read(COPY);
    reading.catch(() => {});
    await copy.started;
    await services[end]();
    assert.deepEqual([saved(), existsSync(tempDir)], [[], false], end);
    await assert.rejects(reading, /Se canceló/);
    await services.close();
    await assert.rejects(services.realMaps.read(COPY), /cerrada/);
  }
});

test('al abrir se borran los mapas que nadie usa desde hace más de 30 días y lo temporal de una lectura que se cortó', async () => {
  const at = folders();
  const day = (n) => () => new Date(Date.parse('2026-12-24T12:00:00Z') + n * DAY);
  const first = await setup({ at, now: day(0) });
  const [used, loose] = [await first.services.realMaps.read(COPY), await first.services.realMaps.read(COPY)];
  const world = await first.services.worlds.add(WORLD);
  await first.services.realMaps.link(world.id, used.id);
  await first.services.close();
  const cut = join(at.tempDir, 'mapa-real-5a3c1d10-0000-4000-8000-000000000001');
  mkdirSync(cut, { recursive: true });
  writeFileSync(join(cut, 'level.dat'), 'temporal');
  writeFileSync(join(at.tempDir, 'de otra cosa.txt'), 'no se toca');

  // La primera vez que se ve sin uso empieza la cuenta.
  for (const [when, left] of /** @type {const} */ ([[1, [used, loose]], [30, [used, loose]], [32, [used]]])) {
    const { services, saved } = await setup({ at, now: day(when) });
    await services.close(); // espera la limpieza
    assert.deepEqual(saved().sort(), left.map((m) => m.id).sort(), `día ${when}`);
    assert.deepEqual(readdirSync(at.tempDir), ['de otra cosa.txt']);
  }
});

test('un respaldo restaurado encuentra su mapa aunque se haya cambiado hace poco, y la cuenta empieza otra vez', async () => {
  const at = folders();
  const day = (n) => () => new Date(Date.parse('2026-12-24T12:00:00Z') + n * DAY);
  const first = await setup({ at, now: day(0) });
  const [before, next] = [await first.services.realMaps.read(COPY), await first.services.realMaps.read(COPY)];
  const world = await first.services.worlds.add(WORLD);
  await first.services.realMaps.link(world.id, before.id);
  await first.services.close();
  const second = await setup({ at, now: day(40) }); // `next` ya se anotó sin uso y sigue aquí
  const backup = await second.services.backups.create();
  await second.services.realMaps.link(world.id, next.id);
  await second.services.close();
  const third = await setup({ at, now: day(60) });
  await third.services.backups.restore(backup.id);
  assert.equal((await third.services.worlds.get(world.id)).realMap.id, before.id);
  assert.equal((await third.services.realMaps.index(before.id)).id, before.id);
  await third.services.close();
  const fourth = await setup({ at, now: day(75) });
  await fourth.services.close();
  assert.deepEqual(fourth.saved().sort(), [before.id, next.id].sort(), 'el respaldo decía que `next` no se usaba desde el día 40');
});

test('descartar borra lo que no se ligó; al cambiar el mapa de un mundo el anterior se queda', async () => {
  const { services, saved } = await setup();
  const world = await services.worlds.add(WORLD);
  const [a, b, c] = [await services.realMaps.read(COPY), await services.realMaps.read(COPY), await services.realMaps.read(COPY)];
  await services.realMaps.link(world.id, a.id);
  await services.realMaps.link(world.id, b.id);
  await services.realMaps.discard(c.id);
  await services.realMaps.discard(b.id);
  await services.realMaps.discard('../..');
  assert.deepEqual(saved().sort(), [a.id, b.id].sort());
});

// ---------------------------------------------------------------- los mundos de la PC contra su semilla

/** Mundos en la carpeta del juego (de mentira). Sin semilla que se pueda leer: aquí no importa. */
function gameWorlds(root, names) {
  const dir = join(root, 'AppData', 'Minecraft Bedrock', 'Users', '1234', 'games', 'com.mojang', 'minecraftWorlds');
  return names.map((name) => {
    const folder = join(dir, name);
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, 'level.dat'), levelDat());
    return folder;
  });
}
/** El level.dat más chico que sirve: un compuesto con la semilla. */
function levelDat() {
  const key = new TextEncoder().encode('RandomSeed');
  const body = Buffer.concat([Buffer.from([10, 0, 0, 4, key.length, 0]), Buffer.from(key), Buffer.from([0x92, 0x10, 0, 0, 0, 0, 0, 0]), Buffer.from([0])]);
  const head = Buffer.alloc(8);
  head.writeInt32LE(10, 0);
  head.writeInt32LE(body.length, 4);
  return Buffer.concat([head, body]);
}

test('detectar marca como hecho a mano el mundo que no se parece a su semilla, y lo recuerda mientras no cambie', async () => {
  const at = folders();
  const [custom, normal, broken] = gameWorlds(at.root, ['ciudad', 'normal', 'roto']);
  const asked = [];
  const { services } = await setup({
    at,
    checkWorldCopy: async (folder, { signal }) => {
      asked.push(basename(folder));
      assert.equal(signal.aborted, false);
      if (folder === broken) throw new Error('no se pudo leer');
      return folder === custom;
    },
  });
  const marks = async (options) => Object.fromEntries((await services.worlds.detectLocal(options)).map((w) => [w.sourceFolder, w.isCustomMap]));
  assert.deepEqual(await marks({ sizes: false }), { [custom]: false, [normal]: false, [broken]: false });
  assert.deepEqual(asked, [], 'al abrir la app no se compara nada');
  assert.deepEqual(await marks(), { [custom]: true, [normal]: false, [broken]: false });
  assert.deepEqual(asked.sort(), ['ciudad', 'normal', 'roto']);
  asked.length = 0;
  assert.equal((await marks())[custom], true);
  assert.deepEqual(asked, ['roto'], 'solo se repite el que falló');
  asked.length = 0;
  utimesSync(join(custom, 'level.dat'), new Date(), new Date(Date.now() + 5000));
  await marks();
  assert.deepEqual(asked.sort(), ['ciudad', 'roto']);
});

test('el que tarda se deja pasar: se le avisa que pare y se vuelve a intentar la próxima vez', async () => {
  const at = folders();
  const [slow, quick] = gameWorlds(at.root, ['lento', 'rápido']);
  const stopped = [];
  const check = createCopyChecks(
    (folder, { signal }) => (folder === quick ? Promise.resolve(true) : new Promise(() => signal.addEventListener('abort', () => stopped.push(folder)))),
    { each: 40 },
  );
  assert.deepEqual([...(await check([slow, quick]))], [quick]);
  assert.deepEqual(stopped, [slow]);
  await check([slow]);
  assert.deepEqual(stopped, [slow, slow]);
});

test('compara de a dos y no espera por la lista entera más de lo previsto', async () => {
  const at = folders();
  const all = gameWorlds(at.root, ['a', 'b', 'c', 'd', 'e', 'f']);
  let running = 0;
  let most = 0;
  const work = (ms) => async () => {
    most = Math.max(most, ++running);
    await new Promise((done) => setTimeout(done, ms));
    running--;
    return true;
  };
  assert.equal((await createCopyChecks(work(5))(all)).size, all.length);
  assert.equal(most, 2);
  const some = await createCopyChecks(work(60), { all: 100 })(all);
  assert.ok(some.size >= 1 && some.size < all.length, String(some.size));
});
