// Los botones del mapa que solo son un ícono, por su nombre: la Guía pone el ícono junto al nombre
// para que se reconozcan (con el dedo no hay forma de ver el nombre en el mapa). Funciones puras
// (button-names.test.mjs); los dibuja screens/guide/MapButtonText.jsx.

import { perLanguage, t } from '../../../core/i18n/index.mjs';

/** Nombre del botón → su ícono (llave de ICONS). */
export const MAP_BUTTONS = perLanguage(() => new Map([
  [t('Acercar'), 'plus'],
  [t('Alejar'), 'minus'],
  [t('Centrar en el spawn'), 'spawn'],
  [t('Ir a coordenadas'), 'goto'],
  [t('Medir distancia'), 'measure'],
  [t('Herramientas'), 'tools'],
  [t('Guardar foto del mapa'), 'camera'],
]));

const LETTER = /[\p{L}\p{N}]/u;

/**
 * Parte un texto donde empieza el nombre de cada botón, con las comillas que lo abren.
 * @param {string} text
 * @returns {{ text: string, icon: string|null }[]}  `icon` va antes de `text`
 */
export function splitButtonNames(text) {
  const starts = [];
  for (const [name, icon] of MAP_BUTTONS()) {
    const at = text.indexOf(name);
    if (at < 0 || LETTER.test(text[at - 1] ?? '') || LETTER.test(text[at + name.length] ?? '')) continue;
    const quote = /[«“]\s*$/u.exec(text.slice(0, at));
    starts.push({ at: at - (quote?.[0].length ?? 0), icon });
  }
  starts.sort((a, b) => a.at - b.at);
  const parts = [{ text: text.slice(0, starts[0]?.at), icon: null }, ...starts.map(({ at, icon }, i) => ({ text: text.slice(at, starts[i + 1]?.at), icon }))];
  return parts.filter((p) => p.text);
}
