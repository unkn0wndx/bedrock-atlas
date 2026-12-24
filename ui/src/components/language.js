// El idioma de la interfaz: el elegido en Ajustes o el del dispositivo (ADR 0021).
// Lo último elegido se recuerda aquí para dibujar bien desde el principio, sin esperar a los ajustes.

import { resolveLanguage, useLanguage } from '../../../core/i18n/index.mjs';

const STORAGE_LANGUAGE = 'atlas.language';

/**
 * Los idiomas del dispositivo, del preferido al último. En la PC los da Electron
 * (app/electron/preload.cjs): el navegador de adentro solo sabe el suyo.
 */
export const systemLanguages = () => globalThis.atlasSystem?.languages ?? globalThis.navigator?.languages ?? [];

export function rememberedLanguage() {
  try {
    return localStorage.getItem(STORAGE_LANGUAGE) ?? 'system';
  } catch {
    return 'system';
  }
}

export function rememberLanguage(choice) {
  try {
    localStorage.setItem(STORAGE_LANGUAGE, choice);
  } catch {
    // sin almacenamiento local, al abrir se usa el del dispositivo hasta leer los ajustes
  }
}

/** Pone el idioma y lo anota en <html lang>, para el lector de pantalla. Devuelve el que quedó. */
export async function applyLanguage(choice) {
  const id = await useLanguage(resolveLanguage(choice, systemLanguages()));
  document.documentElement.lang = id;
  return id;
}
