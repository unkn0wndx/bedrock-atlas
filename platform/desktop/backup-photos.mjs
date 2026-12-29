// Las fotos de los marcadores y las estructuras en los respaldos (ADR 0036). Van una sola vez cada una en la carpeta «Fotos», junto a
// los respaldos: como nunca cambian, sirven para todos y cada respaldo sigue pesando lo mismo.

import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { parseBackupName } from '../../core/backup/index.mjs';
import { photosIn } from '../../core/db/photos.mjs';
import { photoId } from '../../core/photos/format.mjs';
import { createDiskPhotoStore } from './photo-store.mjs';

/** Se llama igual en todos los idiomas, como la carpeta de los respaldos. */
export const BACKUP_PHOTOS_DIR = 'Fotos'; // i18n: no se ve

/** Una foto más nueva que esto no se borra: otra PC puede estar por terminar el respaldo que la usa. */
const KEEP_MS = 30 * 24 * 60 * 60_000;

const storeIn = (folder) => createDiskPhotoStore(join(folder, BACKUP_PHOTOS_DIR));

/** Copia las que faltan en `to`. Una dañada no se copia. @returns {Promise<number>} cuántas copió */
async function copyMissing(ids, from, to) {
  const there = new Set(await to.list());
  const missing = [...ids].filter((id) => !there.has(id));
  if (!missing.length) return 0;
  const here = new Set(await from.list());
  let copied = 0;
  for (const id of missing) {
    const bytes = here.has(id) ? await from.read(id) : null;
    if (!bytes || (await photoId(bytes)) !== id) continue;
    await to.write(id, bytes);
    copied++;
  }
  return copied;
}

/**
 * @typedef {import('../../core/photos/store.mjs').PhotoStore} PhotoStore
 */

/** Lleva a la carpeta de respaldos las fotos que se usan y todavía no están ahí. @param {Iterable<string>} used @param {PhotoStore} store */
export const savePhotosTo = (folder, used, store) => copyMissing(used, store, storeIn(folder));

/** Trae de los respaldos las que se usan y ya no están en esta PC. Si una carpeta no se puede leer, sigue con la otra. */
export async function bringPhotosFrom(folders, used, store) {
  let brought = 0;
  for (const folder of folders) brought += await copyMissing(used, storeIn(folder), store).catch(() => 0);
  return brought;
}

/** Las fotos que usa un respaldo. Falla si ahora no se puede leer. */
function photosOfBackup(path) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    return [...photosIn(db).keys()];
  } finally {
    db.close();
  }
}

/**
 * Borra de «Fotos» las que no usa ningún respaldo de esa carpeta, de esta PC ni de otra. Si uno solo no se puede
 * leer, no borra nada.
 * @param {string} folder
 * @param {{ used: Iterable<string>, now: Date }} options  used: las que usa la base de hoy
 */
export async function cleanBackupPhotos(folder, { used, now }) {
  const store = storeIn(folder);
  const current = new Set(used);
  const old = [];
  for (const id of await store.list()) {
    if (!current.has(id) && now.getTime() - ((await store.writtenAt(id)) ?? Infinity) > KEEP_MS) old.push(id);
  }
  if (!old.length) return;
  for (const name of readdirSync(folder)) {
    if (parseBackupName(name)) for (const id of photosOfBackup(join(folder, name))) current.add(id);
  }
  for (const id of old) if (!current.has(id)) await store.remove(id);
}
