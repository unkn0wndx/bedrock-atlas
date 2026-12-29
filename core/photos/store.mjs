// Dónde viven las fotos de los marcadores y las estructuras en cada dispositivo. Cada plataforma trae su almacén.

/**
 * @typedef {object} PhotoStore   Un archivo por foto, con su id (core/photos/format.mjs).
 * @property {() => Promise<string[]>} list                     Los ids de las que están completas.
 * @property {(id: string) => Promise<Uint8Array|null>} read
 * @property {(id: string, bytes: Uint8Array) => Promise<void>} write   Completo o nada: un corte no deja un archivo a medias.
 * @property {(id: string) => Promise<void>} remove
 */

/** Un almacén en memoria, para las pruebas y la API en memoria. @returns {PhotoStore} */
export function createMemoryPhotoStore() {
  /** @type {Map<string, Uint8Array>} */
  const photos = new Map();
  return {
    list: async () => [...photos.keys()],
    read: async (id) => photos.get(id)?.slice() ?? null,
    write: async (id, bytes) => void photos.set(id, bytes.slice()),
    remove: async (id) => void photos.delete(id),
  };
}
