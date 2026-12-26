// Lee el mapa real de una copia del mundo (ADR 0031): reparte el trabajo entre varios hilos y junta lo que
// entregan. Nunca escribe en la carpeta de la copia: lo que hace falta desempacar va a `tempDir`.

import { randomUUID } from 'node:crypto';
import { mkdir, readdir, rm, stat } from 'node:fs/promises';
import { availableParallelism, freemem } from 'node:os';
import { basename, join } from 'node:path';
import { promisify } from 'node:util';
import { Worker } from 'node:worker_threads';
import { deflate as deflateCallback } from 'node:zlib';
import { currentLanguage, t } from '../../../core/i18n/index.mjs';
import { createAssembler } from '../../../core/real-map/index.mjs';
import { readPlayer } from '../../../core/worlds/player.mjs';
import { readWorld } from '../bedrock-worlds.mjs';
import { readableReadError } from './world-db.mjs';
import { unpackWorld } from './zip.mjs';

const deflate = promisify(deflateCallback);
const MAX_THREADS = 8;
/** Lo que llega a ocupar un hilo con un mundo grande. */
const THREAD_BYTES = 600 * 1024 * 1024;

const canceled = () => new Error(t('Se canceló la lectura de la copia.'));

/** Un hilo que atiende de a un pedido. */
function startThread(db) {
  const worker = new Worker(new URL('./worker.mjs', import.meta.url), { workerData: { db, language: currentLanguage() } });
  /** @type {{ resolve: (value: any) => void, reject: (error: Error) => void }|null} */
  let waiting = null;
  let nextId = 1;
  const fail = (error) => {
    waiting?.reject(error);
    waiting = null;
  };
  worker.on('message', (message) => {
    const current = waiting;
    waiting = null;
    if (message.ok) current?.resolve(message.value);
    else current?.reject(new Error(message.message));
  });
  worker.on('error', (cause) => fail(new Error(t('No se pudo leer la copia del mundo.'), { cause })));
  worker.on('exit', () => fail(canceled()));
  return {
    /** @returns {Promise<any>} */
    ask: (op, args = {}) =>
      new Promise((resolve, reject) => {
        waiting = { resolve, reject };
        worker.postMessage({ id: nextId++, op, ...args });
      }),
    stop: () => worker.terminate(),
  };
}

/** La carpeta del mundo: la que eligió el usuario o, si adentro solo hay un mundo, esa. */
async function findWorldFolder(path) {
  const isWorld = (folder) => stat(join(folder, 'db', 'CURRENT')).then((s) => s.isFile(), () => false);
  if (await isWorld(path)) return path;
  const inside = [];
  for (const entry of await readdir(path, { withFileTypes: true })) {
    if (entry.isDirectory() && (await isWorld(join(path, entry.name)))) inside.push(join(path, entry.name));
  }
  if (inside.length === 1) return inside[0];
  throw new Error(inside.length ? t('En esa carpeta hay varios mundos. Elige la carpeta de uno.') : t('Esa carpeta no es de un mundo de Bedrock. Elige la que tiene adentro «db» y «level.dat».'));
}

/**
 * @param {{
 *   path: string,                                              una carpeta o un .mcworld
 *   id: string,                                                el id del mapa nuevo
 *   now: () => Date,
 *   tempDir: string,                                           dónde se abre un .mcworld por un momento
 *   writeFile: (n: number, bytes: Uint8Array) => Promise<void>,  guarda los datos; n empieza en 1. El índice lo guarda quien llama.
 *   onProgress?: (progress: import('../../../core/api/contract.mjs').RealMapProgress) => void,
 *   signal?: AbortSignal,
 *   threads?: number,
 * }} options
 * @returns {Promise<{ index: import('../../../core/api/contract.mjs').RealMapIndex, sizeBytes: number }>}
 */
export async function readWorldCopy({ path, id, now, tempDir, writeFile, onProgress = () => {}, signal, threads }) {
  const stopped = () => {
    if (signal?.aborted) throw canceled();
  };
  stopped();
  /** @type {string|null} */
  let unpacked = null;
  /** @type {ReturnType<typeof startThread>[]} */
  const pool = [];
  const stopAll = () => Promise.all(pool.map((thread) => thread.stop()));
  signal?.addEventListener('abort', stopAll);
  try {
    let folder = path;
    if ((await stat(path)).isFile()) {
      onProgress({ step: 'unpacking', done: 0 });
      unpacked = join(tempDir, randomUUID());
      await mkdir(unpacked, { recursive: true });
      await unpackWorld(path, unpacked, { signal, onProgress: (done) => onProgress({ step: 'unpacking', done }) });
      folder = unpacked;
    } else folder = await findWorldFolder(path);
    stopped();

    onProgress({ step: 'reading', done: 0 });
    const about = await readWorld(folder);
    const db = join(folder, 'db');
    pool.push(startThread(db));
    /** @type {[number, number[]][]} */
    const columns = await pool[0].ask('columns');
    const xs = columns.flatMap(([, list]) => list);
    const custom = await pool[0].ask('custom', { xs, seed: about?.seed ?? null, generator: about?.generator ?? null }).catch((error) => {
      stopped();
      console.warn('[atlas] No se pudo comparar la copia con su semilla:', error);
      return null;
    });
    stopped();

    const most = threads ?? Math.min(MAX_THREADS, availableParallelism() - 2, Math.floor(freemem() / THREAD_BYTES));
    while (pool.length < Math.min(most, columns.length)) pool.push(startThread(db));
    const assembler = createAssembler({ columns: columns.map(([tx]) => tx), deflate, writePart: writeFile });
    const queue = [...columns];
    let done = 0;
    let unreadable = 0;
    let chunks = 0;
    /** Las columnas se agregan de a una, aunque lleguen juntas. */
    let adding = Promise.resolve();
    await Promise.all(
      pool.map(async (thread) => {
        for (let next = queue.shift(); next; next = queue.shift()) {
          const [tx, list] = next;
          const column = await thread.ask('column', { tx, xs: list });
          stopped();
          unreadable += column.unreadable;
          for (const tile of column.tiles) chunks += tile.chunks;
          adding = adding.then(() => assembler.add(tx, column.tiles));
          await adding; // así nunca se juntan en memoria más columnas que hilos
          done += list.length;
          onProgress({ step: 'reading', done: done / xs.length });
        }
      }),
    );
    if (!chunks && unreadable) throw new Error(t('Este mundo se guardó con una versión muy vieja del juego. Ábrelo una vez en Minecraft para que se actualice y prueba otra vez.'));
    onProgress({ step: 'saving', done: 0 });
    return await assembler.finish({
      id,
      name: about?.name ?? (basename(unpacked ? path.replace(/\.[^.\\/]+$/, '') : folder).slice(0, 100) || t('Mundo sin nombre')),
      seed: about?.seed ?? null,
      gameVersion: about?.gameVersion ?? null,
      readAt: now().toISOString(),
      custom: custom ?? (about?.fromTemplate ? true : null),
    });
  } catch (error) {
    throw signal?.aborted ? canceled() : readableReadError(error);
  } finally {
    signal?.removeEventListener('abort', stopAll);
    await stopAll();
    if (unpacked) await rm(unpacked, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
}

/**
 * ¿La superficie de un mundo no sale de su semilla? Lee solo una muestra.
 * @param {string} folder
 * @param {{ signal?: AbortSignal }} [options]
 * @returns {Promise<boolean|null>}  null si no se puede saber
 */
export async function checkWorldCopy(folder, { signal } = {}) {
  signal?.throwIfAborted();
  const about = await readWorld(folder);
  if (!about?.seed) return null;
  const thread = startThread(join(folder, 'db'));
  const stop = () => void thread.stop();
  signal?.addEventListener('abort', stop);
  try {
    return await thread.ask('custom', { seed: about.seed, generator: about.generator });
  } finally {
    signal?.removeEventListener('abort', stop);
    await thread.stop();
  }
}

/**
 * Dónde se quedó el jugador de esta PC la última vez que el juego guardó el mundo.
 * @param {string} folder
 * @returns {Promise<import('../../../core/api/contract.mjs').WorldPlayer|null>}  null si el mundo ya no está
 *   en esa carpeta o todavía no guarda a nadie
 */
export async function readWorldPlayer(folder) {
  const saved = await stat(join(folder, 'level.dat')).catch(() => null);
  if (!saved || !(await stat(join(folder, 'db')).catch(() => null))) return null;
  const read = async () => {
    const thread = startThread(join(folder, 'db'));
    try {
      return await thread.ask('player');
    } finally {
      await thread.stop();
    }
  };
  // El juego junta y borra archivos de la base mientras se juega: si pasó justo ahora, la segunda sale bien.
  const bytes = await read().catch(read).catch((cause) => {
    throw new Error(t('No se pudo leer este mundo. Si lo tienes abierto en Minecraft, ciérralo y prueba otra vez.'), { cause });
  });
  return bytes && { ...readPlayer(bytes), savedAt: saved.mtime.toISOString() };
}
