// Un mapa real chico, con la forma de los de verdad, para las pruebas de guardar, ligar y sincronizar.

import { REAL_MAP_FORMAT } from '../real-map/format.mjs';
import { encodeIndex } from '../real-map/store.mjs';

const bytes = (length, from) => Uint8Array.from({ length }, (_, i) => (from + i) % 251);

/** Los dos archivos de datos: 30 y 20 bytes. */
export const PARTS = Object.freeze([bytes(30, 1), bytes(20, 101)]);
export const SIZE = 50;

/** @returns {import('../api/contract.mjs').RealMapIndex} */
export function smallIndex(/** @type {Partial<import('../api/contract.mjs').RealMapIndex>} */ changes = {}) {
  return {
    format: REAL_MAP_FORMAT,
    id: globalThis.crypto.randomUUID(),
    name: 'Copia de prueba',
    seed: '4242',
    gameVersion: '26.60',
    readAt: '2026-12-20T18:00:00.000Z',
    custom: null,
    surfaces: ['', 'grass'],
    biomes: ['', 'plains'],
    dims: { overworld: { x0: -512, z0: 0, x1: 1024, z1: 512, chunks: 3072, near: [[-1, 0, 1, 0, 10], [0, 0, 1, 10, 20], [1, 0, 2, 0, 15]], far: [[0, 0, 2, 15, 5]] } },
    ...changes,
  };
}

/** El cuadro (-1, 0) de cerca y lo que trae. */
export const TILE = Object.freeze({ dim: 'overworld', level: 'near', tx: -1, tz: 0 });
export const TILE_BYTES = PARTS[0].slice(0, 10);

/**
 * Guarda un mapa completo en un almacén, como si ya hubiera llegado.
 * @param {import('../real-map/store.mjs').RealMapStore} store
 */
export async function saveSmallMap(store, changes = {}) {
  const index = smallIndex(changes);
  for (const [i, part] of PARTS.entries()) await store.write(index.id, i + 1, part);
  await store.write(index.id, 0, encodeIndex(index));
  return index;
}

/** Lee una «copia» sin tocar el disco: guarda los dos archivos y da el índice (la firma de readWorldCopy). */
export const readSmallCopy = (changes = {}) =>
  async function readWorldCopy({ id, now, writeFile, onProgress }) {
    onProgress({ step: 'reading', done: 0.5 });
    for (const [i, part] of PARTS.entries()) await writeFile(i + 1, part);
    onProgress({ step: 'saving', done: 1 });
    return { index: smallIndex({ id, readAt: now().toISOString(), ...changes }), sizeBytes: SIZE };
  };
