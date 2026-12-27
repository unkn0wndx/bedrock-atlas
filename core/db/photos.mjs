// Las fotos de los marcadores (ADR 0036), lo que es igual en todas las plataformas: guardarlas, leerlas, llevarlas
// en un .atlas.json y borrar las que ya nadie usa. Dónde están los archivos lo pone cada una (core/photos/store.mjs).

import { cleanPhotos, isPhotoId, photoBytes, photoId } from '../photos/format.mjs';
import { t } from '../i18n/index.mjs';

/** Una foto que ningún marcador usa se queda este tiempo: «Deshacer» o un respaldo restaurado pueden volver a pedirla. */
const UNUSED_MS = 30 * 24 * 60 * 60_000;

/** Llave de meta: desde cuándo no usa nadie cada foto guardada aquí (JSON: { id: fecha en ms }). */
export const UNUSED_PHOTOS_KEY = 'photos.unused';

function parseUnused(text) {
  try {
    const value = JSON.parse(text ?? '{}');
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

/**
 * Las fotos que usan los marcadores de una base. Sirve con un respaldo de antes de que existieran: no tiene ninguna.
 * @param {any} db conexión con la forma de DatabaseSync
 * @returns {Map<string, number>} id → lo que pesa (0 si no se sabe)
 */
export function photosIn(db) {
  const has = db.prepare("SELECT 1 AS ok FROM pragma_table_info('marker') WHERE name = 'photos'").get();
  if (!has) return new Map();
  return photosOf(db.prepare('SELECT photos FROM marker WHERE photos IS NOT NULL').all().map((row) => row.photos));
}

/** Las fotos que nombran las listas guardadas en la columna `photos`. @returns {Map<string, number>} */
export function photosOf(texts) {
  const used = new Map();
  for (const text of texts) {
    try {
      for (const photo of cleanPhotos(JSON.parse(text))) used.set(photo.id, photo.sizeBytes);
    } catch {
      // de una versión más nueva: se buscan los ids, para no borrar algo que sí se usa
      for (const [id] of String(text).matchAll(/\b[0-9a-f]{32}\b/g)) used.set(id, used.get(id) ?? 0);
    }
  }
  return used;
}

/**
 * @param {{
 *   store: import('../photos/store.mjs').PhotoStore,
 *   repos: () => import('./repositories.mjs').Repositories,
 *   exclusive: <T>(fn: () => Promise<T>) => Promise<T>,   la cola de la base
 *   now: () => Date,
 * }} options
 */
export function createPhotos({ store, repos, exclusive, now }) {
  const unused = () => parseUnused(repos().meta.get(UNUSED_PHOTOS_KEY));
  function setUnused(next) {
    const text = Object.keys(next).length ? JSON.stringify(next) : null;
    if (text !== repos().meta.get(UNUSED_PHOTOS_KEY)) repos().meta.set(UNUSED_PHOTOS_KEY, text);
  }

  /** Guarda unos bytes ya revisados. Si la foto ya estaba, sus 30 días empiezan otra vez. */
  async function put(id, bytes) {
    if (!(await store.list()).includes(id)) await store.write(id, bytes);
    const { [id]: since, ...rest } = unused();
    if (since !== undefined) setUnused(rest);
  }

  return {
    /** Guarda una foto ya achicada. No la pone en ningún marcador. @returns {Promise<import('../api/contract.mjs').MarkerPhoto>} */
    async save(input) {
      const bytes = photoBytes(input?.bytes);
      const id = await photoId(bytes);
      const [photo] = cleanPhotos([{ id, width: input.width, height: input.height, sizeBytes: bytes.length }]);
      await exclusive(() => put(id, bytes));
      return photo;
    },

    /** Los bytes, o null si no está en este dispositivo. No pasa por la cola de la base. */
    read: async (id) => (isPhotoId(id) ? store.read(id) : null),

    /** Las fotos de unos marcadores, para el archivo de un mundo. Las que no están aquí no van. */
    async collect(markers) {
      const out = [];
      for (const id of new Set(markers.flatMap((m) => m.photos ?? []).map((p) => p.id))) {
        const bytes = await store.read(id);
        if (bytes) out.push({ id, bytes });
      }
      return out;
    },

    /**
     * Guarda las fotos que trae un archivo, después de revisar que cada una sea la que dice. Se llama antes de
     * cambiar los datos y con la cola tomada: si algo falla después, las que nadie usa se borran solas.
     * @param {Array<{ id: string, bytes: Uint8Array }>} photos
     */
    async receive(photos) {
      for (const { id, bytes } of photos) if ((await photoId(bytes)) !== id) throw new Error(t('Una foto del archivo está dañada.'));
      for (const { id, bytes } of photos) await put(id, bytes);
    },

    /** Borra las que ningún marcador usa desde hace más de 30 días, y anota las que se dejaron de usar. */
    async cleanUp() {
      const stored = await store.list();
      const at = now().getTime();
      const old = await exclusive(async () => {
        const used = repos().markers.usedPhotos();
        const before = unused();
        const next = Object.fromEntries(stored.filter((id) => !used.has(id)).map((id) => [id, Math.min(Number(before[id]) || at, at)]));
        setUnused(next);
        return Object.keys(next).filter((id) => at - next[id] > UNUSED_MS);
      });
      for (const id of old) {
        await exclusive(async () => {
          // Pudo volver a usarse, o a guardarse, mientras se borraban las demás.
          if (unused()[id] !== undefined && !repos().markers.usedPhotos().has(id)) await store.remove(id);
        });
      }
    },
  };
}
