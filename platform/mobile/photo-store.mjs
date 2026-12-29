// Las fotos de los marcadores y las estructuras en el teléfono y en la web (ADR 0036): `fotos/` en el almacenamiento privado del origen
// (OPFS). Es el PhotoStore de core/photos/store.mjs. Como los mapas reales (real-map-store.mjs), de cada una hay dos
// archivos: la imagen (`<id>.img`) y, cuando ya está completa, uno vacío que lo dice (`<id>.ok`).
//
// Escribir solo se puede en un Worker. Sin Node ni DOM: se prueba con un OPFS de mentira.

import { isPhotoId, photoKind } from '../../core/photos/format.mjs';
import { t } from '../../core/i18n/index.mjs';
import { orNull, writeWhole } from './real-map-store.mjs';

export const PHOTOS_FOLDER = 'fotos';

const DONE_RE = /^([0-9a-f]{32})\.ok$/;
const dataName = (id) => `${id}.img`;
const doneName = (id) => `${id}.ok`;

/**
 * @param {() => Promise<any>} getRoot  la carpeta raíz: `() => navigator.storage.getDirectory()`
 * @returns {import('../../core/photos/store.mjs').PhotoStore}
 */
export function createOpfsPhotoStore(getRoot) {
  const photosFolder = async () => orNull(async () => (await getRoot()).getDirectoryHandle(PHOTOS_FOLDER));

  return {
    async list() {
      const folder = await photosFolder();
      const out = [];
      if (!folder) return out;
      for await (const name of folder.keys()) {
        const id = DONE_RE.exec(name)?.[1];
        if (id) out.push(id);
      }
      return out;
    },

    async read(id) {
      const folder = isPhotoId(id) ? await photosFolder() : null;
      const file =
        folder &&
        (await orNull(async () => {
          await folder.getFileHandle(doneName(id));
          return (await folder.getFileHandle(dataName(id))).getFile();
        }));
      return file && new Uint8Array(await file.arrayBuffer());
    },

    async write(id, bytes) {
      if (!isPhotoId(id) || !photoKind(bytes)) throw new Error(t('La foto debe ser una imagen WebP o JPEG'));
      const folder = await (await getRoot()).getDirectoryHandle(PHOTOS_FOLDER, { create: true });
      await writeWhole(folder, dataName(id), doneName(id), bytes);
    },

    async remove(id) {
      const folder = isPhotoId(id) ? await photosFolder() : null;
      if (!folder) return;
      await orNull(() => folder.removeEntry(doneName(id)));
      await orNull(() => folder.removeEntry(dataName(id)));
    },
  };
}
