// Cliente de la API de la app para la interfaz.
//
// En escritorio usa `window.atlas`, que expone el preload de Electron (cada llamada va por IPC), y
// en el teléfono, el que arma app/mobile/main.mjs.
// En el servidor de desarrollo, sin Electron, usa la versión en memoria con datos de ejemplo. Solo
// ahí: la app publicada no la trae, porque abrir con mundos inventados parecería que se perdieron
// los del usuario. Si le falta `window.atlas`, `atlas` queda vacío y main.jsx lo dice (ADR 0005).
// Las pantallas importan `atlas` de aquí y nunca tocan `window.atlas` directo.

const fromPreload = typeof window !== 'undefined' ? window.atlas : undefined;

const sampleAtlas = async () => (await import('./mock.js')).createMockAtlas();

export const atlas = fromPreload ?? (import.meta.env?.DEV ? await sampleAtlas() : undefined);
