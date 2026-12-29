// Las fotos de los marcadores y las estructuras en la PC (ADR 0036): `fotos/<id>.webp` o `.jpg`, junto a atlas.db, para que también se
// puedan ver con cualquier programa. Es el PhotoStore de core/photos/store.mjs. La carpeta «Fotos» de los respaldos
// es igual (backup-photos.mjs).

import { mkdir, readFile, readdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { isPhotoId, photoKind } from '../../core/photos/format.mjs';
import { t } from '../../core/i18n/index.mjs';
import { orNull, writeAtomic } from './real-map/store.mjs';

/** Dentro de la carpeta de datos de la app. */
export const PHOTOS_FOLDER = 'fotos';

const KINDS = Object.freeze(/** @type {const} */ (['webp', 'jpg']));
const FILE_RE = /^([0-9a-f]{32})\.(?:webp|jpg)$/;

/**
 * @param {string} root  la carpeta de todas las fotos; se crea al guardar la primera
 * @returns {import('../../core/photos/store.mjs').PhotoStore & { writtenAt: (id: string) => Promise<number|null> }}
 *   writtenAt: cuándo se escribió (ms), o null si no está.
 */
export function createDiskPhotoStore(root) {
  /** Con otro texto se saldría de la carpeta. */
  const pathsOf = (id) => (isPhotoId(id) ? KINDS.map((kind) => join(root, `${id}.${kind}`)) : []);

  return {
    async list() {
      const names = (await orNull(() => readdir(root))) ?? [];
      return [...new Set(names.flatMap((name) => FILE_RE.exec(name)?.[1] ?? []))];
    },

    async read(id) {
      for (const path of pathsOf(id)) {
        const bytes = await orNull(() => readFile(path));
        if (bytes) return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      }
      return null;
    },

    async write(id, bytes) {
      const kind = photoKind(bytes);
      if (!isPhotoId(id) || !kind) throw new Error(t('La foto debe ser una imagen WebP o JPEG'));
      await mkdir(root, { recursive: true });
      await writeAtomic(join(root, `${id}.${kind}`), bytes);
    },

    async remove(id) {
      for (const path of pathsOf(id)) await rm(path, { force: true, maxRetries: 3, retryDelay: 100 });
    },

    async writtenAt(id) {
      for (const path of pathsOf(id)) {
        const st = await orNull(() => stat(path));
        if (st) return st.mtimeMs;
      }
      return null;
    },
  };
}
