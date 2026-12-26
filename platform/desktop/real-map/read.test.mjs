import assert from 'node:assert/strict';
import { closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { crc32, deflateRawSync } from 'node:zlib';
import { cleanIndex, createMemoryStore, encodeIndex, inflateTile, readMapIndex, readMapTile, decodeNear, SURFACES } from '../../../core/real-map/index.mjs';
import { biomes3d, chunkKey, levelDat, log, manifest, playerNbt, subChunk, table } from '../../../core/real-map/world.test-helper.mjs';
import { checkWorldCopy, readWorldCopy, readWorldPlayer } from './read.mjs';
import { unpackWorld } from './zip.mjs';

const root = mkdtempSync(join(tmpdir(), 'atlas-mapa-real-'));
after(() => rmSync(root, { recursive: true, force: true }));
let made = 0;
const newDir = () => {
  const dir = join(root, String(++made));
  mkdirSync(dir);
  return dir;
};
const ID = '5a3c1d10-0000-4000-8000-000000000001';

const chunk = (x, z, block, sequence, y = 4) => [
  { key: chunkKey(x, z, 43), value: biomes3d(() => 14), sequence },
  { key: chunkKey(x, z, 47, y), value: subChunk((_x, h) => (h === 0 ? block : 'air'), { y }), sequence },
];

/** Los archivos de un mundo chico: dos tablas y un registro con lo último que se guardó. */
function worldFiles(info = {}) {
  const first = [];
  for (let x = 0; x < 40; x++) for (let z = 0; z < 2; z++) first.push(...chunk(x, z, 'stone', 1));
  const second = chunk(0, 0, 'gold_block', 5);
  const compress = (b) => deflateRawSync(b);
  return {
    'level.dat': levelDat(info),
    'levelname.txt': new TextEncoder().encode('Isla\n'),
    'db/000005.ldb': table(first, { perBlock: 20, compress, type: 4 }),
    'db/000007.ldb': table(second, { compress, type: 4 }),
    'db/000009.log': log([{ key: chunkKey(1, 0, 47, 5), value: subChunk((_x, h) => (h === 0 ? 'diamond_block' : 'air'), { y: 5 }), sequence: 9 }]),
    'db/MANIFEST-000003': manifest([{ number: 5, entries: first }, { number: 7, entries: second }], { logNumber: 9 }),
    'db/CURRENT': new TextEncoder().encode('MANIFEST-000003\n'),
  };
}

function writeWorld(files, folder = newDir()) {
  mkdirSync(join(folder, 'db'), { recursive: true });
  for (const [name, bytes] of Object.entries(files)) writeFileSync(join(folder, name), bytes);
  return folder;
}

/** Un zip sencillo. `lie` cambia lo que dice que mide un archivo. */
function zip(files, { stored = false, lie = {} } = {}) {
  const parts = [];
  const directory = [];
  let offset = 0;
  for (const [name, bytes] of Object.entries(files)) {
    const data = stored ? Buffer.from(bytes) : deflateRawSync(bytes);
    const path = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(stored ? 0 : 8, 8);
    local.writeUInt16LE(path.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(stored ? 0 : 8, 10);
    entry.writeUInt32LE(crc32(bytes), 16);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt32LE(lie[name] ?? bytes.length, 24);
    entry.writeUInt16LE(path.length, 28);
    entry.writeUInt32LE(offset, 42);
    parts.push(local, path, data);
    directory.push(entry, path);
    offset += 30 + path.length + data.length;
  }
  const list = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(list.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, list, end]);
}

const writeZip = (bytes, name = 'Mi mapa.mcworld') => {
  const path = join(newDir(), name);
  writeFileSync(path, bytes);
  return path;
};

async function read(path, options = {}) {
  const store = createMemoryStore();
  const steps = [];
  const tempDir = newDir();
  const result = await readWorldCopy({
    path, id: ID, tempDir, threads: 2, now: () => new Date('2026-12-24T10:00:00Z'),
    writeFile: (n, bytes) => store.write(ID, n, bytes), onProgress: (p) => void steps.push(p), ...options,
  });
  await store.write(ID, 0, encodeIndex(result.index));
  return { ...result, store, steps, tempDir };
}

/** Qué superficie y a qué altura hay en un bloque. */
async function blockAt({ store, index }, x, z) {
  const bytes = await readMapTile(store, index, { dim: 'overworld', level: 'near', tx: Math.floor(x / 512), tz: Math.floor(z / 512) });
  const tile = decodeNear(await inflateTile(/** @type {Uint8Array} */ (bytes), 'near'));
  const [i, k] = [((x % 512) + 512) % 512, ((z % 512) + 512) % 512];
  return [index.surfaces[tile.surface[k * 512 + i]], tile.heights[(k + 1) * 513 + i + 1]];
}

test('lee una carpeta con varios hilos: lo más nuevo gana, también lo que solo está en el registro', async () => {
  const folder = writeWorld(worldFiles());
  const before = readdirSync(folder, { recursive: true }).sort();
  const map = await read(folder);
  assert.deepEqual(cleanIndex(map.index), map.index);
  assert.ok(await readMapIndex(map.store, ID));
  assert.equal(map.index.name, 'Isla');
  assert.equal(map.index.seed, '1234');
  assert.equal(map.index.gameVersion, '1.21.60');
  assert.equal(map.index.custom, true);
  assert.equal(map.index.dims.overworld?.chunks, 80);
  assert.deepEqual(await blockAt(map, 5, 5), ['gold', 64]);
  assert.deepEqual(await blockAt(map, 20, 5), ['diamond', 80]);
  assert.deepEqual(await blockAt(map, 600, 20), ['stone', 64]);
  assert.deepEqual(readdirSync(folder, { recursive: true }).sort(), before, 'no deja nada en la carpeta de la copia');
  assert.deepEqual(map.steps[0], { step: 'reading', done: 0 });
  assert.equal(map.steps.at(-1)?.step, 'saving');
});

test('sin MANIFEST, o con uno que no cuadra, lee todas las tablas', async () => {
  const { 'db/MANIFEST-000003': _manifest, ...files } = worldFiles();
  assert.deepEqual(await blockAt(await read(writeWorld(files)), 5, 5), ['gold', 64]);
  const { 'db/000007.ldb': _table, ...missing } = worldFiles();
  assert.deepEqual(await blockAt(await read(writeWorld(missing)), 5, 5), ['stone', 64], 'una tabla que ya no está');
});

test('abre un .mcworld, con o sin una carpeta adentro, y no deja nada en la carpeta temporal', async () => {
  const files = worldFiles();
  const inside = Object.fromEntries(Object.entries(files).map(([name, bytes]) => [`Mi mundo/${name}`, bytes]));
  for (const bytes of [zip(files), zip(files, { stored: true }), zip({ 'leeme.txt': Buffer.from('hola'), ...inside })]) {
    const map = await read(writeZip(bytes));
    assert.equal(map.index.name, 'Isla');
    assert.deepEqual(await blockAt(map, 5, 5), ['gold', 64]);
    assert.equal(map.steps[0].step, 'unpacking');
    assert.deepEqual(readdirSync(map.tempDir), []);
  }
});

test('de un zip solo salen los archivos del mundo, y nunca más de lo que dijo que traía', async () => {
  const files = worldFiles();
  const folder = newDir();
  await unpackWorld(writeZip(zip({ ...files, '../fuera.txt': Buffer.from('no'), 'db/../../fuera.ldb': Buffer.from('no'), 'behavior_packs/x.js': Buffer.from('no') })), folder);
  assert.deepEqual(readdirSync(folder, { recursive: true }).map((f) => String(f).replaceAll('\\', '/')).sort(), ['db', ...Object.keys(files)].sort());
  assert.equal(existsSync(join(folder, '..', 'fuera.txt')), false);
  assert.deepEqual(readFileSync(join(folder, 'level.dat')), Buffer.from(files['level.dat']));
  await assert.rejects(unpackWorld(writeZip(zip(files, { lie: { 'db/000005.ldb': 10 } })), newDir()), /dañado/);
  await assert.rejects(unpackWorld(writeZip(zip({ 'hola.txt': Buffer.from('x') })), newDir()), /no es una copia/);
  await assert.rejects(unpackWorld(writeZip(Buffer.from('esto no es un zip, solo texto')), newDir()), /no es una copia/);
});

test('acepta la carpeta que tiene un solo mundo adentro, y explica las demás', async () => {
  const parent = newDir();
  writeWorld(worldFiles(), join(parent, 'uno'));
  assert.equal((await read(parent)).index.name, 'Isla');
  writeWorld(worldFiles(), join(parent, 'dos'));
  await assert.rejects(read(parent), /varios mundos/);
  await assert.rejects(read(newDir()), /no es de un mundo/);
});

test('un mundo sin chunks o de una versión muy vieja lo dice', async () => {
  const entries = [{ key: new TextEncoder().encode('~local_player'), value: new Uint8Array(3), sequence: 1 }];
  const files = (list) => ({ 'level.dat': levelDat(), 'db/000005.ldb': table(list), 'db/CURRENT': Buffer.from('MANIFEST-000003'), 'db/MANIFEST-000003': manifest([{ number: 5, entries: list }]) });
  await assert.rejects(read(writeWorld(files(entries))), /no tiene nada/);
  const old = [{ key: chunkKey(0, 0, 47, 4), value: new Uint8Array(6145), sequence: 1 }];
  await assert.rejects(read(writeWorld(files(old))), /versión muy vieja/);
});

test('una tabla dañada se dice con palabras simples', async () => {
  const files = worldFiles();
  const broken = Buffer.from(files['db/000005.ldb']);
  broken.fill(0xff, 0, 60);
  await assert.rejects(read(writeWorld({ ...files, 'db/000005.ldb': broken })), /dañada o incompleta/);
});

test('cancelar detiene la lectura', async () => {
  const folder = writeWorld(worldFiles());
  const stop = new AbortController();
  const reading = read(folder, { signal: stop.signal, onProgress: () => stop.abort() });
  await assert.rejects(reading, /Se canceló/);
  await assert.rejects(read(folder, { signal: AbortSignal.abort() }), /Se canceló/);
  // Los hilos ya soltaron los archivos: en Windows no se podrían borrar.
  closeSync(openSync(join(folder, 'db', '000005.ldb'), 'r+'));
  rmSync(folder, { recursive: true });
});

test('checkWorldCopy dice si la superficie no sale de la semilla', async () => {
  assert.equal(await checkWorldCopy(writeWorld(worldFiles())), true);
  assert.equal(await checkWorldCopy(writeWorld({ ...worldFiles(), 'level.dat': new Uint8Array(3) })), null);
});

test('readWorldPlayer: lo último que se guardó, sin tocar la carpeta del mundo', async () => {
  const key = new TextEncoder().encode('~local_player');
  const at = (x, sequence) => ({ key, value: playerNbt({ pos: [x, 65.62, -8.5] }), sequence });
  const files = worldFiles();
  // Otra llave que empieza igual no es la del jugador.
  const other = { key: new TextEncoder().encode('~local_player2'), value: new Uint8Array(3), sequence: 12 };
  const folder = writeWorld({ ...files, 'db/000009.log': log([at(1.5, 10), at(300.5, 11), other]) });
  const before = readdirSync(folder, { recursive: true }).sort();
  const { savedAt, ...place } = await readWorldPlayer(folder);
  assert.deepEqual(place, { dim: 'overworld', x: 300, y: 64, z: -9, bed: null });
  assert.ok(!Number.isNaN(Date.parse(savedAt)));
  assert.deepEqual(readdirSync(folder, { recursive: true }).sort(), before);

  assert.equal(await readWorldPlayer(writeWorld(files)), null, 'el juego todavía no guarda a nadie');
  assert.equal(await readWorldPlayer(join(folder, 'nada')), null, 'el mundo ya no está ahí');
  const broken = writeWorld({ ...files, 'db/000009.log': log([{ key, value: new Uint8Array(5), sequence: 10 }]) });
  await assert.rejects(readWorldPlayer(broken), /No se entendió dónde te quedaste/);
  const inTable = [at(1.5, 1)];
  const damaged = Buffer.from(table(inTable)).fill(0xff, 0, 20);
  await assert.rejects(readWorldPlayer(writeWorld({ ...files, 'db/000005.ldb': damaged, 'db/MANIFEST-000003': manifest([{ number: 5, entries: inTable }], { logNumber: 9 }) })), /No se pudo leer este mundo/);
});
