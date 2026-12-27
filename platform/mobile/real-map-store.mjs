// Los mapas reales en el teléfono y en la web (ADR 0031): `mapas-reales/<id>/` en el almacenamiento privado del
// origen (OPFS), aparte de la carpeta de SQLite. Es el RealMapStore de core/real-map/store.mjs.
//
// Aquí no siempre se puede renombrar un archivo, así que de cada uno hay dos: los datos (`3.bin`) y, cuando ya
// están completos, uno vacío que lo dice (`3.ok`). Sin el segundo es como si no estuviera.
//
// Escribir solo se puede en un Worker. Sin Node ni DOM: se prueba con un OPFS de mentira.

import { MAX_PARTS, isRealMapId } from '../../core/real-map/format.mjs';
import { t } from '../../core/i18n/index.mjs';

export const MAPS_FOLDER = 'mapas-reales';

const DONE_RE = /^(0|[1-9]\d{0,3})\.ok$/;
const dataName = (n) => `${n}.bin`;
const doneName = (n) => `${n}.ok`;
const isFileNumber = (n) => Number.isInteger(n) && n >= 0 && n <= MAX_PARTS;

/** Lo que dé `find`, o null si no está. */
export async function orNull(find) {
  try {
    return await find();
  } catch (error) {
    if (error?.name === 'NotFoundError') return null;
    throw error;
  }
}

/**
 * Escribe un archivo y, cuando ya está completo, el que lo dice.
 * @param {any} folder  la carpeta de OPFS
 * @param {string} name
 * @param {string} done
 * @param {Uint8Array} bytes
 */
export async function writeWhole(folder, name, done, bytes) {
  try {
    await orNull(() => folder.removeEntry(done));
    const access = await (await folder.getFileHandle(name, { create: true })).createSyncAccessHandle();
    try {
      access.truncate(0);
      // Sin espacio, algunos navegadores escriben menos en vez de fallar.
      if (access.write(bytes, { at: 0 }) !== bytes.length) throw Object.assign(new Error('a medias'), { name: 'QuotaExceededError' }); // i18n: no se ve
      access.flush();
    } finally {
      access.close();
    }
    await folder.getFileHandle(done, { create: true });
  } catch (error) {
    await folder.removeEntry(name).catch(() => {});
    if (error?.name !== 'QuotaExceededError') throw error;
    throw new Error(t('No queda espacio para guardar. Libera espacio y vuelve a intentarlo: lo que ya tenías sigue igual.'), { cause: error });
  }
}

/**
 * @param {() => Promise<any>} getRoot  la carpeta raíz: `() => navigator.storage.getDirectory()`
 * @returns {import('../../core/real-map/store.mjs').RealMapStore}
 */
export function createOpfsStore(getRoot) {
  const mapsFolder = async () => orNull(async () => (await getRoot()).getDirectoryHandle(MAPS_FOLDER));
  const mapFolder = async (id) => {
    const maps = isRealMapId(id) ? await mapsFolder() : null;
    return maps && orNull(() => maps.getDirectoryHandle(id));
  };

  /**
   * Un archivo completo, o null. Se lee como File y no con createSyncAccessHandle: ese toma el archivo para él
   * solo, y el mapa pide varios cuadros del mismo a la vez.
   * @returns {Promise<File|null>}
   */
  async function openFile(id, n) {
    const folder = isFileNumber(n) ? await mapFolder(id) : null;
    if (!folder) return null;
    return orNull(async () => {
      await folder.getFileHandle(doneName(n));
      return (await folder.getFileHandle(dataName(n))).getFile();
    });
  }

  const bytesOf = async (blob) => new Uint8Array(await blob.arrayBuffer());

  return {
    async list() {
      const maps = await mapsFolder();
      const out = [];
      if (!maps) return out;
      for await (const [id, folder] of maps.entries()) {
        if (folder.kind === 'directory' && isRealMapId(id)) out.push(id);
      }
      return out;
    },

    async files(id) {
      const folder = await mapFolder(id);
      const out = [];
      if (!folder) return out;
      for await (const name of folder.keys()) {
        const n = Number(DONE_RE.exec(name)?.[1] ?? NaN);
        if (isFileNumber(n)) out.push(n);
      }
      return out.sort((a, b) => a - b);
    },

    async read(id, n) {
      const file = await openFile(id, n);
      return file && bytesOf(file);
    },

    async readPiece(id, n, offset, length) {
      const file = await openFile(id, n);
      return file && bytesOf(file.slice(offset, offset + length));
    },

    async write(id, n, bytes) {
      if (!isRealMapId(id) || !isFileNumber(n)) throw new Error(t('El mapa real está dañado.'));
      const maps = await (await getRoot()).getDirectoryHandle(MAPS_FOLDER, { create: true });
      const folder = await maps.getDirectoryHandle(id, { create: true });
      await writeWhole(folder, dataName(n), doneName(n), bytes);
    },

    async remove(id) {
      const folder = await mapFolder(id);
      if (!folder) return;
      await orNull(() => folder.removeEntry(doneName(0))); // si se corta a la mitad, el mapa ya no parece completo
      await orNull(async () => (await mapsFolder())?.removeEntry(id, { recursive: true }));
    },
  };
}
