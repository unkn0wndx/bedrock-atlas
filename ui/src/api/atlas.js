// Cliente de la API de la app para la interfaz.
//
// En escritorio usa `window.atlas`, que expone el preload de Electron (cada llamada va por IPC).
// En el navegador (desarrollo de la UI sin Electron) usa la versión en memoria con datos de ejemplo.
// Las pantallas importan `atlas` de aquí y nunca tocan `window.atlas` directo.

import { createMockAtlas } from './mock.js';

const fromPreload = typeof window !== 'undefined' ? window.atlas : undefined;

/** true si la app corre sin Electron, con datos de ejemplo que no se guardan. */
export const usingMock = !fromPreload;

export const atlas = fromPreload ?? createMockAtlas();
