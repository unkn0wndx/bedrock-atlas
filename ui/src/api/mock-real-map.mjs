// Un mapa real inventado, para la API en memoria: una isla con un pueblo, un río y un camino.
// Usa el mismo formato que los de verdad (core/real-map/format.mjs).

import { BIOMES, FAR_PIXELS, FAR_SCALE, NEAR_BLOCKS, REAL_MAP_FORMAT, SURFACES, createPainter, encodeNear, shrink } from '../../../core/real-map/index.mjs';

const N = NEAR_BLOCKS;
/** Cuadros por lado, desde el origen. */
const SIDE = 4;
const place = (name) => SURFACES.indexOf(name);

async function deflate(bytes) {
  const stream = new Blob([/** @type {any} */ (bytes)]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Qué hay en un bloque: [superficie, altura]. */
function blockAt(x, z) {
  const mid = (SIDE * N) / 2;
  const far = Math.hypot(x - mid, z - mid) / mid + Math.sin(x / 70) * 0.05 + Math.cos(z / 90) * 0.06;
  const ground = Math.round(62 + (0.8 - far) * 60 + Math.sin(x / 23) * 3 + Math.cos(z / 31) * 3);
  const river = Math.abs(x - mid - Math.sin(z / 120) * 90) < 9;
  if (ground < 62) return [`water:${[1, 2, 3, 4, 6, 8, 11, 15, 22].find((d) => d >= 62 - ground) ?? 22}`, 62];
  if (river && ground < 100) return ['water:3', 62];
  const inTown = Math.abs(x - mid - 170) < 90 && Math.abs(z - mid) < 90;
  if (inTown) {
    const [bx, bz] = [(x + 7) % 30, (z + 7) % 30];
    if (bx > 6 && bx < 20 && bz > 6 && bz < 18) return [(x + z) % 5 ? 'dark_oak' : 'spruce', 78 + Math.min(bz - 6, 18 - bz)];
    return [bx < 4 || bz < 4 ? 'path' : 'grass', 70];
  }
  if (ground < 65) return ['sand', ground];
  if (ground > 98) return ['snow', ground];
  if (ground > 90) return ['stone', ground];
  return (x * 7 + z * 13) % 11 < 3 && Math.sin(x / 40) + Math.cos(z / 37) > 0.4 ? ['leaves', ground + 5] : ['grass', ground];
}

/** @type {Promise<{ index: any, tiles: Map<string, Uint8Array> }>|null} */
let sample = null;

/** @returns {Promise<{ index: import('../../../core/api/contract.mjs').RealMapIndex, tiles: Map<string, Uint8Array> }>}  tiles: por «dim|nivel|tx|tz» */
export function sampleRealMap() {
  sample ??= build();
  return sample;
}

async function build() {
  const paint = createPainter({ surfaces: [...SURFACES], biomes: [...BIOMES] });
  const tiles = new Map();
  const near = [];
  const far = new Uint8Array(FAR_PIXELS * FAR_PIXELS * 4);
  const mini = N / FAR_SCALE;
  let offset = 0;
  const put = async (level, tx, tz, bytes) => {
    const packed = await deflate(bytes);
    tiles.set(`overworld|${level}|${tx}|${tz}`, packed);
    const area = [tx, tz, 1, offset, packed.length];
    offset += packed.length;
    return area;
  };
  for (let tz = 0; tz < SIDE; tz++) {
    for (let tx = 0; tx < SIDE; tx++) {
      const surface = new Uint8Array(N * N);
      const heights = new Int16Array((N + 1) * (N + 1));
      for (let z = 0; z <= N; z++) {
        for (let x = 0; x <= N; x++) {
          const [name, y] = blockAt(tx * N + x - 1, tz * N + z - 1);
          heights[z * (N + 1) + x] = y;
          if (x && z) surface[(z - 1) * N + x - 1] = place(name);
        }
      }
      const tile = { surface, heights, biomes: new Uint8Array((N / 4) ** 2).fill(BIOMES.indexOf('forest')) };
      const small = shrink(paint(tile), { width: N, size: N, factor: FAR_SCALE });
      for (let row = 0; row < mini; row++) far.set(small.subarray(row * mini * 4, (row + 1) * mini * 4), ((tz * mini + row) * FAR_PIXELS + tx * mini) * 4);
      near.push(await put('near', tx, tz, encodeNear(tile)));
    }
  }
  const dim = { x0: 0, z0: 0, x1: SIDE * N, z1: SIDE * N, chunks: ((SIDE * N) / 16) ** 2, near, far: [await put('far', 0, 0, far)] };
  const index = {
    format: REAL_MAP_FORMAT, id: '5a3c1d10-0000-4000-8000-000000000001', name: 'Isla de prueba', seed: '27594263', gameVersion: '26.60',
    readAt: '2026-12-20T18:00:00.000Z', custom: true, surfaces: [...SURFACES], biomes: [...BIOMES], dims: { overworld: dim },
  };
  return { index: /** @type {any} */ (index), tiles };
}
