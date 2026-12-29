// Las fotos de los marcadores (ADR 0036) y de las estructuras (ADR 0042): qué se guarda de cada una y cómo se revisa.
// La base solo tiene la lista de cada uno; las imágenes son archivos aparte que nunca cambian, y su nombre sale de su contenido:
// la misma foto es el mismo archivo en todos los dispositivos, y con él se comprueba que llegó completa.
//
// Sin Node ni DOM. Achicar la foto y quitarle los metadatos es trabajo de la ventana (ui/src/map/photo-file.mjs).

import { MARKER_PHOTOS_MAX } from '../api/contract.mjs';
import { t } from '../i18n/index.mjs';

/** El lado más largo, en píxeles, y lo que se intenta que pese. */
export const PHOTO_SIDE = 2560;
export const PHOTO_GOAL_BYTES = 1024 * 1024;
/** Una más pesada no se guarda ni se acepta de un archivo. */
export const PHOTO_MAX_BYTES = 3 * 1024 * 1024;
/** Lo que se lee de otra versión de la app, que pudo permitir más de las que se pueden poner aquí. */
const READ_MAX = 24;

const ID_RE = /^[0-9a-f]{32}$/;
/** @returns {id is string} */
export const isPhotoId = (id) => typeof id === 'string' && ID_RE.test(id);

const at = (bytes, offset, text) => [...text].every((c, i) => bytes[offset + i] === c.charCodeAt(0));

/** Qué clase de imagen es, por sus primeros bytes; null si no es de las que se guardan. @returns {'webp'|'jpg'|null} */
export function photoKind(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 16) return null;
  if (at(bytes, 0, 'RIFF') && at(bytes, 8, 'WEBP')) return 'webp';
  return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff ? 'jpg' : null;
}

export const photoMime = (bytes) => (photoKind(bytes) === 'webp' ? 'image/webp' : 'image/jpeg');

/** Los bytes de una foto que se puede guardar. Acepta también un ArrayBuffer. @returns {Uint8Array} */
export function photoBytes(value) {
  const bytes = value instanceof ArrayBuffer ? new Uint8Array(value) : value;
  if (!photoKind(bytes)) throw new Error(t('La foto debe ser una imagen WebP o JPEG'));
  if (bytes.length > PHOTO_MAX_BYTES) throw new Error(t('La foto pesa demasiado (máximo {max} MB)', { max: PHOTO_MAX_BYTES / 1024 / 1024 }));
  return bytes;
}

/** El id de una foto: la mitad de su SHA-256. */
export async function photoId(bytes) {
  const hash = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes));
  return [...hash.subarray(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const damaged = () => new Error(t('Fotos: los datos no son válidos'));
const inRange = (n, max) => Number.isInteger(n) && n >= 1 && n <= max;

/**
 * La lista de fotos de un marcador o de una estructura, revisada. Falla si algo no se entiende. Una repetida cuenta una vez.
 * @param {unknown} value
 * @param {number} [max]
 * @returns {import('../api/contract.mjs').MarkerPhoto[]}
 */
export function cleanPhotos(value, max = READ_MAX) {
  if (value == null) return [];
  if (!Array.isArray(value)) throw damaged();
  const out = new Map();
  for (const photo of value) {
    if (photo === null || typeof photo !== 'object' || !isPhotoId(photo.id)) throw damaged();
    if (!inRange(photo.width, 20_000) || !inRange(photo.height, 20_000) || !inRange(photo.sizeBytes, PHOTO_MAX_BYTES)) throw damaged();
    out.set(photo.id, { id: photo.id, width: photo.width, height: photo.height, sizeBytes: photo.sizeBytes });
  }
  if (out.size > max) throw new Error(t('Se pueden poner hasta {max} fotos', { max }));
  return [...out.values()];
}

/** Lo que manda la ventana al guardar un marcador o una estructura. */
export const inputPhotos = (value) => cleanPhotos(value, MARKER_PHOTOS_MAX);

/** Para comparar dos listas; vacío si no hay fotos. */
export const photosText = (photos) => (photos?.length ? JSON.stringify(cleanPhotos(photos)) : '');

/**
 * Las fotos y su fecha, de una fila de la base o de un archivo. Unas que no se entienden (una versión más nueva)
 * van sin fecha, para que no borren las de los demás, y `photosUnread` lo dice.
 * @returns {{ photos: import('../api/contract.mjs').MarkerPhoto[], photosAt: string|null, photosUnread?: true }}
 */
export function readPhotos(photos, photosAt, parseDate = (v) => v) {
  if (photosAt == null) return { photos: [], photosAt: null };
  try {
    return { photos: cleanPhotos(typeof photos === 'string' ? JSON.parse(photos) : photos), photosAt: parseDate(photosAt) };
  } catch {
    return { photos: [], photosAt: null, photosUnread: true };
  }
}

/** Las fotos de una fila de la base (columnas photos y photos_at) y su fecha. */
export function storedPhotos(row) {
  const { photos, photosAt } = readPhotos(row.photos, row.photos_at);
  return { photos, photosAt };
}
