// Leer una copia de un mundo desde la app (ADR 0031): de a una, con su avance, se puede cancelar y no deja nada
// a medias. Cómo se lee la copia está en read.mjs; aquí se cuida lo que se guarda.

import { randomUUID } from 'node:crypto';
import { readdir, rm, rmdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { infoOf } from '../../../core/real-map/format.mjs';
import { decodeIndex, encodeIndex } from '../../../core/real-map/store.mjs';
import { t } from '../../../core/i18n/index.mjs';

/** Dentro de la carpeta de datos de la app: lo que hace falta solo mientras se lee. */
export const TEMP_FOLDER = 'temporal';

const TEMP_RE = /^mapa-real-([0-9a-f-]{36})$/;
const tempName = (id) => `mapa-real-${id}`;
const removeFolder = (path) => rm(path, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });

/**
 * @param {{
 *   store: import('../../../core/real-map/store.mjs').RealMapStore,
 *   tempRoot: string,
 *   now: () => Date,
 *   readWorldCopy?: typeof import('./read.mjs').readWorldCopy|null,   por defecto, la de read.mjs
 *   onSaved: (index: import('../../../core/api/contract.mjs').RealMapIndex, sizeBytes: number) => void,
 * }} options
 */
export function createCopyReading({ store, tempRoot, now, readWorldCopy = null, onSaved }) {
  /** @type {{ id: string, abort: AbortController, progress: import('../../../core/api/contract.mjs').RealMapProgress, ended: Promise<unknown> }|null} */
  let job = null;

  /** Todo menos la limpieza. `writes`: lo que se está guardando, para no borrar mientras se escribe. */
  async function run(path, { id, signal, tempDir, writes, onProgress }) {
    const readCopy = readWorldCopy ?? (await import('./read.mjs')).readWorldCopy;
    const { index: raw, sizeBytes } = await readCopy({
      path,
      id,
      now,
      tempDir,
      async writeFile(n, bytes) {
        signal.throwIfAborted();
        const write = store.write(id, n, bytes);
        writes.push(write);
        await write;
      },
      onProgress,
      signal,
    });
    signal.throwIfAborted();
    const index = decodeIndex(encodeIndex(raw)); // un índice que después no se pudiera abrir falla aquí
    await store.write(id, 0, encodeIndex(index));
    signal.throwIfAborted();
    return { index, sizeBytes };
  }

  return {
    /** @param {string} path @returns {Promise<import('../../../core/api/contract.mjs').RealMapInfo>} */
    async read(path) {
      if (typeof path !== 'string' || !path.trim()) throw new Error(t('Falta la carpeta o el archivo del mundo'));
      if (job) throw new Error(t('Ya se está leyendo otra copia. Espera a que termine.'));
      const id = randomUUID();
      const abort = new AbortController();
      const { signal } = abort;
      const { promise: ended, resolve: end } = Promise.withResolvers();
      const mine = (job = { id, abort, progress: { step: /** @type {'reading'} */ ('reading'), done: 0 }, ended });
      const tempDir = join(tempRoot, tempName(id));
      /** @type {Promise<void>[]} */
      const writes = [];
      try {
        const onProgress = ({ step, done }) => void (mine.progress = { step, done: Math.min(1, Math.max(0, done)) });
        const { index, sizeBytes } = await run(resolve(path.trim()), { id, signal, tempDir, writes, onProgress });
        onSaved(index, sizeBytes);
        return infoOf(index, sizeBytes);
      } catch (error) {
        const canceled = signal.aborted;
        abort.abort(); // si algo sigue leyendo, ya no guarda nada
        await Promise.allSettled(writes);
        await store.remove(id).catch(() => {}); // lo que quede se borra con lo que ya no se usa
        throw canceled ? new Error(t('Se canceló la lectura de la copia.'), { cause: error }) : error;
      } finally {
        await removeFolder(tempDir).catch(() => {});
        await rmdir(tempRoot).catch(() => {}); // solo si quedó vacía
        job = null;
        end(undefined);
      }
    },

    progress: () => job && { ...job.progress },

    cancel: () => job?.abort.abort(),

    /** Cancela y espera a que termine de limpiar. */
    async stop() {
      job?.abort.abort();
      await job?.ended;
    },

    /** Borra lo temporal de una lectura que se cortó (se fue la luz, por ejemplo). Nada más de esa carpeta. */
    async cleanTemp() {
      const names = await readdir(tempRoot).catch(() => []);
      for (const name of names) {
        const id = TEMP_RE.exec(name)?.[1];
        if (id && id !== job?.id) await removeFolder(join(tempRoot, name)).catch(() => {});
      }
      await rmdir(tempRoot).catch(() => {});
    },
  };
}
