// El contrato (core/api/contract.mjs), probado igual contra cada implementación: el
// escritorio, el teléfono, la web y la API en memoria con la que se desarrolla la interfaz (ADR 0005).
//
// Aquí va lo que todas deben cumplir. Lo propio de cada una se prueba junto a ella. Cada una
// abre sin datos, con un reloj que avanza un segundo cada vez que se lee.

import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { createWorkerAtlas } from '../app/mobile/bridge.mjs';
import { fakeDocument } from '../app/web/fake-document.test-helper.mjs';
import { createWebFiles } from '../app/web/files.mjs';
import { API_METHODS, MAIN_PROCESS_METHODS, MARKER_BATCH_MAX } from '../core/api/contract.mjs';
import { capabilitiesOf } from '../core/api/capabilities.mjs';
import { formatBackupName } from '../core/backup/index.mjs';
import { readSmallCopy, saveSmallMap } from '../core/db/real-map.test-helper.mjs';
import { DEFAULT_SETTINGS } from '../core/db/settings.mjs';
import { sampleWebp } from '../core/photos/photo.test-helper.mjs';
import { createMemoryStore } from '../core/real-map/store.mjs';
import { loadEngine } from '../engine/index.mjs';
import { createMockAtlas } from '../ui/src/api/mock.js';
import { createServices } from './desktop/services.mjs';
import { createMobileServices, dispatch } from './mobile/services.mjs';
import { createFilePort, serveHostRequest } from './mobile/host.mjs';
import { WEB_METHODS } from './mobile/methods.mjs';
import { openMemoryDatabase } from './mobile/sqlite.mjs';

const PNG = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82, 7, 7, 7);
const DEVICE = '0b7f6c1e-1111-4111-8111-111111111111';

let engine;
let sqlite3;
const roots = [];
const closers = [];
before(async () => {
  [engine, sqlite3] = await Promise.all([loadEngine(), sqlite3InitModule({ print: () => {}, printErr: () => {} })]);
});
after(async () => {
  for (const close of closers) await close();
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

function clock() {
  let t = Date.parse('2026-12-22T18:00:00.000Z');
  return () => new Date((t += 1000));
}

async function openDesktop(options = {}) {
  const root = mkdtempSync(join(tmpdir(), 'atlas-contrato-'));
  roots.push(root);
  const services = await createServices({ dataDir: join(root, 'datos'), env: { OneDrive: join(root, 'OneDrive') }, now: clock(), hostName: 'PC de prueba', ...options });
  closers.push(() => services.close());
  return { atlas: services, folder: join(root, 'OneDrive', 'Bedrock Atlas', 'Respaldos') };
}

/**
 * La ventana y el Worker se pasan copias, igual que en la app (app/mobile/bridge.mjs).
 * @param {object} options  lo propio de la plataforma para los servicios
 * @param {object} [windowSide]  lo que atiende la ventana (createWorkerAtlas)
 */
async function openWorker(options, windowSide) {
  const services = await createMobileServices({ db: openMemoryDatabase(sqlite3), now: clock(), getEngine: async () => engine, safetyCopy: async () => {}, ...options });
  const port = {
    onmessage: null,
    postMessage(msg) {
      const { id, method, args } = structuredClone(msg);
      dispatch(services, method, args).then(
        (value) => port.onmessage({ data: structuredClone({ id, ok: true, value }) }),
        (error) => port.onmessage({ data: { id, ok: false, error: { message: error.message } } }),
      );
    },
  };
  return createWorkerAtlas(port, windowSide);
}

/** Lee una copia y da la API y el mapa que quedó guardado. */
async function readCopy(atlas) {
  const info = await atlas.realMaps.read('C:\\Copias\\mundo.mcworld');
  assertFields(info, 'realMapInfo');
  return { atlas, mapId: info.id };
}

/** Donde no se leen copias, el mapa llega con la sincronización: se pone en el almacén. */
async function receiveMap(options) {
  const mapStore = createMemoryStore();
  const { id } = await saveSmallMap(mapStore, { custom: true });
  return { atlas: await openWorker({ ...options, mapStore }), mapId: id };
}

const IMPLEMENTATIONS = {
  escritorio: {
    skip: MAIN_PROCESS_METHODS,
    open: async () => (await openDesktop()).atlas,
    withRealMap: async () => readCopy((await openDesktop({ readWorldCopy: readSmallCopy({ custom: true }) })).atlas),
    async withUnreadableBackup() {
      const { atlas, folder } = await openDesktop();
      await atlas.backups.create();
      writeFileSync(join(folder, formatBackupName(new Date(2026, 11, 1), 'auto', 1, { id: DEVICE, name: 'Laptop' })), 'esto no es una base');
      return atlas;
    },
    async withoutBackupFolder() {
      const { atlas, folder } = await openDesktop();
      await atlas.backups.create();
      renameSync(folder, `${folder} movida`);
      return { atlas, other: `${folder} nueva`, untouched: () => !existsSync(folder) };
    },
  },
  teléfono: {
    skip: [],
    missing: { methods: ['worlds.export', 'worlds.previewImport', 'worlds.import', 'realMaps.read'], message: /teléfono/ },
    withRealMap: () => receiveMap({ device: { id: DEVICE, name: 'Teléfono de prueba' } }),
    open: () =>
      openWorker({
        device: { id: DEVICE, name: 'Teléfono de prueba' },
        folder: /** @type {any} */ ({ access: async () => false }),
      }),
  },
  web: {
    skip: API_METHODS.filter((m) => m.startsWith('sync.')),
    missing: { methods: ['dialog.pickFolder', 'app.showInFolder', 'realMaps.read'], message: /versión web/ },
    withRealMap: () => receiveMap({ platform: 'web' }),
    async open() {
      const page = fakeDocument();
      const files = createWebFiles({ document: page.document, navigator: {}, links: page.links, setTimer: () => 0 });
      const call = async (op, ...args) => {
        const reply = structuredClone(await serveHostRequest(files.host, structuredClone({ kind: 'host', id: 1, op, args })));
        if (!reply.ok) throw new Error(reply.error.message);
        return reply.value;
      };
      return Object.assign(await openWorker({ platform: 'web', files: createFilePort(call) }, { methods: WEB_METHODS, own: files.own }), { page });
    },
    exportTo: (atlas) => atlas.dialog.saveFile({ defaultName: 'mundo.atlas.json' }),
    /** Se descarga, y después se elige ese mismo archivo. */
    async carry(atlas, file) {
      assert.equal(await atlas.dialog.deliverFile(file), 'downloaded');
      atlas.page.choose(atlas.page.downloads.at(-1).file);
      return atlas.dialog.openFile();
    },
  },
  memoria: {
    skip: [],
    open: async () => createMockAtlas({ empty: true, now: clock() }),
    withRealMap: async () => readCopy(createMockAtlas({ empty: true, now: clock(), realMapDelay: 0 })),
    withUnreadableBackup: async () => createMockAtlas({ now: clock() }),
    async withoutBackupFolder() {
      return { atlas: createMockAtlas({ now: clock(), missingBackupFolder: true }), other: 'D:\\Respaldos', untouched: () => true };
    },
  },
};

/** Los campos que promete el contrato: ni uno de más (la interfaz se apoyaría en él) ni uno de menos. */
const FIELDS = {
  world: ['createdAt', 'gameVersion', 'genVersion', 'id', 'isCustomMap', 'lastOpenedAt', 'name', 'platform', 'realMap', 'seed', 'sourceFolder', 'stats', 'updatedAt'],
  worldRealMap: ['id', 'name', 'parts', 'readAt', 'sizeBytes'],
  realMapInfo: ['bounds', 'chunks', 'custom', 'gameVersion', 'id', 'name', 'parts', 'readAt', 'seed', 'sizeBytes'],
  mark: ['added', 'dim', 'genVersion', 'note', 'photos', 'predX', 'predZ', 'realX', 'realY', 'realZ', 'status', 'type', 'updatedAt'],
  marker: ['area', 'category', 'color', 'contents', 'createdAt', 'dim', 'hidden', 'icon', 'id', 'name', 'note', 'photos', 'updatedAt', 'worldId', 'x', 'y', 'z'],
  photo: ['height', 'id', 'sizeBytes', 'width'],
  foundMarker: ['area', 'category', 'color', 'dim', 'icon', 'kind', 'markerId', 'snippet', 'title', 'x', 'z'],
  foundMark: ['dim', 'kind', 'predX', 'predZ', 'snippet', 'title', 'type', 'x', 'z'],
  snapshot: ['createdAt', 'dim', 'genVersion', 'id', 'scale', 'worldId', 'x0', 'x1', 'z0', 'z1'],
  backup: ['createdAt', 'device', 'id', 'kind', 'problem', 'sizeBytes', 'summary'],
  backupStatus: ['folder', 'lastBackupAt', 'lastError', 'lastResult'],
};
const assertFields = (value, kind) => assert.deepEqual(Object.keys(value).sort(), FIELDS[kind], kind);

const WORLD = { name: 'Mundo de prueba', seed: '4242', platform: 'pc', gameVersion: '1.21.132' };
const VILLAGE = { dim: 'overworld', type: 'village', predX: 136, predZ: -264 };
const GEN = '1.21.60';

for (const [name, impl] of Object.entries(IMPLEMENTATIONS)) {
  describe(`contrato: ${name}`, () => {
    const setup = async () => {
      const atlas = await impl.open();
      return { atlas, world: await atlas.worlds.add(WORLD) };
    };

    test('tiene cada método', async () => {
      const atlas = await impl.open();
      for (const method of API_METHODS.filter((m) => !impl.skip.includes(m))) {
        const [group, fn] = method.split('.');
        assert.equal(typeof atlas[group]?.[fn], 'function', method);
      }
    });

    test('worlds.add completa lo que falta y rechaza lo que no se puede guardar', async () => {
      const { atlas, world } = await setup();
      assertFields(world, 'world');
      assert.deepEqual(
        { ...world, id: '', createdAt: '', updatedAt: '' },
        {
          ...WORLD,
          id: '',
          createdAt: '',
          updatedAt: '',
          genVersion: GEN,
          sourceFolder: null,
          isCustomMap: false,
          realMap: null,
          lastOpenedAt: null,
          stats: { marks: { unchecked: 0, found: 0, completed: 0, missing: 0, hidden: 0 }, markers: 0 },
        },
      );
      const newest = (await atlas.app.info()).newestGenVersion;
      const bare = await atlas.worlds.add({ name: '  Sin versión ', seed: ' -899768065723880815 ', platform: 'xbox' });
      assert.deepEqual([bare.name, bare.seed, bare.gameVersion, bare.genVersion], ['Sin versión', '-899768065723880815', null, newest]);
      // "1.26.60" y "26.60" son la misma, y se muestra como en el juego.
      assert.equal((await atlas.worlds.add({ ...WORLD, name: 'C', gameVersion: '1.26.60' })).gameVersion, '26.60');
      assert.equal((await atlas.worlds.add({ ...WORLD, name: 'D', genVersion: undefined, sourceFolder: undefined, isCustomMap: undefined })).genVersion, GEN);

      const count = (await atlas.worlds.list()).length;
      for (const bad of [
        { name: ' ' },
        { name: 'x'.repeat(101) },
        { seed: 'abc' },
        { seed: '' },
        { platform: 'atari' },
        { platform: undefined },
        { gameVersion: 'la última' },
        { genVersion: '99.1' },
        { isCustomMap: 'sí' },
        { color: 'azul' },
      ]) {
        await assert.rejects(atlas.worlds.add({ ...WORLD, ...bad }), Error, JSON.stringify(bad));
      }
      await assert.rejects(atlas.worlds.add());
      assert.equal((await atlas.worlds.list()).length, count, 'lo rechazado no deja nada');
    });

    test('worlds.add no repite un mundo de la misma carpeta y le pone la suya al que no la tenía', async () => {
      const { atlas, world } = await setup();
      const folder = 'C:\\Juegos\\minecraftWorlds\\abc';
      const linked = await atlas.worlds.add({ ...WORLD, name: ' mundo DE prueba', gameVersion: '26.60', sourceFolder: folder });
      assert.deepEqual([linked.id, linked.name, linked.gameVersion, linked.genVersion, linked.sourceFolder], [world.id, world.name, world.gameVersion, GEN, folder]);
      assert.equal(linked.updatedAt, world.updatedAt, 'no es una edición');
      await assert.rejects(atlas.worlds.add({ ...WORLD, name: 'Otro', sourceFolder: folder.toUpperCase() }), /ya está/);
      const other = await atlas.worlds.add({ ...WORLD, name: 'Otro nombre', sourceFolder: 'C:\\Juegos\\minecraftWorlds\\def' });
      assert.notEqual(other.id, world.id);
    });

    test('worlds.list va del último abierto, o agregado, al más viejo', async () => {
      const { atlas, world } = await setup();
      const b = await atlas.worlds.add({ ...WORLD, name: 'B' });
      const c = await atlas.worlds.add({ ...WORLD, name: 'C' });
      const order = async () => (await atlas.worlds.list()).map((w) => w.id);
      assert.deepEqual(await order(), [c.id, b.id, world.id]);
      await atlas.worlds.update(world.id, { lastOpenedAt: '2026-12-22T20:00:00.000Z' });
      assert.deepEqual(await order(), [world.id, c.id, b.id]);
      await atlas.worlds.update(b.id, { lastOpenedAt: '2026-12-01T00:00:00.000Z' });
      assert.deepEqual(await order(), [world.id, c.id, b.id]);
    });

    test('worlds.update: abrir un mundo no es editarlo, y lo que no viene no cambia', async () => {
      const { atlas, world } = await setup();
      const opened = await atlas.worlds.update(world.id, { lastOpenedAt: '2026-12-22T15:00:00-05:00' });
      assert.equal(opened.lastOpenedAt, '2026-12-22T20:00:00.000Z');
      assert.equal(opened.updatedAt, world.updatedAt, 'si cambiara, le ganaría a una edición de otro dispositivo');
      const same = await atlas.worlds.update(world.id, { name: undefined, genVersion: undefined, seed: undefined });
      assert.deepEqual(same, opened);

      const edited = await atlas.worlds.update(world.id, { name: ' Mi mundo ', platform: 'switch', isCustomMap: true, gameVersion: null, genVersion: '26.60' });
      assert.deepEqual([edited.name, edited.platform, edited.isCustomMap, edited.gameVersion, edited.genVersion], ['Mi mundo', 'switch', true, null, '26.60']);
      assert.equal(edited.seed, world.seed);
      assert.ok(edited.updatedAt > world.updatedAt);

      for (const bad of [{ seed: '1' }, { name: '' }, { platform: 'atari' }, { genVersion: '99.1' }, { genVersion: null }, { gameVersion: 'x' }, { lastOpenedAt: 'ayer' }, { isCustomMap: 1 }]) {
        await assert.rejects(atlas.worlds.update(world.id, bad), Error, JSON.stringify(bad));
      }
      await assert.rejects(atlas.worlds.update('nada', { name: 'x' }), /No existe ese mundo/);
      assert.deepEqual(await atlas.worlds.get(world.id), edited, 'un error no deja cambios a medias');
    });

    test('worlds.remove borra todo lo suyo; repetirlo no falla', async () => {
      const { atlas, world } = await setup();
      await atlas.marks.set(world.id, { ...VILLAGE, status: 'found', genVersion: GEN });
      await atlas.markers.create(world.id, { dim: 'overworld', category: 'base', name: 'Casa', x: 0, z: 0 });
      await atlas.worlds.remove(world.id);
      await atlas.worlds.remove(world.id);
      assert.equal(await atlas.worlds.get(world.id), null);
      // Leer lo de un mundo que ya no está (otro dispositivo pudo borrarlo) no es un error.
      assert.deepEqual(
        await Promise.all([
          atlas.marks.list(world.id, 'overworld'),
          atlas.markers.list(world.id),
          atlas.search.query(world.id, 'casa'),
          atlas.snapshots.list(world.id),
        ]),
        [[], [], [], []],
      );
      await assert.rejects(atlas.marks.set(world.id, { ...VILLAGE, status: 'found', genVersion: GEN }), /No existe ese mundo/);
      await assert.rejects(atlas.markers.create(world.id, { dim: 'overworld', category: 'base', name: 'Casa', x: 0, z: 0 }), /No existe ese mundo/);
    });

    test('marks.set conserva la nota y la posición real que no vienen; null las borra', async () => {
      const { atlas, world } = await setup();
      const set = (data) => atlas.marks.set(world.id, { ...VILLAGE, genVersion: GEN, ...data });
      const first = await set({ status: 'found', realX: 140, realY: 70, realZ: -260, note: '  Con herrero ' });
      assertFields(first, 'mark');
      assert.deepEqual({ ...first, updatedAt: '' }, { ...VILLAGE, status: 'found', realX: 140, realY: 70, realZ: -260, note: 'Con herrero', added: false, photos: [], genVersion: GEN, updatedAt: '' });

      const done = await set({ status: 'completed' });
      assert.deepEqual({ ...done, updatedAt: '' }, { ...first, status: 'completed', updatedAt: '' });
      assert.ok(done.updatedAt > first.updatedAt);
      assert.deepEqual(await set({ status: 'completed', note: undefined, realX: undefined }).then((m) => [m.note, m.realX]), ['Con herrero', 140]);
      assert.equal((await set({ status: 'found' })).realX, 140, 'sigue donde dijiste con cualquier estado');

      const cleared = await set({ status: 'found', realX: null, realY: null, realZ: null, note: null });
      assert.deepEqual([cleared.realX, cleared.realY, cleared.realZ, cleared.note], [null, null, null, null]);
      assert.deepEqual(await atlas.marks.list(world.id, 'overworld'), [cleared]);
      assert.equal((await atlas.worlds.get(world.id)).stats.marks.found, 1);
    });

    test('una estructura agregada se guarda como marca y lo sigue siendo al cambiarla', async () => {
      const { atlas, world } = await setup();
      const place = { ...VILLAGE, type: 'dungeon' };
      const made = await atlas.marks.set(world.id, { ...place, status: 'found', added: true, genVersion: GEN });
      assertFields(made, 'mark');
      assert.equal(made.added, true);
      const done = await atlas.marks.set(world.id, { ...place, status: 'completed', note: 'Dos cofres', genVersion: GEN });
      assert.deepEqual([done.added, done.status, done.note], [true, 'completed', 'Dos cofres']);
      assert.deepEqual(await atlas.marks.list(world.id, 'overworld'), [done]);
      const hidden = await atlas.marks.set(world.id, { ...place, status: 'hidden', genVersion: GEN });
      assert.deepEqual([hidden.status, hidden.added, hidden.note], ['hidden', true, 'Dos cofres']);
      assert.equal((await atlas.worlds.get(world.id)).stats.marks.hidden, 1);
      await atlas.marks.clear(world.id, place);
      assert.deepEqual(await atlas.marks.list(world.id, 'overworld'), []);
    });

    test('marks.setMany marca varias o ninguna, y con lo de antes y marks.clearMany se deshace', async () => {
      const { atlas, world } = await setup();
      const place = (predX, data) => ({ ...VILLAGE, predX, genVersion: GEN, ...data });
      const all = () => atlas.marks.list(world.id, 'overworld');
      const plain = (list) => list.map(({ updatedAt, ...m }) => m);
      await atlas.marks.set(world.id, place(1, { status: 'found', realX: 5, realZ: 6, note: 'Al norte' }));
      const before = plain(await all());

      const done = await atlas.marks.setMany(world.id, [place(2, { status: 'found' }), place(1, { status: 'completed' })]);
      done.forEach((m) => assertFields(m, 'mark'));
      assert.deepEqual(done.map((m) => [m.predX, m.status, m.note, m.realX]), [[2, 'found', null, null], [1, 'completed', 'Al norte', 5]]);
      assert.deepEqual(await all(), [done[1], done[0]]);
      assert.deepEqual(await atlas.marks.setMany(world.id, []), []);

      const now = await all();
      const many = (n) => Array.from({ length: n }, (_, i) => place(100 + i, { status: 'found' }));
      for (const bad of [
        undefined,
        place(3, { status: 'found' }),
        [place(3, { status: 'found' }), place(4, { status: 'nada' })],
        [place(1, { status: 'found' }), place(4, { status: 'moved' })],
        [place(3, { status: 'found' }), place(4, { status: 'found', genVersion: '99.1' })],
        [place(3, { status: 'found' }), null],
        many(MARKER_BATCH_MAX + 1),
      ]) {
        await assert.rejects(atlas.marks.setMany(world.id, bad), Error, JSON.stringify(bad)?.slice(0, 200));
      }
      await assert.rejects(atlas.marks.setMany('nada', [place(1, { status: 'found' })]), /No existe ese mundo/);
      assert.deepEqual(await all(), now, 'si una está mal no cambia ninguna');

      await atlas.marks.setMany(world.id, before);
      await assert.rejects(atlas.marks.clearMany(world.id, [place(2), { dim: 'overworld' }]), Error);
      await assert.rejects(atlas.marks.clearMany(world.id), Error);
      assert.equal((await all()).length, 2);
      await atlas.marks.clearMany(world.id, [place(2), place(7)]);
      assert.deepEqual(plain(await all()), before, 'como estaba, también la que no tenía marca');
      assert.equal((await atlas.marks.setMany(world.id, many(MARKER_BATCH_MAX))).length, MARKER_BATCH_MAX);
    });

    test('marks.set rechaza lo que no se puede guardar', async () => {
      const { atlas, world } = await setup();
      const good = { ...VILLAGE, status: 'found', genVersion: GEN };
      for (const bad of [
        { status: 'moved', realX: 1, realZ: 2 },
        { photos: [{ id: 'x' }] },
        { photos: 'una' },
        { status: 'perdida' },
        { dim: 'cielo' },
        { type: '' },
        { predX: 1.5 },
        { predZ: '3' },
        { realX: 10.2, realZ: 3 },
        { note: 7 },
        { added: 'sí' },
        { genVersion: '99.1' },
        { genVersion: undefined },
        { color: 'azul' },
      ]) {
        await assert.rejects(atlas.marks.set(world.id, { ...good, ...bad }), Error, JSON.stringify(bad));
      }
      assert.deepEqual(await atlas.marks.list(world.id, 'overworld'), []);
    });

    test('marks.list va por tipo y posición; marks.clear quita la marca y repetirlo no falla', async () => {
      const { atlas, world } = await setup();
      const keys = [['village', 5, 1], ['igloo', 9, 9], ['village', -5, 3], ['village', -5, 2]];
      for (const [type, predX, predZ] of keys) await atlas.marks.set(world.id, { dim: 'overworld', type, predX, predZ, status: 'found', genVersion: GEN });
      await atlas.marks.set(world.id, { dim: 'nether', type: 'bastion_remnant', predX: 0, predZ: 0, status: 'found', genVersion: GEN });
      const listed = async (dim) => (await atlas.marks.list(world.id, dim)).map((m) => [m.type, m.predX, m.predZ]);
      assert.deepEqual(await listed('overworld'), [['igloo', 9, 9], ['village', -5, 2], ['village', -5, 3], ['village', 5, 1]]);
      await assert.rejects(atlas.marks.list(world.id, 'cielo'), /Dimensión/);

      const igloo = { dim: 'overworld', type: 'igloo', predX: 9, predZ: 9 };
      await atlas.marks.clear(world.id, igloo);
      await atlas.marks.clear(world.id, igloo);
      assert.equal((await listed('overworld')).length, 3);
      await assert.rejects(atlas.marks.clear(world.id, { dim: 'overworld' }));
    });

    test('marcadores: crear, cambiar solo lo que viene, borrar dos veces', async () => {
      const { atlas, world } = await setup();
      const base = { dim: 'nether', category: 'portal', name: ' Portal ', x: 12, z: -3 };
      const m = await atlas.markers.create(world.id, base);
      assertFields(m, 'marker');
      assert.deepEqual(
        { ...m, id: '', createdAt: '', updatedAt: '' },
        { ...base, name: 'Portal', id: '', worldId: world.id, y: null, color: null, icon: null, note: null, contents: null, hidden: false, photos: [], area: null, createdAt: '', updatedAt: '' },
      );
      const second = await atlas.markers.create(world.id, { ...base, dim: 'overworld', name: 'Casa', y: 64, color: '#12ab34', icon: 'futuro', note: ' ', contents: 'Camas' });
      assert.deepEqual([second.color, second.icon, second.note], ['#12ab34', 'futuro', null], 'un ícono que no conoce se guarda igual');
      assert.deepEqual((await atlas.markers.list(world.id)).map((x) => x.id), [m.id, second.id]);
      assert.deepEqual((await atlas.markers.list(world.id, 'nether')).map((x) => x.id), [m.id]);

      const edited = await atlas.markers.update(second.id, { name: 'Casa nueva', x: undefined, contents: null });
      assert.deepEqual({ ...edited, updatedAt: '' }, { ...second, name: 'Casa nueva', contents: null, updatedAt: '' });
      assert.ok(edited.updatedAt > second.updatedAt);
      assert.deepEqual(await atlas.markers.update(second.id, {}), edited, 'sin cambios no es una edición');
      assert.equal((await atlas.markers.update(second.id, { hidden: true })).hidden, true);
      assert.deepEqual((await atlas.markers.updateMany([m.id, second.id], { hidden: false })).map((x) => x.hidden), [false, false]);
      assert.equal((await atlas.markers.create(world.id, { ...base, hidden: true })).hidden, true, 'como al deshacer un borrado');
      await atlas.markers.remove((await atlas.markers.list(world.id)).at(-1).id);

      for (const bad of [{ x: 1.5 }, { x: '1' }, { y: 0.5 }, { category: 'castillo' }, { dim: 'cielo' }, { name: '' }, { name: 'x'.repeat(101) }, { note: 5 }, { hidden: 'sí' }, { worldId: 'otro' }]) {
        await assert.rejects(atlas.markers.create(world.id, { ...base, ...bad }), Error, `crear ${JSON.stringify(bad)}`);
        await assert.rejects(atlas.markers.update(m.id, bad), Error, `cambiar ${JSON.stringify(bad)}`);
      }
      assert.deepEqual((await atlas.markers.list(world.id, 'nether')).map((x) => ({ ...x, updatedAt: '' })), [{ ...m, updatedAt: '' }]);
      await assert.rejects(atlas.markers.update('nada', { name: 'x' }), /No existe ese marcador/);

      await atlas.markers.remove(m.id);
      await atlas.markers.remove(m.id);
      assert.equal((await atlas.markers.list(world.id)).length, 1);
    });

    test('una zona es un marcador con área: ponerla, moverla con su marcador y quitarla', async () => {
      const { atlas, world } = await setup();
      const circle = { shape: 'circle', r: 128 };
      const polygon = { shape: 'polygon', points: [[-8, -8], [8, -8], [8, 8], [-8, 8]] };
      const m = await atlas.markers.create(world.id, { dim: 'overworld', category: 'farm', name: 'Granja', x: 10, z: 20, area: circle });
      assertFields(m, 'marker');
      assert.deepEqual([m.area, (await atlas.markers.list(world.id))[0].area], [circle, circle]);
      const moved = await atlas.markers.update(m.id, { x: 500 });
      assert.deepEqual([moved.x, moved.area], [500, circle]);
      const redrawn = await atlas.markers.update(m.id, { x: 0, z: 0, area: polygon });
      assert.deepEqual([redrawn.x, redrawn.z, redrawn.area], [0, 0, polygon]);
      assert.deepEqual(await atlas.markers.update(m.id, { area: polygon }), redrawn, 'la misma no es una edición');
      for (const area of ['granja', { shape: 'circle', r: 0 }, { shape: 'circle', r: 10_001 }, { shape: 'polygon', points: [[0, 0], [5, 5]] }, { shape: 'polygon', points: [[0, 0], [5, 5], [9, 9]] }, { shape: 'star' }]) {
        await assert.rejects(atlas.markers.update(m.id, { area }), Error, JSON.stringify(area));
        await assert.rejects(atlas.markers.create(world.id, { dim: 'overworld', category: 'farm', name: 'Otra', x: 0, z: 0, area }), Error, JSON.stringify(area));
      }
      assert.deepEqual(await atlas.markers.list(world.id), [redrawn]);
      const [many] = await atlas.markers.updateMany([m.id], { color: 'green' });
      assert.deepEqual(many.area, polygon);
      assert.equal((await atlas.markers.update(m.id, { area: null })).area, null);
      assert.deepEqual((await atlas.markers.createMany(world.id, [{ dim: 'end', category: 'other', name: 'Isla', x: 0, z: 0, area: circle }]))[0].area, circle);
    });

    test('las fotos de un marcador: guardar, ponerlas, leerlas y quitarlas', async () => {
      const { atlas, world } = await setup();
      const save = (seed) => atlas.photos.save({ bytes: sampleWebp(seed), width: 2560, height: 1440 });
      const [a, b, c, d] = [await save(1), await save(2), await save(3), await save(4)];
      assertFields(a, 'photo');
      assert.deepEqual([a.width, a.height, a.sizeBytes], [2560, 1440, 400]);
      assert.deepEqual(await save(1), a, 'la misma imagen es la misma foto');
      assert.deepEqual(await atlas.photos.read(a.id), sampleWebp(1));
      assert.deepEqual([await atlas.photos.read('f'.repeat(32)), await atlas.photos.read('../atlas.db')], [null, null]);
      await assert.rejects(atlas.photos.save({ bytes: PNG, width: 1, height: 1 }), /WebP o JPEG/);

      const m = await atlas.markers.create(world.id, { dim: 'overworld', category: 'base', name: 'Casa', x: 0, z: 0, photos: [a, b] });
      assertFields(m, 'marker');
      assert.deepEqual([m.photos, (await atlas.markers.list(world.id))[0].photos], [[a, b], [a, b]]);
      assert.deepEqual((await atlas.markers.update(m.id, { name: 'Otra' })).photos, [a, b]);
      assert.deepEqual((await atlas.markers.update(m.id, { photos: [c, a, b] })).photos, [c, a, b]);
      await assert.rejects(atlas.markers.update(m.id, { photos: [a, b, c, d] }), /hasta 3 fotos/);
      await assert.rejects(atlas.markers.update(m.id, { photos: [{ ...a, id: 'x' }] }), /no son válidos/);
      assert.deepEqual((await atlas.markers.update(m.id, { photos: [] })).photos, []);
      assert.deepEqual(await atlas.photos.read(c.id), sampleWebp(3), 'quitarla no la borra todavía: «Deshacer»');
    });

    test('las fotos de una estructura: son opcionales y sobreviven a cambiarle el estado', async () => {
      const { atlas, world } = await setup();
      const save = (seed) => atlas.photos.save({ bytes: sampleWebp(seed), width: 2560, height: 1440 });
      const [a, b, c, d] = [await save(1), await save(2), await save(3), await save(4)];
      const set = (data) => atlas.marks.set(world.id, { ...VILLAGE, status: 'found', genVersion: GEN, ...data });
      assert.deepEqual((await set({})).photos, []);
      const m = await set({ photos: [a, b] });
      assertFields(m, 'mark');
      assert.deepEqual([m.photos, (await atlas.marks.list(world.id, 'overworld'))[0].photos], [[a, b], [a, b]]);
      assert.deepEqual((await set({ status: 'completed' })).photos, [a, b]);
      assert.deepEqual((await atlas.marks.setMany(world.id, [{ ...VILLAGE, status: 'missing', genVersion: GEN }]))[0].photos, [a, b]);
      await assert.rejects(set({ photos: [a, b, c, d] }), /hasta 3 fotos/);
      assert.deepEqual((await set({ photos: [] })).photos, []);
      assert.deepEqual(await atlas.photos.read(a.id), sampleWebp(1), 'quitarla no la borra todavía: «Deshacer»');
    });

    test('markers.createMany, updateMany y removeMany: todos o ninguno', async () => {
      const { atlas, world } = await setup();
      const place = (name, data) => ({ dim: 'overworld', category: 'other', name, x: 1, z: 2, ...data });
      const list = [place('Uno'), place('Dos', { dim: 'nether', y: 70 }), place(' Tres ')];
      const created = await atlas.markers.createMany(world.id, list);
      created.forEach((m) => assertFields(m, 'marker'));
      assert.deepEqual(created.map((m) => m.name), ['Uno', 'Dos', 'Tres']);
      assert.deepEqual(await atlas.markers.list(world.id), created, 'en el orden de la lista');
      assert.deepEqual(await atlas.markers.createMany(world.id, []), []);

      const many = (n) => Array.from({ length: n }, (_, i) => place(`Lugar ${i}`));
      for (const bad of [undefined, 'Uno', [place('Bien'), place('')], [place('Bien'), place('Mal', { x: 0.5 })], [place('Bien'), null], many(MARKER_BATCH_MAX + 1)]) {
        await assert.rejects(atlas.markers.createMany(world.id, bad), Error);
      }
      await assert.rejects(atlas.markers.createMany('nada', [place('Uno')]), /No existe ese mundo/);
      assert.equal((await atlas.markers.list(world.id)).length, 3, 'si uno está mal no se guarda ninguno');

      const changed = await atlas.markers.updateMany([created[0].id, 'nada', created[2].id], { category: 'farm', note: null });
      changed.forEach((m) => assertFields(m, 'marker'));
      assert.deepEqual(changed.map((m) => [m.name, m.category]), [['Uno', 'farm'], ['Tres', 'farm']]);
      assert.deepEqual((await atlas.markers.list(world.id)).map((m) => m.category), ['farm', 'other', 'farm']);
      await assert.rejects(atlas.markers.updateMany([created[0].id, created[1].id], { category: 'nada' }), Error);
      await assert.rejects(atlas.markers.updateMany(undefined, { category: 'base' }), Error);
      assert.equal((await atlas.markers.list(world.id))[0].category, 'farm');

      await assert.rejects(atlas.markers.removeMany([created[0].id, 7]), Error);
      await assert.rejects(atlas.markers.removeMany(), Error);
      assert.equal((await atlas.markers.list(world.id)).length, 3);
      await atlas.markers.removeMany([created[0].id, 'nada', created[2].id]);
      assert.deepEqual((await atlas.markers.list(world.id)).map((m) => m.id), [created[1].id]);
      assert.equal((await atlas.markers.createMany(world.id, many(MARKER_BATCH_MAX))).length, MARKER_BATCH_MAX);
    });

    test('search.query: todas las palabras, en cualquier campo y desde su principio', async () => {
      const { atlas, world } = await setup();
      const add = (data) => atlas.markers.create(world.id, { dim: 'overworld', category: 'storage', x: 1, z: 2, ...data });
      const chest = await add({ name: 'Cofre del Almacén', contents: 'Hierro y redstone', color: 'blue' });
      const farm = await add({ name: 'Granja', category: 'farm', note: 'La de hierro' });
      const mark = (predX, data) => atlas.marks.set(world.id, { ...VILLAGE, predX, status: 'completed', genVersion: GEN, ...data });
      await mark(100, { realX: 110, realZ: -250, note: 'Aldea con cañón' });
      await mark(200, { note: 'Muralla rota' });
      const other = await atlas.worlds.add({ ...WORLD, name: 'Otro' });
      await atlas.markers.create(other.id, { dim: 'overworld', category: 'base', name: 'Hierro ajeno', x: 0, z: 0 });
      const ids = async (text) => (await atlas.search.query(world.id, text)).map((r) => r.markerId ?? r.predX).sort();

      const [found] = await atlas.search.query(world.id, 'hierro cofre');
      assertFields(found, 'foundMarker');
      assert.deepEqual(found, { kind: 'marker', dim: 'overworld', x: 1, z: 2, title: 'Cofre del Almacén', snippet: found.snippet, markerId: chest.id, category: 'storage', color: 'blue', icon: null, area: null });
      assert.deepEqual(await ids('hierro'), [chest.id, farm.id].sort());
      const circle = { shape: 'circle', r: 64 };
      const spawner = await add({ name: 'Zona del generador', area: circle });
      assert.deepEqual((await atlas.search.query(world.id, 'generador')).map((r) => [r.markerId, r.area]), [[spawner.id, circle]], 'una zona trae su área');
      assert.deepEqual(await ids('ALMACEN'), [chest.id]);
      assert.deepEqual(await ids('almac'), [chest.id]);
      assert.deepEqual(await ids('macen'), [], 'no busca a la mitad de una palabra');
      assert.deepEqual(await ids('hierro diamante'), []);
      assert.deepEqual(await ids('  "-*  '), []);
      assert.deepEqual(await ids('hierro*, (cofre)'), [chest.id]);
      assert.equal((await atlas.search.query(world.id, 'almacen'))[0].snippet, 'Hierro y redstone', 'si solo coincide el nombre, dice lo que guarda');
      assert.equal((await atlas.search.query(world.id, 'granja'))[0].snippet, 'La de hierro');

      const [village] = await atlas.search.query(world.id, 'canon');
      assertFields(village, 'foundMark');
      assert.deepEqual(village, { kind: 'mark', dim: 'overworld', x: 110, z: -250, title: 'village', snippet: 'Aldea con cañón', type: 'village', predX: 100, predZ: -264 }, 'donde está de verdad, con cualquier estado');
      const [wall] = await atlas.search.query(world.id, 'muralla');
      assert.deepEqual([wall.x, wall.z], [200, -264]);
    });

    test('fotos del mapa: guardar, listar de la más nueva a la más vieja y leer', async () => {
      const { atlas, world } = await setup();
      const input = { dim: 'overworld', genVersion: GEN, x0: -10, z0: -10, x1: 10, z1: 10, scale: 0.5, png: PNG };
      const saved = await atlas.snapshots.save(world.id, input);
      assertFields(saved, 'snapshot');
      assert.equal(saved.scale, 0.5);
      const newer = await atlas.snapshots.save(world.id, { ...input, scale: 4 });
      assert.deepEqual(await atlas.snapshots.list(world.id), [newer, saved]);
      assert.deepEqual([...(await atlas.snapshots.read(saved.id))], [...PNG]);
      for (const bad of [{ png: new Uint8Array(20) }, { png: new Uint8Array() }, { genVersion: '99.1' }, { scale: 0 }, { x0: 1.5 }, { dim: 'cielo' }]) {
        await assert.rejects(atlas.snapshots.save(world.id, { ...input, ...bad }), Error, Object.keys(bad)[0]);
      }
      await assert.rejects(atlas.snapshots.read('nada'), /No existe esa foto/);
    });

    test('ajustes: los de fábrica, cambios parciales y ninguno a medias', async () => {
      const atlas = await impl.open();
      const start = await atlas.settings.get();
      assert.deepEqual({ ...start, backupFolder: '', deviceName: '' }, { ...DEFAULT_SETTINGS, backupFolder: '', deviceName: '' });
      const next = await atlas.settings.set({ theme: 'light', backupKeep: 1000, deviceName: '  Mi   equipo ', language: undefined });
      assert.deepEqual(next, { ...start, theme: 'light', backupKeep: 1000, deviceName: 'Mi equipo' });
      assert.deepEqual(await atlas.settings.get(), next);
      for (const bad of [{ theme: 'rosa' }, { language: 'xx' }, { backupKeep: 0 }, { backupKeep: 1001 }, { backupKeep: 2.5 }, { backupSchedule: 'a veces' }, { showTerrain: 'sí' }, { showRealMap: 1 }, { deviceName: ' ' }, { syncFolder: '' }, { syncFolder: 'carpeta' }, { volumen: 3 }]) {
        await assert.rejects(atlas.settings.set({ checkUpdates: false, ...bad }), Error, JSON.stringify(bad));
      }
      assert.deepEqual(await atlas.settings.get(), next);
    });

    test('la sincronización empieza apagada', async () => {
      const atlas = await impl.open();
      if (impl.skip.includes('sync.status')) {
        assert.equal(atlas.sync, undefined, 'la interfaz la esconde por su ausencia');
        return;
      }
      const status = await atlas.sync.status();
      assert.deepEqual([status.state, status.folder, status.lastSyncAt, status.lastError, status.revision, status.devices, status.joined], ['off', null, null, null, 0, [], []]);
      assert.deepEqual([status.realMaps, status.realMapsError], [null, null]);
      await assert.rejects(atlas.sync.now(), /apagada/);
    });

    test('mapa real: sin leer nada no hay avance, ni índice, ni cuadros, y nada de eso falla', async () => {
      const { atlas, world } = await setup();
      const none = '00000000-0000-4000-8000-000000000000';
      assert.equal(await atlas.realMaps.progress(), null);
      await atlas.realMaps.cancel();
      await atlas.realMaps.discard(none);
      assert.equal(await atlas.realMaps.index(none), null);
      assert.equal(await atlas.realMaps.tile(none, { dim: 'overworld', level: 'near', tx: 0, tz: 0 }), null);
      await assert.rejects(atlas.realMaps.link(world.id, none), /ya no está en este dispositivo/);
      assert.deepEqual(await atlas.realMaps.link(world.id, null), world);
      const reference = { id: none, name: 'Copia', readAt: '2026-12-20T18:00:00.000Z', parts: 1, sizeBytes: 10 };
      await assert.rejects(atlas.worlds.update(world.id, { realMap: reference }), 'solo se liga con realMaps.link');
      await assert.rejects(atlas.worlds.add({ ...WORLD, name: 'Otro', realMap: reference }));
      assert.deepEqual(await atlas.worlds.list(), [world]);
    });

    test('mapa real: se liga a un mundo, se dibuja y se quita', async () => {
      const { atlas, mapId } = await impl.withRealMap();
      const world = await atlas.worlds.add(WORLD);
      const index = await atlas.realMaps.index(mapId);
      assert.equal(index.id, mapId);
      const { near, far } = index.dims.overworld;
      for (const [level, areas] of Object.entries({ near, far })) {
        for (const [tx, tz, , , length] of areas) {
          const bytes = await atlas.realMaps.tile(mapId, { dim: 'overworld', level, tx, tz });
          assert.ok(bytes instanceof Uint8Array);
          assert.equal(bytes.length, length);
        }
      }
      for (const place of [{ tx: 900 }, { dim: 'end' }]) assert.equal(await atlas.realMaps.tile(mapId, { dim: 'overworld', level: 'near', tx: 0, tz: 0, ...place }), null);

      const linked = await atlas.realMaps.link(world.id, mapId);
      assertFields(linked, 'world');
      assertFields(linked.realMap, 'worldRealMap');
      assert.deepEqual([linked.realMap.id, linked.realMap.name, linked.realMap.readAt], [mapId, index.name, index.readAt]);
      assert.equal(linked.isCustomMap, true, 'lo toma del mapa');
      assert.deepEqual(await atlas.worlds.list(), [linked]);
      await atlas.realMaps.discard(mapId); // un mundo lo usa: no se borra
      assert.deepEqual(await atlas.realMaps.index(mapId), index);
      await assert.rejects(atlas.realMaps.link('nada', mapId), /No existe ese mundo/);

      const without = await atlas.realMaps.link(world.id, null);
      assert.deepEqual(without, { ...linked, realMap: null });
      await atlas.realMaps.discard(mapId);
      assert.equal(await atlas.realMaps.index(mapId), null);
      await assert.rejects(atlas.realMaps.link(world.id, mapId), /ya no está en este dispositivo/);
    });

    test('lo que se devuelve es una copia', async () => {
      const { atlas, world } = await setup();
      const id = world.id;
      world.stats.markers = 99;
      world.name = 'Cambiado';
      (await atlas.settings.get()).theme = 'light';
      const again = await atlas.worlds.get(id);
      assert.deepEqual([again.name, again.stats.markers, (await atlas.settings.get()).theme], [WORLD.name, 0, 'dark']);
      structuredClone(again);
    });

    if (!impl.missing?.methods.includes('worlds.export')) {
      const exportTo = impl.exportTo ?? (async () => join(tmpRoot(), 'mundo'));
      test('exportar un mundo y traerlo de vuelta', async () => {
        const { atlas, world } = await setup();
        const [photo, ofMark] = [await atlas.photos.save({ bytes: sampleWebp(), width: 640, height: 480 }), await atlas.photos.save({ bytes: sampleWebp(8), width: 640, height: 480 })];
        await atlas.marks.set(world.id, { ...VILLAGE, status: 'found', note: 'Con herrero', photos: [ofMark], genVersion: GEN });
        await atlas.markers.create(world.id, { dim: 'overworld', category: 'base', name: 'Casa', x: 0, z: 0, photos: [photo], area: { shape: 'circle', r: 40 } });
        const { file: exported, counts } = await atlas.worlds.export(world.id, await exportTo(atlas));
        assert.match(exported, /mundo\.atlas\.json$/);
        const file = impl.carry ? await impl.carry(atlas, exported) : exported;
        const { photos, ...added } = counts;
        assert.deepEqual([added, photos], [{ marks: 1, markers: 1, snapshots: 0 }, 2]);
        const preview = await atlas.worlds.previewImport(file);
        assert.deepEqual([preview.world.name, preview.counts, preview.sameSeed], [world.name, counts, [{ id: world.id, name: world.name }]]);
        const made = await atlas.worlds.import(file, { mode: 'new' });
        assert.notEqual(made.world.id, world.id);
        assert.deepEqual([made.mode, made.added, made.updated], ['new', added, { marks: 0, markers: 0 }]);
        const [copy] = await atlas.markers.list(made.world.id);
        assert.deepEqual([copy.photos, copy.area], [[photo], { shape: 'circle', r: 40 }]);
        assert.deepEqual((await atlas.marks.list(made.world.id, 'overworld'))[0].photos, [ofMark]);
        const merged = await atlas.worlds.import(file, { mode: 'merge', targetWorldId: world.id });
        assert.deepEqual([merged.added, merged.updated], [{ marks: 0, markers: 0, snapshots: 0 }, { marks: 0, markers: 0 }]);
        if (impl.withUnreadableBackup) assert.deepEqual((await atlas.backups.list()).map((b) => b.kind), ['pre-import', 'pre-import']);
        await assert.rejects(atlas.worlds.import(file, { mode: 'otro' }), /Elige/);
        await assert.rejects(atlas.worlds.export('nada', await exportTo(atlas)), /No existe ese mundo/);
        assert.equal((await atlas.worlds.export(world.id, await exportTo(atlas), { photos: false })).counts.photos, 0);
      });
    }

    if (!impl.withUnreadableBackup) {
      test('lo que esta plataforma no tiene falla con un mensaje', async () => {
        const atlas = await impl.open();
        const caps = capabilitiesOf(await atlas.app.info());
        assert.deepEqual([caps.backups, caps.worldFiles, caps.localWorlds], [false, !impl.missing.methods.includes('worlds.export'), false]);
        for (const method of ['backups.status', 'backups.list', 'backups.create', 'backups.restore', 'worlds.detectLocal', 'worlds.player', ...impl.missing.methods]) {
          const [group, fn] = method.split('.');
          await assert.rejects(atlas[group][fn]('x', 'y'), impl.missing.message, method);
        }
      });
      return;
    }

    test('worlds.player: null si el mundo no vino de esta PC', async () => {
      const { atlas, world } = await setup();
      assert.equal(await atlas.worlds.player(world.id), null);
      assert.equal(await atlas.worlds.player('nada'), null);
    });

    test('respaldos: hacer, listar y restaurar con una copia antes', async () => {
      const { atlas, world } = await setup();
      assert.deepEqual(await atlas.backups.list(), []);
      const empty = await atlas.backups.status();
      assertFields(empty, 'backupStatus');
      assert.deepEqual({ ...empty, folder: '' }, { lastBackupAt: null, lastResult: null, lastError: null, folder: '' });

      const made = await atlas.backups.create();
      assertFields(made, 'backup');
      assert.deepEqual([made.kind, made.summary, made.problem, made.device.own], ['manual', { worlds: 1, markers: 0, marks: 0, snapshots: 0 }, null, true]);
      assert.deepEqual(await atlas.backups.list(), [made]);
      assert.deepEqual(await atlas.backups.status(), { ...empty, lastBackupAt: made.createdAt, lastResult: 'ok' });

      await atlas.worlds.update(world.id, { name: 'Después', genVersion: '26.60' });
      await atlas.settings.set({ theme: 'light', deviceName: 'Otro nombre' });
      const { safetyBackupId } = await atlas.backups.restore(made.id);
      const list = await atlas.backups.list();
      assert.deepEqual(list.map((b) => b.kind), ['pre-restore', 'pre-gen-change', 'manual']);
      assert.equal(list[0].id, safetyBackupId);
      assert.deepEqual(await atlas.worlds.get(world.id), world);
      const { theme, deviceName } = await atlas.settings.get();
      assert.deepEqual([theme, deviceName], ['dark', 'Otro nombre'], 'lo de este equipo no cambia');

      await assert.rejects(atlas.backups.create('semanal'), /Tipo de respaldo/);
      await assert.rejects(atlas.backups.restore('nada.db'), /no es válido/);
      await assert.rejects(atlas.backups.restore(made.id.replace('manual', 'auto')), /ya no está/);
    });

    test('respaldos: solo se borran solos los automáticos', async () => {
      const { atlas } = await setup();
      await atlas.settings.set({ backupKeep: 2 });
      for (const kind of ['manual', 'auto', 'auto', 'auto']) await atlas.backups.create(kind);
      assert.deepEqual((await atlas.backups.list()).map((b) => b.kind), ['auto', 'auto', 'manual']);
    });

    test('un respaldo que no se puede leer sale en la lista con su motivo y no se restaura', async () => {
      const atlas = await impl.withUnreadableBackup();
      const list = await atlas.backups.list();
      const bad = list.filter((b) => b.problem);
      assert.ok(bad.length > 0 && bad.length < list.length);
      for (const b of list) {
        assertFields(b, 'backup');
        assert.equal(b.summary === null, b.problem !== null);
      }
      const before = await atlas.worlds.list();
      for (const b of bad) await assert.rejects(atlas.backups.restore(b.id));
      assert.deepEqual(await atlas.worlds.list(), before);
      assert.equal((await atlas.backups.list()).length, list.length, 'ni siquiera hace la copia de antes');
    });

    test('si falta la carpeta de respaldos lo dice, no crea otra vacía, y se arregla al elegir una', async () => {
      const { atlas, other, untouched } = await impl.withoutBackupFolder();
      const status = await atlas.backups.status();
      assert.deepEqual([status.folderMissing, status.lastResult], [true, 'error']);
      assert.match(status.lastError, /No se encuentra la carpeta/);
      assert.ok(status.lastBackupAt, 'sigue diciendo cuándo fue el último');
      assert.deepEqual(await atlas.backups.list(), []);
      await assert.rejects(atlas.backups.create(), /No se encuentra la carpeta/);
      assert.ok(untouched());

      await atlas.settings.set({ backupFolder: other });
      assert.ok(!('folderMissing' in (await atlas.backups.status())));
      const made = await atlas.backups.create();
      assert.deepEqual(await atlas.backups.list(), [made]);
      assert.equal((await atlas.backups.status()).lastResult, 'ok');
    });
  });
}

function tmpRoot() {
  const root = mkdtempSync(join(tmpdir(), 'atlas-contrato-'));
  roots.push(root);
  return root;
}
