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

const createTileStore = () => new LruCache(TILE_CACHE_SIZE, (bmp) => bmp?.close?.());

/** { client, tileStore, structures } del mapa. */
export const mapEngine = createKeeper({
  create: () => ({ client: createEngineClient(), tileStore: createTileStore(), structures: new LruCache(STRUCTURE_CACHE_SIZE) }),
  dispose: ({ client, tileStore, structures }) => {
    client.dispose();
    tileStore.clear();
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
