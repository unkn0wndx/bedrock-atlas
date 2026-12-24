// Nombres del juego dentro de una frase.

import { SOURCE_LANGUAGE, currentLanguage } from '../i18n/index.mjs';

/**
 * Un nombre del juego a media frase. En español va en minúscula, y solo cambia la primera letra:
 * "vara de Blaze" conserva la suya. En los demás idiomas se queda como lo escribe el juego.
 */
export const inSentence = (name) => (currentLanguage() === SOURCE_LANGUAGE ? name.charAt(0).toLowerCase() + name.slice(1) : name);
