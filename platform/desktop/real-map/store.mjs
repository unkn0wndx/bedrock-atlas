// Los mapas reales en la PC (ADR 0031): `mapas-reales/<id>/`, junto a atlas.db, con `index.json` y `1.bin`, `2.bin`…
// Es el RealMapStore de core/real-map/store.mjs.

import { mkdir, open, readFile, readdir, rename, rm, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { MAX_PARTS, isRealMapId } from '../../../core/real-map/format.mjs';
import { t } from '../../../core/i18n/index.mjs';

/** Dentro de la carpeta de datos de la app. */
export const MAPS_FOLDER = 'mapas-reales';

const INDEX = 'index.json';
const PART_RE = /^([1-9]\d{0,3})\.bin$/;
/** Esperas entre intentos (ms) si otro programa tiene ocupado el archivo recién escrito: casi siempre es el antivirus. */
const RETRIES = Object.freeze([50, 150, 400]);

const isGone = (error) => ['ENOENT', 'ENOTDIR'].includes(error?.code);
const isLocked = (error) => ['EPERM', 'EBUSY', 'EACCES'].includes(error?.code);
/** Un disco lleno o que falla: lo que se escribió no está (igual que en flush.mjs). */
const isLost = (error) => ['EIO', 'ENOSPC'].includes(error?.code);

const fileName = (n) => (n === 0 ? INDEX : `${n}.bin`);
const isFileNumber = (n) => Number.isInteger(n) && n >= 0 && n <= MAX_PARTS;

/** Lo que dé `read`, o null si el archivo no está. */
export async function orNull(read) {
  try {
    return await read();
  } catch (error) {
    if (isGone(error)) return null;
    throw error;
  }
}

/** Escribe `<archivo>.tmp`, lo lleva al disco y lo renombra: nunca queda uno a medias con el nombre bueno. */
export async function writeAtomic(target, bytes) {
  const tmp = `${target}.tmp`;
  try {
    const file = await open(tmp, 'w');
    try {
      await file.writeFile(bytes);
      await file.sync().catch((error) => {
        if (isLost(error)) throw error;
      });
    } finally {
      await file.close();
    }
    for (let attempt = 0; ; attempt++) {
      try {
        await rename(tmp, target);
        return;
      } catch (error) {
        if (!isLocked(error) || attempt >= RETRIES.length) throw error;
        await sleep(RETRIES[attempt]);
      }
    }
  } catch (error) {
    await unlink(tmp).catch(() => {});
    if (error?.code === 'ENOSPC') {
      throw new Error(t('No queda espacio para guardar. Libera espacio y vuelve a intentarlo: lo que ya tenías sigue igual.'), { cause: error });
    }
    throw error;
  }
}

/**
 * @param {string} root  la carpeta de todos los mapas; se crea al guardar el primero
 * @returns {import('../../../core/real-map/store.mjs').RealMapStore}
 */
export function createDiskStore(root) {
  /** La ruta de un archivo, o null si no es de un mapa: con otro texto se saldría de la carpeta. */
  const pathOf = (id, n) => (isRealMapId(id) && isFileNumber(n) ? join(root, id, fileName(n)) : null);

  return {
    async list() {
      const entries = (await orNull(() => readdir(root, { withFileTypes: true }))) ?? [];
      return entries.filter((e) => e.isDirectory() && isRealMapId(e.name)).map((e) => e.name);
    },

    async files(id) {
      if (!isRealMapId(id)) return [];
      const names = (await orNull(() => readdir(join(root, id)))) ?? [];
      return names
        .map((name) => (name === INDEX ? 0 : Number(PART_RE.exec(name)?.[1] ?? NaN)))
        .filter(isFileNumber)
        .sort((a, b) => a - b);
    },

    async read(id, n) {
      const path = pathOf(id, n);
      const bytes = path && (await orNull(() => readFile(path)));
      return bytes ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength) : null;
    },

    async readPiece(id, n, offset, length) {
      const path = pathOf(id, n);
      const file = path && (await orNull(() => open(path, 'r')));
      if (!file) return null;
      try {
        const bytes = new Uint8Array(length);
        const { bytesRead } = await file.read(bytes, 0, length, offset);
        return bytesRead === length ? bytes : bytes.slice(0, bytesRead);
      } finally {
        await file.close();
      }
    },

    async write(id, n, bytes) {
      const path = pathOf(id, n);
      if (!path) throw new Error(t('El mapa real está dañado.'));
      await mkdir(join(root, id), { recursive: true });
      await writeAtomic(path, bytes);
    },

    async remove(id) {
      if (!isRealMapId(id)) return;
      const dir = join(root, id);
      // El índice primero: si se corta a la mitad, el mapa ya no parece completo.
      await rm(join(dir, INDEX), { force: true, maxRetries: 3, retryDelay: 100 });
      await rm(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    },
  };
}
