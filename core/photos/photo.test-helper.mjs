// Fotos de mentira para las pruebas: con la cabecera de verdad y el resto distinto en cada una.

import { photoId } from './format.mjs';

/** Unos bytes que pasan por WebP. Con otro `seed`, otra foto. */
export function sampleWebp(seed = 1, size = 400) {
  const bytes = Uint8Array.from({ length: size }, (_, i) => (i * 13 + seed * 7) & 0xff);
  bytes.set([0x52, 0x49, 0x46, 0x46, size & 0xff, size >> 8, 0, 0, 0x57, 0x45, 0x42, 0x50]);
  bytes[12] = seed;
  return bytes;
}

export function sampleJpeg(seed = 1, size = 400) {
  const bytes = sampleWebp(seed, size);
  bytes.set([0xff, 0xd8, 0xff, 0xe0]);
  return bytes;
}

/** La foto como la guarda un marcador, y sus bytes. */
export async function samplePhoto(seed = 1, size = 400) {
  const bytes = sampleWebp(seed, size);
  return { photo: { id: await photoId(bytes), width: 640, height: 480, sizeBytes: size }, bytes };
}
