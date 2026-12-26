import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sampleRealMap } from '../api/mock-real-map.mjs';
import { FAR_BLOCKS, NEAR_BLOCKS, createPainter, decodeNear, inflateTile, shrink } from '../../../core/real-map/index.mjs';
import {
  NO_HEIGHT, REAL_SCALES, blockBiome, blockHeight, createRealMapService, fillHoles, hasHoles, levelOf, pasteTile, pickRealScale, realCorners, realDrawList, realIsAt, realTileKey,
  realTileRect, realTilesIn, realTilesToAsk, spanOf,
} from './real-tiles.mjs';

const { index, tiles } = await sampleRealMap();
const names = { id: index.id, surfaces: index.surfaces, biomes: index.biomes };
const bytesOf = (level, tx, tz) => tiles.get(`overworld|${level}|${tx}|${tz}`);

/** Un mapa con cuadros sueltos: `near` y `far`, listas de [tx, tz]. */
const mapOf = (near, far, dim = 'overworld') => {
  const areas = (list) => list.map(([tx, tz], i) => [tx, tz, 1, i, 1]);
  return { index: { id: 'mapa', dims: { [dim]: { x0: -512, z0: 0, x1: 1024, z1: 512, chunks: 9, near: areas(near), far: areas(far) } } }, dim };
};
const names2 = (list) => list.map(({ tx, tz }) => `${tx},${tz}`);

test('de cerca, una celda por bloque; al alejarse, la escala más fina que se distingue', () => {
  const at = (bpp) => pickRealScale(bpp);
  assert.deepEqual([0.05, 0.5, 1].map(at), [1, 1, 1]);
  assert.deepEqual([1.5, 2, 3, 4].map(at), [2, 2, 4, 4]);
  assert.deepEqual([5, 16, 40, 64, 200].map(at), [16, 16, 64, 64, 256]);
  assert.equal(at(5000), 256, 'más lejos no hay otra');
  assert.equal(at(2 * 1.0000001), 2, 'el redondeo de la rueda no salta a la escala que sigue');
  const seen = (bpp, width, height) => ({ x0: 0, z0: 0, x1: width * bpp, z1: height * bpp });
  assert.equal(pickRealScale(8, seen(8, 375, 690)), 4, 'en una pantalla chica, los de cerca alcanzan para más');
  assert.equal(pickRealScale(9, seen(9, 375, 690)), 16);
  assert.equal(pickRealScale(8, seen(8, 2800, 1360)), 16, 'en una grande serían cientos');
  for (const s of REAL_SCALES) assert.equal(levelOf(s), s <= 4 ? 'near' : 'far');
  assert.deepEqual([spanOf('near'), spanOf('far')], [NEAR_BLOCKS, FAR_BLOCKS]);
  assert.deepEqual(realTileRect('near', -1, 2), { x0: -512, z0: 1024, x1: 0, z1: 1536 });
});

test('solo cuenta los cuadros guardados que toca el área, del centro hacia afuera', () => {
  const real = mapOf([[-1, 0], [0, 0], [1, 0], [5, 5]], [[-1, 0], [0, 0]]);
  assert.deepEqual(names2(realTilesIn(real, 'near', { x0: -10, z0: 10, x1: 500, z1: 20 })), ['0,0', '-1,0']);
  assert.deepEqual(names2(realTilesIn(real, 'near', { x0: 0, z0: 0, x1: 512, z1: 512 })), ['0,0'], 'la orilla del vecino no cuenta');
  assert.deepEqual(names2(realTilesIn(real, 'far', { x0: -1, z0: 0, x1: 1, z1: 1 })), ['-1,0', '0,0']);
  assert.deepEqual(realTilesIn({ ...real, dim: 'end' }, 'near', { x0: -1e6, z0: -1e6, x1: 1e6, z1: 1e6 }), [], 'esa dimensión no la trae');
  assert.equal(realIsAt(real, { x: 2400, z: 2600 }), false);
  assert.equal(realIsAt(real, { x: 2600, z: 2600 }), true);
});

test('centrar en el mapa muestra sus dos orillas', () => {
  assert.deepEqual(realCorners(mapOf([], [])), [{ x: -512, z: 0 }, { x: 1023, z: 511 }]);
});

test('primero pide el mapa de lejos, luego lo que se ve y al final la orilla', () => {
  const real = mapOf([[-1, 0], [0, 0], [1, 0], [3, 0]], [[-1, 0], [0, 0]]);
  const rect = { x0: 10, z0: 10, x1: 500, z1: 300 };
  const asked = realTilesToAsk(real, 2, rect).sort((a, b) => a.priority - b.priority);
  assert.deepEqual(asked.map((q) => [q.scale, q.tx, q.tz]), [[16, 0, 0], [2, 0, 0], [2, -1, 0], [2, 1, 0]]);
  assert.ok(asked[2].priority >= 1000, 'la orilla, cuando ya no hay nada más');
  assert.deepEqual(realTilesToAsk(real, 2, rect, 100).map((q) => q.scale), [16, 2], 'si no cabe, la orilla no se pide');
  // De lejos no hay relevo que pedir.
  assert.deepEqual(realTilesToAsk(real, 40, rect).map((q) => [q.scale, q.tx]), [[64, 0], [64, -1]]);
});

test('lo que falta se cubre con otra escala, sin huecos', () => {
  const real = mapOf([[0, 0], [1, 0]], [[0, 0]]);
  const rect = { x0: 0, z0: 0, x1: 1024, z1: 512 };
  const key = (scale, tx, tz) => realTileKey(real, scale, tx, tz);
  const drawn = (bpp, keys) => realDrawList(real, bpp, rect, (k) => keys.includes(k)).draw.map((d) => d.key);
  assert.deepEqual(realDrawList(real, 1, rect, () => false), { keys: [key(1, 0, 0), key(1, 1, 0)], draw: [] });
  // El de lejos va debajo; encima, la escala que haya de cada cuadro (la más parecida primero).
  assert.deepEqual(drawn(2, [key(16, 0, 0), key(1, 0, 0), key(4, 0, 0), key(4, 1, 0)]), [key(16, 0, 0), key(1, 0, 0), key(4, 1, 0)]);
  // Con todo, solo lo de esta escala.
  assert.deepEqual(drawn(2, [key(16, 0, 0), key(2, 0, 0), key(2, 1, 0), key(1, 0, 0)]), [key(2, 0, 0), key(2, 1, 0)]);
  // Al alejarse, los de cerca se ven mientras llega el de lejos.
  assert.deepEqual(drawn(16, [key(4, 1, 0), key(2, 0, 0)]).sort(), [key(4, 1, 0), key(2, 0, 0)].sort());
  assert.deepEqual(drawn(16, [key(4, 1, 0), key(64, 0, 0)]), [key(64, 0, 0), key(4, 1, 0)]);
});

test('el worker pinta un cuadro a cada escala, igual que el pintor', async () => {
  const service = createRealMapService();
  assert.ok(service.has('realTile') && !service.has('tile') && !service.has('toString'));
  const full = createPainter(names)(decodeNear(await inflateTile(bytesOf('near', 2, 1), 'near')));
  for (const scale of [1, 2, 4]) {
    const { result, transfer } = await service.handle('realTile', { map: names, dim: 'overworld', scale, tx: 2, tz: 1, bytes: bytesOf('near', 2, 1) });
    assert.deepEqual([result.width, result.height], [512 / scale, 512 / scale]);
    assert.deepEqual(result.pixels, scale === 1 ? full : shrink(full, { width: 512, size: 512, factor: scale }), `a ${scale}`);
    // Lo que se manda se vacía aquí: el que guarda el worker no puede ser el mismo.
    structuredClone(result.pixels, { transfer });
  }
  const far = await inflateTile(bytesOf('far', 0, 0), 'far');
  for (const scale of [16, 64, 256]) {
    const { result } = await service.handle('realTile', { map: names, dim: 'overworld', scale, tx: 0, tz: 0, bytes: bytesOf('far', 0, 0) });
    assert.equal(result.width, 512 / (scale / 16));
    if (scale === 16) assert.deepEqual([...result.pixels.subarray(0, 4000)], [...far.subarray(0, 4000)]);
  }
});

test('un cuadro que no se puede abrir da error y se puede volver a pedir', async () => {
  const service = createRealMapService();
  const args = { map: names, dim: 'overworld', scale: 4, tx: 0, tz: 0 };
  await assert.rejects(service.handle('realTile', { ...args, bytes: new Uint8Array([1, 2, 3]) }));
  const { result } = await service.handle('realTile', { ...args, bytes: bytesOf('near', 0, 0) });
  assert.equal(result.width, 128);
});

test('la altura de cada bloque, también con coordenadas negativas', async () => {
  const { result } = await createRealMapService().handle('realGround', { bytes: bytesOf('near', 1, 2) });
  const { surface, heights } = decodeNear(await inflateTile(bytesOf('near', 1, 2), 'near'));
  const [x, z] = [17, 300];
  assert.ok(surface[z * 512 + x]);
  assert.equal(blockHeight(result.heights, 512 + x, 1024 + z), heights[(z + 1) * 513 + x + 1]);

  const sparse = new Int16Array(512 * 512).fill(NO_HEIGHT);
  sparse[511 * 512 + 510] = 73; // el bloque -2, -1 de su cuadro
  assert.equal(blockHeight(sparse, -2, -1), 73);
  assert.equal(blockHeight(sparse, -1, -1), null, 'ahí no hay nada');
});

test('el bioma que guardó el juego en un bloque, también con coordenadas negativas', async () => {
  const { result } = await createRealMapService().handle('realGround', { bytes: bytesOf('near', 1, 2) });
  const { biomes } = decodeNear(await inflateTile(bytesOf('near', 1, 2), 'near'));
  assert.equal(blockBiome(result.biomes, 512 + 17, 1024 + 300), biomes[75 * 128 + 4]);
  const few = new Uint8Array(128 * 128);
  few[127 * 128 + 126] = 9; // los bloques de -8 a -5 en X y de -4 a -1 en Z
  assert.deepEqual([[-8, -4], [-5, -1], [-4, -1], [-9, -1]].map(([x, z]) => blockBiome(few, x, z)), [9, 9, 0, 0]);
});

test('un cuadro pegado en una imagen se recorta y no tapa con lo transparente', () => {
  // Cuadro de cerca a escala 256: 2 × 2 celdas de colores; la última, vacía.
  const tile = Uint8ClampedArray.from([1, 1, 1, 255, 2, 2, 2, 255, 3, 3, 3, 255, 0, 0, 0, 0]);
  const area = { x0: -256, z0: -256, width: 3, height: 3, scale: 256 };
  const out = new Uint8ClampedArray(3 * 3 * 4).fill(9);
  pasteTile(out, area, { level: 'near', tx: 0, tz: 0 }, tile, 2);
  pasteTile(out, area, { level: 'near', tx: -1, tz: -1 }, tile, 2); // solo cabe su esquina, que está vacía
  pasteTile(out, area, { level: 'near', tx: 9, tz: 9 }, tile, 2); // no toca
  const red = [...out].filter((_, i) => i % 4 === 0);
  assert.deepEqual(red, [9, 9, 9, 9, 1, 2, 9, 3, 9]);
});

test('los huecos se llenan con lo de abajo, aunque tenga las celdas más grandes', () => {
  const image = (values) => Uint8ClampedArray.from(values.flatMap((v) => (v ? [v, v, v, 255] : [0, 0, 0, 0])));
  const reds = (pixels) => [...pixels].filter((_, i) => i % 4 === 0);
  const pixels = image([5, 0, 0, 0, 5, 0]);
  const area = { x0: -4, z0: 12, width: 3, height: 2, scale: 4 };
  assert.equal(hasHoles(pixels), true);
  // Celdas de 16 bloques: x cambia en 0 y z en 16.
  fillHoles(pixels, area, image([1, 2, 3, 4]), { x0: -16, z0: 0, width: 2, height: 2, scale: 16 });
  assert.deepEqual(reds(pixels), [5, 2, 2, 3, 5, 4]);
  assert.equal(hasHoles(pixels), false);
  const same = image([0, 6]);
  fillHoles(same, { ...area, width: 2, height: 1 }, image([7, 8]), { ...area, width: 2, height: 1 });
  assert.deepEqual(reds(same), [7, 6]);
});

test('una imagen fija junta varios cuadros sin costura', async () => {
  const service = createRealMapService();
  const real = { index, dim: 'overworld' };
  const area = { x0: 512 - 40, z0: 512 - 24, width: 20, height: 12, scale: 4 };
  const rect = { x0: area.x0, z0: area.z0, x1: area.x0 + 80, z1: area.z0 + 48 };
  const list = realTilesIn(real, 'near', rect);
  assert.equal(list.length, 4);
  const { result } = await service.handle('realImage', { map: names, dim: 'overworld', area, tiles: list.map(({ tx, tz }) => ({ level: 'near', tx, tz, bytes: bytesOf('near', tx, tz) })) });
  assert.equal(hasHoles(result.pixels), false);
  // La celda de la esquina de cada cuadro es la de su propia imagen.
  const one = (await service.handle('realTile', { map: names, dim: 'overworld', scale: 4, tx: 1, tz: 1, bytes: bytesOf('near', 1, 1) })).result.pixels;
  const at = (6 * 20 + 10) * 4;
  assert.deepEqual([...result.pixels.subarray(at, at + 4)], [...one.subarray(0, 4)]);
});

