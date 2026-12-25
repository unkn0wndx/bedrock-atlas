import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateRawSync, deflateSync, inflateRawSync, inflateSync } from 'node:zlib';
import { loadEngine } from '../../engine/index.mjs';
import {
  BIOMES, FAR_BYTES, FAR_PIXELS, MAX_PARTS, NEAR_BLOCKS, PART_MAX_BYTES, SURFACES, buildColumn, cleanIndex, cleanReference, createAssembler, createMemoryStore, createPainter,
  createReader, decodeNear, encodeIndex, encodeNear, findTile, inflateTile, infoOf, looksCustom, openTable, partsOf, readLog, readManifest, readMapIndex, readMapTile,
  referenceOf, sampleBiomes, shrink, surfaceColor, tableRange, tileColumns,
} from './index.mjs';
import { createChunkView, parseChunkKey } from './chunks.mjs';
import { SEE_THROUGH_BLOCK, WATER_BLOCK, blockKind, modernName, waterSurface } from './surfaces.mjs';
import { biomes3d, chunkKey, log, manifest, subChunk, table } from './world.test-helper.mjs';

const N = NEAR_BLOCKS;
const inflate = { raw: (b) => inflateRawSync(b), zlib: (b) => inflateSync(b) };
const bytes = (...list) => Uint8Array.from(list);
const file = (data) => ({ size: data.length, read: (offset, length) => data.slice(offset, offset + length) });
const source = (entries, options) => {
  const opened = openTable(file(table(entries, options)), inflate);
  return { .../** @type {any} */ (tableRange(opened)), open: () => opened };
};
function all(reader, prefix) {
  const out = [];
  for (const e of reader.entries(prefix)) out.push([Buffer.from(e.key.subarray(0, e.length)).toString('hex'), Buffer.from(e.value).toString()]);
  return out;
}
const say = (s) => new TextEncoder().encode(s);

// ---------------------------------------------------------------- LevelDB

test('de cada llave sale una vez el valor más nuevo, esté en la tabla que esté', () => {
  const old = source([1, 2, 3, 4].map((k) => ({ key: bytes(7, k), value: say(`viejo ${k}`), sequence: k })));
  const recent = source([{ key: bytes(7, 2), value: say('nuevo 2'), sequence: 20 }, { key: bytes(7, 3), sequence: 21 }, { key: bytes(8, 1), value: say('otro'), sequence: 22 }]);
  const written = readLog(log([{ key: bytes(7, 4), value: say('registro 4'), sequence: 30 }, { key: bytes(7, 5), value: say('registro 5'), sequence: 31 }]));
  for (const tables of [[old, recent], [recent, old]]) {
    assert.deepEqual(all(createReader(tables, written), bytes(7)), [['0701', 'viejo 1'], ['0702', 'nuevo 2'], ['0704', 'registro 4'], ['0705', 'registro 5']], 'la 3 se borró después');
    assert.deepEqual(all(createReader(tables, written), bytes(8)), [['0801', 'otro']]);
    assert.deepEqual(all(createReader(tables, written), bytes(9)), []);
  }
});

test('lee las dos compresiones del juego y las tablas sin comprimir', () => {
  const entries = Array.from({ length: 50 }, (_, i) => ({ key: bytes(1, i), value: say(`valor ${i}`), sequence: i + 1 }));
  for (const [type, compress] of /** @type {const} */ ([[0, (b) => b], [2, deflateSync], [4, deflateRawSync]])) {
    const found = all(createReader([source(entries, { type, compress })], []), bytes(1));
    assert.equal(found.length, 50, `tipo ${type}`);
    assert.equal(found[49][1], 'valor 49');
  }
  assert.throws(() => source(entries, { type: 1 }), /dañada/, 'snappy no es del juego');
  assert.throws(() => openTable(file(new Uint8Array(100)), inflate), /dañada/);
});

test('el MANIFEST dice qué tablas siguen vigentes, y un registro largo ocupa varios bloques', () => {
  const entry = (k) => [{ key: bytes(k), value: say('x'), sequence: 1 }];
  const read = readManifest(manifest([{ number: 5, entries: entry(1) }, { number: 8, entries: [...entry(2), ...entry(9)] }], { logNumber: 12, removed: [5] }));
  assert.equal(read.logNumber, 12);
  assert.deepEqual(read.tables.map((t) => [t.number, [...t.first], [...t.last]]), [[8, [2], [9]]]);

  const long = new Uint8Array(100_000).fill(7);
  const entries = readLog(log([{ key: bytes(1), value: long, sequence: 1 }, { key: bytes(2), value: say('fin'), sequence: 2 }]));
  assert.deepEqual(entries.map((e) => e.value.length), [100_000, 3]);
});

test('un registro cortado a la mitad deja lo que sí se escribió, también si llega como Buffer', () => {
  const whole = Buffer.from(log([{ key: bytes(1), value: say('uno'), sequence: 1 }, { key: bytes(2), value: say('dos'), sequence: 2 }]));
  assert.equal(readLog(whole).length, 2);
  assert.equal(readLog(whole.subarray(0, whole.length - 2)).length, 1);
});

// ---------------------------------------------------------------- superficies y chunks

test('lo que no tapa, el agua y los bloques de nombre viejo', () => {
  for (const name of ['air', 'short_grass', 'torch', 'oak_sapling', 'crimson_roots', 'trip_wire', 'white_tulip']) assert.equal(blockKind(name), SEE_THROUGH_BLOCK, name);
  for (const name of ['water', 'kelp', 'tube_coral_fan']) assert.equal(blockKind(name), WATER_BLOCK, name);
  const surface = (name) => SURFACES[blockKind(name)];
  for (const [name, want] of [['grass_block', 'grass'], ['dirt_with_roots', 'rooted_dirt'], ['muddy_mangrove_roots', 'mangrove_mud'], ['dead_tube_coral_block', 'dead_coral'], ['spruce_stairs', 'spruce'], ['algo_nuevo', 'other']]) {
    assert.equal(surface(name), want, name);
  }
  const old = (name, states) => modernName(name, (key) => states[key] ?? null);
  assert.equal(old('wool', { color: 'red' }), 'red_wool');
  assert.equal(old('planks', { wood_type: 'spruce' }), 'spruce_planks');
  assert.equal(old('sand', { sand_type: 'red' }), 'red_sand');
  assert.equal(old('stone', { stone_type: 'granite_smooth' }), 'granite');
  assert.equal(old('constructor', {}), 'constructor');
  assert.equal(SURFACES[waterSurface(1)], 'water:1');
  assert.equal(SURFACES[waterSurface(5)], 'water:6');
  assert.equal(SURFACES[waterSurface(Infinity)], 'water:22');
});

test('todas las superficies tienen nombre propio y caben en un byte', () => {
  assert.equal(new Set(SURFACES).size, SURFACES.length);
  assert.ok(SURFACES.length < 256);
  assert.ok(BIOMES.length < 256);
  for (const name of SURFACES.slice(1)) assert.equal(surfaceColor(name, 'plains').length, 3);
  assert.deepEqual(surfaceColor('de otra versión', 'plains'), surfaceColor('other', 'plains'));
});

test('las llaves de los chunks se distinguen de las demás', () => {
  const parse = (key) => parseChunkKey(key, key.length);
  assert.deepEqual(parse(chunkKey(-33, 12, 47, -4)), { x: -33, z: 12, dim: 'overworld', tag: 47, y: -4 });
  assert.deepEqual(parse(chunkKey(5, -7, 47, 3, 'end')), { x: 5, z: -7, dim: 'end', tag: 47, y: 3 });
  for (const name of ['BiomeData', 'scoreboard', 'Overworld', 'mobevents', 'AutonomousEntities']) assert.equal(parse(say(name)), null, name);
});

test('desde arriba se ve el bloque más alto, y el agua con su profundidad', () => {
  const view = createChunkView();
  const low = subChunk((x, y, z) => (y < 4 ? 'stone' : x < 8 ? (y < 10 ? 'water' : 'air') : y === 4 ? 'grass_block' : y === 5 && z === 0 ? 'short_grass' : 'air'), { y: 3 });
  const high = subChunk((x, y, z) => (x === 15 && z === 15 && y === 2 ? ['wool', { color: 'red' }] : 'air'), { y: 6, version: 8 });
  const read = view.read([{ y: 3, bytes: low }, { y: 6, bytes: high }], { tag: 43, bytes: biomes3d((x) => (x < 8 ? 7 : 2)) });
  assert.deepEqual(read, { columns: 256, unreadable: 0 });
  const at = (x, z) => [SURFACES[view.surface[z * 16 + x]], view.heights[z * 16 + x]];
  assert.deepEqual(at(0, 0), ['water:6', 57]);
  assert.deepEqual(at(9, 0), ['grass', 52], 'el pasto corto no tapa');
  assert.deepEqual(at(15, 15), ['red', 98]);
  assert.deepEqual([...view.biomes.slice(0, 4)].map((b) => BIOMES[b]), ['river', 'river', 'desert', 'desert']);
});

test('un pedazo dañado o de una versión muy vieja no detiene a los demás', () => {
  const view = createChunkView();
  const good = subChunk(() => 'stone', { y: 0 });
  const read = view.read([{ y: 0, bytes: good }, { y: 1, bytes: bytes(0, 1, 2) }, { y: 2, bytes: bytes(9, 1, 2, 9, 1) }, { y: 3, bytes: good.subarray(0, 12) }], { tag: 43, bytes: bytes(1, 2) });
  assert.equal(read.columns, 256);
  assert.equal(read.unreadable, 3);
});

// ---------------------------------------------------------------- cuadros

/** Una fuente con un chunk de piso plano por cada lugar. */
function flatWorld(places, { block = 'stone', biome = 1 } = {}) {
  let sequence = 1;
  return source(
    places.flatMap(([x, z, y = 4, dim = 'overworld']) => [
      { key: chunkKey(x, z, 43, null, dim), value: biomes3d(() => biome), sequence: sequence++ },
      { key: chunkKey(x, z, 47, y, dim), value: subChunk((_x, h) => (h === 0 ? block : 'air'), { y }), sequence: sequence++ },
    ]),
  );
}

test('encuentra las columnas de cuadros sin leer los bloques, y se salta lo que no es un chunk', () => {
  const others = source([{ key: say('AutonomousEntities'), value: say('x'), sequence: 1 }, { key: say('~local_player'), value: say('x'), sequence: 2 }]);
  const reader = createReader([flatWorld([[0, 0], [31, 5], [32, 0], [-1, -1], [300, 2], [-600, 0]]), others], []);
  assert.deepEqual([...tileColumns(reader)], [[-19, [-600]], [-1, [-1]], [0, [0, 31]], [1, [32]], [9, [300]]]);
});

test('arma los cuadros, con el borde del vecino para que la sombra case', () => {
  // Dos chunks a los lados de x = 512 y uno al norte de z = 0, a distinta altura; y otro en el End.
  const reader = createReader([flatWorld([[31, 0, 4], [32, 0, 5], [32, -1, 6], [34, 2, 7], [32, 0, 3, 'end']])], []);
  const { tiles, unreadable } = buildColumn(reader, 1, [32, 34], (b) => deflateSync(b));
  assert.equal(unreadable, 0);
  assert.deepEqual(tiles.map((tile) => [tile.dim, tile.tz, tile.chunks]).sort(), [['end', 0, 1], ['overworld', -1, 1], ['overworld', 0, 2]]);
  const main = tiles.find((tile) => tile.dim === 'overworld' && tile.tz === 0);
  assert.deepEqual(main?.bounds, { x0: 512, z0: 0, x1: 560, z1: 48 });
  const near = decodeNear(new Uint8Array(inflateSync(/** @type {any} */ (main).bytes)));
  const height = (x, z) => near.heights[(z + 1) * (N + 1) + x + 1];
  assert.equal(SURFACES[near.surface[0]], 'stone');
  assert.equal(near.surface[20], 0, 'donde no hay chunk, nada');
  assert.equal(height(0, 0), 80);
  assert.equal(height(-1, 0), 64, 'el vecino del oeste');
  assert.equal(height(0, -1), 96, 'el vecino del norte');
  assert.deepEqual([height(31, 40), height(35, 31)], [112, 112], 'la orilla de lo guardado no hace sombra');
  assert.equal(main?.mini.length, 32 * 32 * 4);
  assert.equal(main?.mini[3], 255);
  assert.equal(main?.mini[7], 0);
});

test('un cuadro de cerca se guarda y se lee igual, también con alturas extremas', async () => {
  const surface = Uint8Array.from({ length: N * N }, (_, i) => i % SURFACES.length);
  const heights = Int16Array.from({ length: (N + 1) ** 2 }, (_, i) => ((i * 7919) % 65536) - 32768);
  const tile = { surface, heights, biomes: new Uint8Array((N / 4) ** 2).fill(3) };
  const back = decodeNear(await inflateTile(new Uint8Array(deflateSync(encodeNear(tile))), 'near'));
  assert.deepEqual(back.surface, surface);
  assert.deepEqual(back.heights, heights);
  assert.deepEqual(back.biomes, tile.biomes);
});

test('un cuadro dañado, corto o demasiado grande no se usa', async () => {
  await assert.rejects(inflateTile(bytes(1, 2, 3), 'near'), /dañado/);
  await assert.rejects(inflateTile(new Uint8Array(deflateSync(new Uint8Array(10))), 'far'), /dañado/);
  await assert.rejects(inflateTile(new Uint8Array(deflateSync(new Uint8Array(FAR_BYTES + 1))), 'far'), /dañado/);
  assert.throws(() => decodeNear(new Uint8Array(5)), /dañado/);
});

test('pinta con luz del noroeste, sin sombra en el agua y transparente donde no hay nada', () => {
  const place = (name) => SURFACES.indexOf(name);
  const heights = new Int16Array((N + 1) ** 2).fill(64);
  const surface = new Uint8Array(N * N).fill(place('stone'));
  surface[0] = 0;
  surface[1] = place('water:22');
  surface[2] = 255;
  heights[(10 + 1) * (N + 1) + 10 + 1] = 66;
  const px = createPainter({ surfaces: [...SURFACES], biomes: [...BIOMES] })({ surface, heights, biomes: new Uint8Array((N / 4) ** 2) });
  const at = (x, z) => [...px.subarray((z * N + x) * 4, (z * N + x) * 4 + 4)];
  assert.deepEqual(at(0, 0), [0, 0, 0, 0]);
  assert.deepEqual(at(1, 0), [32, 70, 138, 255]);
  assert.deepEqual(at(2, 0), [0, 0, 0, 0], 'una superficie que no está en la lista');
  assert.ok(at(10, 10)[0] > at(100, 100)[0], 'lo alto se aclara');
  assert.ok(at(11, 10)[0] < at(100, 100)[0], 'y le hace sombra al de al lado');
});

test('al achicar se promedia solo lo que hay', () => {
  const px = new Uint8Array(4 * 4 * 4);
  px.set([100, 0, 0, 255], 0);
  px.set([200, 0, 0, 255], 4);
  assert.deepEqual([...shrink(px, { width: 4, size: 4, factor: 2 })], [150, 0, 0, 255, ...new Array(12).fill(0)]);
  assert.deepEqual([...shrink(px, { width: 4, x: 1, size: 2, factor: 2 })], [200, 0, 0, 255]);
});

// ---------------------------------------------------------------- mapa completo

const ABOUT = { id: '5a3c1d10-0000-4000-8000-000000000001', name: 'Mundo de prueba', seed: '1234', gameVersion: '26.60', readAt: '2026-12-24T10:00:00.000Z', custom: true };

async function buildMap(places) {
  const reader = createReader([flatWorld(places)], []);
  const columns = tileColumns(reader);
  const store = createMemoryStore();
  const assembler = createAssembler({ columns: columns.keys(), deflate: async (b) => deflateSync(b), writePart: (n, b) => store.write(ABOUT.id, n, b) });
  // Los hilos no entregan en orden.
  for (const [tx, xs] of [...columns].reverse()) await assembler.add(tx, buildColumn(reader, tx, xs, (b) => deflateSync(b)).tiles);
  return { store, ...(await assembler.finish(ABOUT)) };
}

test('junta las columnas en un mapa que se puede guardar, leer y dibujar de lejos', async () => {
  const { store, index, sizeBytes } = await buildMap([[0, 0], [40, 3], [-600, 0], [1, 700], [2, 2, 4, 'end']]);
  assert.deepEqual(cleanIndex(JSON.parse(JSON.stringify(index))), index, 'pasa la revisión sin cambios');
  assert.equal(await readMapIndex(store, ABOUT.id), null, 'sin el índice no está completo');
  await store.write(ABOUT.id, 0, encodeIndex(index));
  assert.deepEqual(await readMapIndex(store, ABOUT.id), index);
  assert.deepEqual(infoOf(index, sizeBytes), { ...ABOUT, parts: 1, sizeBytes, chunks: 4, bounds: { x0: -9600, z0: 0, x1: 656, z1: 11216 } });
  assert.deepEqual(referenceOf(index, sizeBytes), { id: ABOUT.id, name: ABOUT.name, readAt: ABOUT.readAt, parts: 1, sizeBytes });
  assert.deepEqual(index.dims.overworld?.near.map((a) => a.slice(0, 2)), [[-19, 0], [0, 0], [1, 0], [0, 21]]);
  assert.deepEqual(index.dims.overworld?.far.map((a) => a.slice(0, 2)), [[-2, 0], [0, 0], [0, 1]]);
  assert.equal(index.dims.end?.chunks, 1);

  const far = await inflateTile(/** @type {Uint8Array} */ (await readMapTile(store, index, { dim: 'overworld', level: 'far', tx: 0, tz: 0 })), 'far');
  const alpha = (x, z) => far[(z * FAR_PIXELS + x) * 4 + 3];
  assert.deepEqual([alpha(0, 0), alpha(1, 0), alpha(40, 3), alpha(41, 3)], [255, 0, 255, 0], 'cada píxel es un chunk');
  assert.equal(await readMapTile(store, index, { dim: 'overworld', level: 'near', tx: 5, tz: 5 }), null);
  assert.equal(findTile(index, { dim: 'nether', level: 'near', tx: 0, tz: 0 }), null);
  assert.equal(findTile(index, { dim: 'overworld', level: 'constructor', tx: 0, tz: 0 }), null);
});

test('los archivos no pasan de su tamaño, y un mundo vacío lo dice', async () => {
  const parts = [];
  const assembler = createAssembler({ columns: [0], deflate: async (b) => b.slice(0, 100), writePart: async (n, b) => void parts.push([n, b.length]) });
  const tile = (tz) => ({ dim: /** @type {const} */ ('overworld'), tx: 0, tz, chunks: 1, bounds: { x0: 0, z0: tz * N, x1: 16, z1: tz * N + 16 }, bytes: new Uint8Array(PART_MAX_BYTES / 2 - 10), mini: new Uint8ClampedArray(32 * 32 * 4) });
  await assembler.add(0, [tile(0), tile(1), tile(2)]);
  const { index } = await assembler.finish(ABOUT);
  assert.deepEqual(parts, [[1, PART_MAX_BYTES - 20], [2, PART_MAX_BYTES / 2 + 90]]);
  assert.equal(partsOf(index), 2);
  const empty = createAssembler({ columns: [], deflate: async (b) => b, writePart: async () => {} });
  await assert.rejects(empty.finish(ABOUT), /no tiene nada/);
});

test('un índice o una referencia que no cuadra se rechaza', async () => {
  const { index } = await buildMap([[0, 0]]);
  const broken = (change) => {
    const copy = structuredClone(index);
    change(/** @type {any} */ (copy));
    return () => cleanIndex(copy);
  };
  assert.throws(broken((i) => (i.id = '../../otra')), /dañado/);
  assert.throws(broken((i) => (i.dims = {})), /dañado/);
  assert.throws(broken((i) => (i.dims.overworld.near[0][2] = MAX_PARTS + 1)), /dañado/);
  assert.throws(broken((i) => (i.dims.overworld.near[0][3] = PART_MAX_BYTES)), /dañado/);
  assert.throws(broken((i) => (i.dims.overworld.x1 = 1e12)), /dañado/);
  assert.throws(broken((i) => (i.surfaces = [])), /dañado/);
  assert.throws(broken((i) => (i.format = 2)), /versión más nueva/);
  assert.throws(() => cleanIndex(null), /dañado/);
  assert.equal(cleanReference(null), null);
  assert.throws(() => cleanReference({ ...referenceOf(index, 10), parts: 0 }), /dañado/);
  assert.throws(() => cleanReference({ ...referenceOf(index, 10), id: 'x' }), /dañado/);
});

// ---------------------------------------------------------------- detección

test('distingue un mundo de su semilla de uno hecho a mano', async () => {
  const engine = await loadEngine();
  const ids = Object.fromEntries(Object.entries({ 0: 'ocean', 1: 'plains', 2: 'desert', 4: 'forest', 5: 'taiga', 7: 'river', 24: 'deep_ocean', 27: 'birch_forest', 35: 'savanna' }).map(([id, name]) => [name, Number(id)]));
  const seed = '-899768065723880815';
  const world = engine.world({ version: '1.21.60', seed });
  const natural = [];
  const flat = [];
  for (let x = 0; x < 6; x++) {
    for (let z = 0; z < 6; z++) {
      const biomeAt = (i, k) => ids[engine.biomeName('26.60', world.biomeAt(x * 160 + i, z * 160 + k, 64))] ?? 193;
      natural.push({ key: chunkKey(x * 10, z * 10, 43), value: biomes3d(biomeAt), sequence: 1 });
      flat.push({ key: chunkKey(x * 10, z * 10, 43), value: biomes3d(() => 14), sequence: 1 });
    }
  }
  world.dispose();
  const judge = (entries, about = {}) => {
    const reader = createReader([source(entries)], []);
    const samples = sampleBiomes(reader, [...tileColumns(reader).values()].flat());
    return looksCustom(engine, { seed, generator: 1, samples, ...about });
  };
  assert.equal(judge(natural), false);
  assert.equal(judge(flat), true);
  assert.equal(judge(flat.slice(0, 3)), null, 'con tan poco no se decide');
  assert.equal(judge(natural, { generator: 2 }), true, 'un mundo plano no sale de su semilla');
  assert.equal(judge(natural, { seed: null }), null);
});
