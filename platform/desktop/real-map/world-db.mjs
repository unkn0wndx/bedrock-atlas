// Abre la base de un mundo desde su carpeta, solo para leer: nunca crea ni cambia un archivo ahí.

import { closeSync, fstatSync, openSync, readFileSync, readSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { inflateRawSync, inflateSync } from 'node:zlib';
import { createReader, openTable, readLog, readManifest, tableRange } from '../../../core/real-map/index.mjs';
import { t } from '../../../core/i18n/index.mjs';

/** Tablas abiertas a la vez en cada hilo: un mundo grande tiene miles y Windows limita cuántas. */
const MAX_OPEN = 64;
const LOG_MAX_BYTES = 512 * 1024 * 1024;
/** Un bloque descomprimido no pasa de esto. */
const UNPACKED = { maxOutputLength: 256 * 1024 * 1024 };
const inflate = { raw: (bytes) => inflateRawSync(bytes, UNPACKED), zlib: (bytes) => inflateSync(bytes, UNPACKED) };

const numberOf = (name) => Number.parseInt(name, 10);

/** El error de Windows cuando el juego tiene el mundo abierto, dicho de forma que se entienda. */
export function readableReadError(error) {
  if (!['EBUSY', 'EPERM', 'EACCES'].includes(error?.code)) return error;
  return new Error(t('No se pudo leer la copia: otro programa la está usando. Si tienes ese mundo abierto en Minecraft, ciérralo y prueba otra vez.'), { cause: error });
}

/**
 * @param {string} db  la carpeta `db` del mundo
 * @returns {{ reader: ReturnType<typeof createReader>, close: () => void }}
 */
export function openWorldDb(db) {
  /** @type {Map<string, { fd: number, size: number }>} */
  const open = new Map();
  const file = (path) => {
    let entry = open.get(path);
    if (entry) open.delete(path);
    else {
      const fd = openSync(path, 'r');
      entry = { fd, size: fstatSync(fd).size };
    }
    open.set(path, entry);
    if (open.size > MAX_OPEN) {
      const [oldest, { fd }] = /** @type {[string, { fd: number, size: number }]} */ (open.entries().next().value);
      open.delete(oldest);
      closeSync(fd);
    }
    return entry;
  };
  const close = () => {
    for (const { fd } of open.values()) closeSync(fd);
    open.clear();
  };

  try {
    const names = readdirSync(db);
    const onDisk = new Map(names.filter((n) => /^\d+\.(ldb|sst)$/.test(n)).map((n) => [numberOf(n), join(db, n)]));

    const openAt = (path) => {
      /** @type {ReturnType<typeof openTable>|null} */
      let table = null;
      const source = {
        get size() {
          return file(path).size;
        },
        read(offset, length) {
          const bytes = new Uint8Array(length);
          let at = 0;
          while (at < length) {
            const n = readSync(file(path).fd, bytes, at, length - at, offset + at);
            if (!n) return bytes.subarray(0, at);
            at += n;
          }
          return bytes;
        },
      };
      return () => (table ??= openTable(source, inflate));
    };

    // Sin MANIFEST (una copia hecha a medias) se leen todas las tablas y todos los registros.
    const manifest = currentManifest(db, names);
    const complete = manifest?.tables.every((entry) => onDisk.has(entry.number)) ? manifest : null;
    const tables = [];
    if (complete) {
      for (const entry of complete.tables) tables.push({ first: entry.first, last: entry.last, open: openAt(/** @type {string} */ (onDisk.get(entry.number))) });
    } else {
      for (const path of onDisk.values()) {
        const get = openAt(path);
        const range = tableRange(get());
        if (range) tables.push({ ...range, open: get });
      }
    }
    const logs = names.filter((n) => /^\d+\.log$/.test(n) && (!complete || numberOf(n) >= complete.logNumber));
    const log = logs.flatMap((name) => {
      const path = join(db, name);
      if (statSync(path).size > LOG_MAX_BYTES) throw new Error(t('La copia del mundo está dañada o incompleta.'));
      return readLog(readFileSync(path));
    });
    if (logs.length > 1) log.sort((a, b) => Buffer.compare(a.key, b.key) || b.sequence - a.sequence);
    return { reader: createReader(tables, log), close };
  } catch (error) {
    close();
    throw error;
  }
}

/** Lo que dice el MANIFEST que está en uso, o null si no hay o no se entiende. */
function currentManifest(db, names) {
  try {
    const name = readFileSync(join(db, 'CURRENT'), 'utf8').trim();
    if (!/^MANIFEST-\d+$/.test(name) || !names.includes(name)) return null;
    return readManifest(readFileSync(join(db, name)));
  } catch {
    return null;
  }
}
