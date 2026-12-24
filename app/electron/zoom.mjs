// Tamaño de toda la app en la PC: Ctrl +, Ctrl - y Ctrl 0, como en un navegador. La app no tiene menú
// (de ahí salían esas teclas), así que se atienden aquí. Se guarda en un archivo de los datos de la app
// y no en los ajustes: es de esta pantalla, y no debe viajar en los respaldos.
//
// Este archivo no importa Electron.

import { readFileSync, renameSync, writeFileSync } from 'node:fs';

export const ZOOM_FILE = 'window.json';
export const ZOOM_STEPS = Object.freeze([0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2]);

/**
 * Qué pide una tecla (el `input` de before-input-event), o null.
 * @param {{ type: string, key: string, code: string, control: boolean, shift: boolean, alt: boolean, meta: boolean }} input
 * @returns {'in'|'out'|'reset'|null}
 */
export function zoomCommand({ type, key, code, control, shift, alt, meta }) {
  // Con Alt es AltGr, que en muchos teclados escribe símbolos.
  if (type !== 'keyDown' || !control || alt || meta) return null;
  // Por su lugar: en el teclado francés, la tecla del 0 sin Mayús escribe "à".
  if (code === 'Digit0' || code === 'Numpad0') return 'reset';
  // En el teclado inglés, + y = son la misma tecla: no hace falta Mayús.
  if (key === '+' || (key === '=' && !shift)) return 'in';
  return key === '-' ? 'out' : null;
}

/** El tamaño que sigue. */
export function nextZoom(factor, command) {
  if (command === 'reset') return 1;
  if (command === 'in') return ZOOM_STEPS.find((step) => step > factor) ?? ZOOM_STEPS.at(-1);
  return ZOOM_STEPS.findLast((step) => step < factor) ?? ZOOM_STEPS[0];
}

/** El guardado, o 1 si no hay o no se entiende. */
export function readZoom(file) {
  try {
    const { zoom } = JSON.parse(readFileSync(file, 'utf8'));
    return ZOOM_STEPS.includes(zoom) ? zoom : 1;
  } catch {
    return 1;
  }
}

export function saveZoom(file, zoom) {
  try {
    writeFileSync(`${file}.tmp`, JSON.stringify({ zoom }));
    renameSync(`${file}.tmp`, file);
  } catch (err) {
    console.error('[atlas] No se pudo guardar el tamaño de la app:', err);
  }
}
