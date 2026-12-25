// Mapas reales de mentira para las pruebas de la sincronización: chicos, pero con un índice de verdad.

import { BIOMES } from '../real-map/biomes.mjs';
import { encodeIndex } from '../real-map/store.mjs';

export const MAP_A = 'aaaaaaaa-0000-4000-8000-000000000001';
export const MAP_B = 'bbbbbbbb-0000-4000-8000-000000000002';

/** Los archivos de un mapa: el 0 es el índice. Cada uno de datos trae dos cuadros. */
export function sampleMap(id, parts = 3, partBytes = 3000) {
  const half = partBytes / 2;
  const near = Array.from({ length: parts * 2 }, (_, i) => [i, 0, 1 + (i >> 1), (i % 2) * half, half]);
  const dims = { overworld: { x0: 0, z0: 0, x1: 512 * parts * 2, z1: 512, chunks: 10, near, far: [] } };
  const index = { format: 1, id, name: 'Copia de prueba', seed: '4242', gameVersion: '26.60', readAt: '2026-12-24T10:00:00.000Z', custom: true, surfaces: ['', 'grass'], biomes: BIOMES.slice(0, 3), dims };
  const data = Array.from({ length: parts }, (_, p) => Uint8Array.from({ length: partBytes }, (_v, i) => (i * 31 + p * 7) & 0xff));
  return { id, index, files: [encodeIndex(index), ...data], reference: { id, name: index.name, readAt: index.readAt, parts, sizeBytes: parts * partBytes } };
}

/** Guarda un mapa completo en un almacén. @param {import('../real-map/store.mjs').RealMapStore} store */
export async function putMap(store, map) {
  for (const [n, bytes] of map.files.entries()) await store.write(map.id, n, bytes);
}
