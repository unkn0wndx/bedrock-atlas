// El motor en segundo plano que comparte toda la app. Son dos grupos de workers, porque se usan en
// momentos distintos: el del mapa, con sus cachés, y uno solo para imágenes fijas y cuentas sueltas
// (miniaturas, Inicio, la foto antes de cambiar la generación). Cada uno se cierra tras un minuto
// sin usarse, o al irse la app al fondo.

import { createEngineClient } from './engine-client.mjs';
import { createKeeper } from './keeper.mjs';
import { LruCache } from './tile-cache.mjs';

const IDLE_MS = 60_000;
/** Cuadros que se guardan en memoria (128×128 px cada uno, ~64 KB). */
const TILE_CACHE_SIZE = 768;
/** Cuadros de estructuras, uno por tipo: son listas cortas de coordenadas. */
const STRUCTURE_CACHE_SIZE = 6000;

/**
 * Bytes de cuadros del mapa real: uno a escala 1 pesa 1 MB. En una pantalla 4K se ven hasta 54, y con la
 * orilla que se pide alrededor, 88.
 */
const REAL_CACHE_BYTES = (/Android|iPhone|iPad/i.test(globalThis.navigator?.userAgent ?? '') ? 64 : 160) * 1024 * 1024;

const close = (bmp) => bmp?.close?.();
const createTileStore = () => new LruCache(TILE_CACHE_SIZE, close);
/** Los del mapa real (real-tiles.mjs). Null: ahí no hay nada. */
const createRealStore = () => new LruCache(REAL_CACHE_BYTES, close, (bmp) => (bmp ? bmp.width * bmp.height * 4 : 0));

/** { client, tileStore, realStore, structures } del mapa. */
export const mapEngine = createKeeper({
  create: () => ({ client: createEngineClient(), tileStore: createTileStore(), realStore: createRealStore(), structures: new LruCache(STRUCTURE_CACHE_SIZE) }),
  dispose: ({ client, tileStore, realStore, structures }) => {
    client.dispose();
    tileStore.clear();
    realStore.clear();
    structures.clear();
  },
  broken: ({ client }) => Boolean(client.failure),
  idleMs: IDLE_MS,
});

const imageEngine = createKeeper({
  create: () => createEngineClient(1),
  dispose: (client) => client.dispose(),
  broken: (client) => Boolean(client.failure),
  idleMs: IDLE_MS,
});

/**
 * Le pide algo al worker de imágenes.
 * @template T
 * @param {(client: import('./engine-client.mjs').EngineClient) => Promise<T>} job
 * @returns {Promise<T>}
 */
export async function withImageEngine(job) {
  const { value: client, release } = imageEngine.acquire();
  try {
    return await job(client);
  } finally {
    release();
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden') return;
    mapEngine.drop();
    imageEngine.drop();
  });
}
