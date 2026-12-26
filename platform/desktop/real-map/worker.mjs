// Un hilo que lee la base de un mundo (solo lectura). Leer y pintar millones de bloques tarda segundos: aquí
// no detiene la app. Atiende de a un pedido: { id, op, … } → { id, ok, value } o { id, ok: false, message }.

import { parentPort, workerData } from 'node:worker_threads';
import { deflateSync } from 'node:zlib';
import { useLanguage } from '../../../core/i18n/index.mjs';
import { buildColumn, looksCustom, sampleBiomes, tileColumns } from '../../../core/real-map/index.mjs';
import { LOCAL_PLAYER_KEY } from '../../../core/worlds/player.mjs';
import { loadEngine } from '../../../engine/index.mjs';
import { openWorldDb, readableReadError } from './world-db.mjs';

/** @type {{ db: string, language: any }} */
const { db, language } = workerData;
const ready = useLanguage(language).then(() => openWorldDb(db));
ready.catch(() => {}); // lo dice el primer pedido

const plain = (bytes) => new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);

const OPS = {
  /** Las columnas de cuadros que hay, con las x de sus chunks. */
  columns: (reader) => ({ value: [...tileColumns(reader)] }),

  column(reader, { tx, xs }) {
    const value = buildColumn(reader, tx, xs, (bytes) => plain(deflateSync(bytes)));
    return { value, transfer: value.tiles.map((tile) => tile.mini.buffer) };
  },

  /** ¿Se parece a su semilla? Sin `xs`, mira cuáles hay. */
  async custom(reader, { xs, seed, generator }) {
    const samples = sampleBiomes(reader, xs ?? [...tileColumns(reader).values()].flat());
    return { value: looksCustom(await loadEngine(), { seed, generator, samples }) };
  },

  /** Lo que el juego guarda del jugador de esta PC, o null si todavía no guarda nada. */
  player(reader) {
    const key = new TextEncoder().encode(LOCAL_PLAYER_KEY);
    for (const { length, value } of reader.entries(key)) if (length === key.length) return { value: value.slice() };
    return { value: null };
  },
};

parentPort?.on('message', async ({ id, op, ...args }) => {
  try {
    const { reader } = await ready;
    const { value, transfer = [] } = await OPS[op](reader, args);
    parentPort?.postMessage({ id, ok: true, value }, transfer);
  } catch (error) {
    parentPort?.postMessage({ id, ok: false, message: String(readableReadError(error)?.message ?? error) });
  }
});
