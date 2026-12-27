// Prepara la foto de un marcador antes de guardarla (ADR 0036): la achica, la comprime en WebP (o JPEG, donde el
// navegador no sabe hacer WebP) y le quita la ubicación y los demás datos: al dibujarla de nuevo solo queda la imagen.

import { PHOTO_GOAL_BYTES, PHOTO_MAX_BYTES, PHOTO_SIDE } from '../../../core/photos/format.mjs';
import { t } from '../../../core/i18n/index.mjs';

/** El evento de `window` que avisa que ya no hace falta la foto que dejó la cámara (app/mobile/camera-photos.mjs). */
export const CAMERA_DONE = 'atlas:camera-done';

/** De la mejor a la peor: la primera que pese lo que se quiere, y si ninguna, la última. */
const QUALITIES = Object.freeze([0.9, 0.85, 0.8]);

/** El tamaño con que se guarda una imagen: su lado más largo mide `side` o menos. Nunca se agranda. */
export function fitSize(width, height, side = PHOTO_SIDE) {
  const k = Math.min(1, side / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}

/**
 * @param {{ width: number, height: number }} original
 * @param {(size: { width: number, height: number }) => (type: string, quality: number) => Promise<Blob|null>} draw
 *   dibuja la imagen de ese tamaño y da con qué comprimirla (aparte, para probarlo sin navegador)
 * @returns {Promise<{ blob: Blob, width: number, height: number }>}
 */
export async function compressPhoto(original, draw) {
  let type = 'image/webp';
  for (let side = PHOTO_SIDE; ; side = Math.floor(side * 0.75)) {
    const size = fitSize(original.width, original.height, side);
    const encode = draw(size);
    let blob = null;
    for (const quality of QUALITIES) {
      blob = await encode(type, quality);
      if (type === 'image/webp' && blob?.type !== type) {
        type = 'image/jpeg'; // donde no hay WebP, da otra cosa sin avisar (Safari, un PNG)
        blob = await encode(type, quality);
      }
      if (blob?.type !== type) throw new Error(t('No se pudo preparar la foto en este dispositivo.'));
      if (blob.size <= PHOTO_GOAL_BYTES) break;
    }
    if (blob.size <= PHOTO_MAX_BYTES) return { blob, ...size };
  }
}

/**
 * @param {File} file  la que eligió o tomó el usuario
 * @returns {Promise<{ blob: Blob, bytes: Uint8Array, width: number, height: number }>}
 */
export async function preparePhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    // <img> ya la gira según cómo se sostuvo el teléfono, y abre lo que el sistema sepa abrir (HEIC en el iPhone).
    const image = new Image();
    image.src = url;
    await image.decode().catch(() => {});
    const original = { width: image.naturalWidth, height: image.naturalHeight };
    if (!original.width || !original.height) throw new Error(t('No se pudo abrir «{name}». Prueba con una imagen JPG, PNG o WebP.', { name: file.name }));
    const photo = await compressPhoto(original, ({ width, height }) => {
      const canvas = Object.assign(document.createElement('canvas'), { width, height });
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error(t('No se pudo preparar la foto en este dispositivo.'));
      ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = '#fff'; // JPEG no tiene transparencia: sin esto, sale negro
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(image, 0, 0, width, height);
      return (type, quality) => new Promise((resolve) => canvas.toBlob(resolve, type, quality));
    });
    return { ...photo, bytes: new Uint8Array(await photo.blob.arrayBuffer()) };
  } finally {
    URL.revokeObjectURL(url);
  }
}
