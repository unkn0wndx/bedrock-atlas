// Que un archivo recién escrito llegue de verdad al disco. Windows confirma una escritura cuando
// todavía está en memoria: si se va la luz justo después de renombrar, el archivo puede quedar con el
// nombre bueno y vacío o a medias. Se llama antes de renombrar.

import { closeSync, fsyncSync, openSync } from 'node:fs';

/** Un disco lleno o que falla: lo que se escribió no está. */
const LOST = ['EIO', 'ENOSPC'];

/** @param {string} path archivo ya cerrado */
export function flushToDisk(path) {
  try {
    const fd = openSync(path, 'r+');
    try {
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
  } catch (error) {
    // Algunas carpetas de red o de la nube no lo permiten: ahí queda como antes, sin forzarlo.
    if (LOST.includes(error?.code)) throw error;
  }
}
