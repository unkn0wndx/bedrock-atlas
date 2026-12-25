// Saca de un .mcworld (un zip) lo que hace falta para leer el mapa: la base y los datos del mundo. Nada más
// sale del archivo, y siempre con un nombre conocido: un zip puede traer rutas que apunten a otra carpeta.

import { createWriteStream } from 'node:fs';
import { mkdir, open, statfs } from 'node:fs/promises';
import { join } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createInflateRaw } from 'node:zlib';
import { t } from '../../../core/i18n/index.mjs';

const WANTED = /^(.*\/)?(level\.dat|levelname\.txt|db\/(?:CURRENT|MANIFEST-\d+|\d+\.(?:ldb|sst|log)))$/;
const MAX_ENTRIES = 500_000;
const MAX_DIRECTORY_BYTES = 256 * 1024 * 1024;
/** Espacio que se deja libre en el disco. */
const SPARE_BYTES = 512 * 1024 * 1024;
const AT_ONCE = 4;

const notWorld = (cause) => new Error(t('Ese archivo no es una copia de un mundo de Bedrock, o está dañado. Elige un .mcworld.'), { cause });

async function readAt(file, offset, length) {
  const bytes = Buffer.alloc(length);
  let at = 0;
  while (at < length) {
    const { bytesRead } = await file.read(bytes, at, length - at, offset + at);
    if (!bytesRead) throw notWorld();
    at += bytesRead;
  }
  return bytes;
}

const big = (bytes, at) => Number(bytes.readBigUInt64LE(at));

/** Dónde está la lista de archivos del zip. */
async function findDirectory(file, size) {
  const tail = await readAt(file, Math.max(0, size - 65_557), Math.min(size, 65_557));
  const at = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  if (at < 0 || at + 22 > tail.length) throw notWorld();
  let count = tail.readUInt16LE(at + 10);
  let length = tail.readUInt32LE(at + 12);
  let offset = tail.readUInt32LE(at + 16);
  // Zip64: los de más de 4 GB o 65 535 archivos.
  if ((count === 0xffff || length === 0xffffffff || offset === 0xffffffff) && at >= 20 && tail.readUInt32LE(at - 20) === 0x07064b50) {
    const end = await readAt(file, big(tail, at - 12), 56);
    if (end.readUInt32LE(0) !== 0x06064b50) throw notWorld();
    count = big(end, 32);
    length = big(end, 40);
    offset = big(end, 48);
  }
  if (count > MAX_ENTRIES || length > MAX_DIRECTORY_BYTES || offset + length > size) throw notWorld();
  return { count, bytes: await readAt(file, offset, length) };
}

/**
 * @param {Buffer} bytes
 * @returns {{ folder: string, name: string, method: number, packed: number, size: number, offset: number }[]}
 */
function listWanted(bytes, count) {
  const out = [];
  for (let at = 0, n = 0; n < count; n++) {
    if (at + 46 > bytes.length || bytes.readUInt32LE(at) !== 0x02014b50) throw notWorld();
    const flags = bytes.readUInt16LE(at + 8);
    const method = bytes.readUInt16LE(at + 10);
    let packed = bytes.readUInt32LE(at + 20);
    let size = bytes.readUInt32LE(at + 24);
    const nameLength = bytes.readUInt16LE(at + 28);
    const extraLength = bytes.readUInt16LE(at + 30);
    let offset = bytes.readUInt32LE(at + 42);
    const extra = bytes.subarray(at + 46 + nameLength, at + 46 + nameLength + extraLength);
    for (let e = 0; e + 4 <= extra.length; e += 4 + extra.readUInt16LE(e + 2)) {
      if (extra.readUInt16LE(e) !== 1) continue;
      let field = e + 4;
      const next = () => {
        field += 8;
        if (field > extra.length) throw notWorld();
        return big(extra, field - 8);
      };
      if (size === 0xffffffff) size = next();
      if (packed === 0xffffffff) packed = next();
      if (offset === 0xffffffff) offset = next();
    }
    const match = WANTED.exec(bytes.toString('utf8', at + 46, at + 46 + nameLength).replaceAll('\\', '/'));
    if (match) {
      if (flags & 1 || (method !== 0 && method !== 8)) throw notWorld();
      out.push({ folder: match[1] ?? '', name: match[2], method, packed, size, offset });
    }
    at += 46 + nameLength + extraLength + bytes.readUInt16LE(at + 32);
  }
  return out;
}

/**
 * Deja el mundo de un .mcworld en `folder`, que tiene que ser una carpeta vacía de la app.
 * @param {string} path
 * @param {string} folder
 * @param {{ signal?: AbortSignal, onProgress?: (done: number) => void }} [options]  done: de 0 a 1
 */
export async function unpackWorld(path, folder, { signal, onProgress = () => {} } = {}) {
  const file = await open(path, 'r');
  try {
    const { size: fileSize } = await file.stat();
    if (fileSize < 22) throw notWorld();
    const { count, bytes } = await findDirectory(file, fileSize);
    const all = listWanted(bytes, count);
    // Si el zip trae una carpeta con el mundo adentro, es la que tiene CURRENT con el nombre más corto.
    const root = all.filter((e) => e.name === 'db/CURRENT').sort((a, b) => a.folder.length - b.folder.length)[0]?.folder;
    if (root === undefined) throw notWorld();
    const entries = [...new Map(all.filter((e) => e.folder === root).map((e) => [e.name, e])).values()];
    const total = entries.reduce((n, e) => n + e.size, 0);
    await mkdir(join(folder, 'db'), { recursive: true });
    const disk = await statfs(folder);
    if (disk.bavail * disk.bsize < total + SPARE_BYTES) {
      throw new Error(t('No hay espacio en el disco para abrir ese archivo: hacen falta {size} GB libres por un momento.', { size: ((total + SPARE_BYTES) / 1024 ** 3).toFixed(1) }));
    }

    let written = 0;
    const queue = [...entries];
    const work = async () => {
      for (let entry = queue.shift(); entry; entry = queue.shift()) {
        signal?.throwIfAborted();
        const { name, method, packed, size, offset } = entry;
        const header = await readAt(file, offset, 30);
        if (header.readUInt32LE(0) !== 0x04034b50) throw notWorld();
        const start = offset + 30 + header.readUInt16LE(26) + header.readUInt16LE(28);
        if (start + packed > fileSize) throw notWorld();
        let own = 0;
        // Nunca sale más de lo que el zip dijo que traía.
        const meter = new Transform({
          transform(chunk, _encoding, done) {
            own += chunk.length;
            written += chunk.length;
            if (own > size) return done(notWorld());
            onProgress(total ? Math.min(1, written / total) : 1);
            done(null, chunk);
          },
        });
        const target = createWriteStream(join(folder, name), { flags: 'wx' });
        const source = packed ? file.createReadStream({ start, end: start + packed - 1, autoClose: false }) : [];
        if (method === 8) await pipeline(source, createInflateRaw(), meter, target, { signal });
        else await pipeline(source, meter, target, { signal });
        if (own !== size) throw notWorld();
      }
    };
    // Si uno falla se espera a los demás: nadie debe seguir escribiendo cuando se borre la carpeta.
    const results = await Promise.allSettled(Array.from({ length: AT_ONCE }, () => work().catch((error) => {
      queue.length = 0;
      throw error;
    })));
    const failed = results.find((r) => r.status === 'rejected');
    if (failed) throw failed.reason?.code?.startsWith?.('Z_') ? notWorld(failed.reason) : failed.reason;
  } finally {
    await file.close().catch(() => {});
  }
}
