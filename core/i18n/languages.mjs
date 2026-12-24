// Los idiomas de la app y cómo se elige uno a partir de los del sistema (ADR 0021).
// Sin DOM ni Node: lo usan la ventana, el proceso principal de la PC y el Worker del teléfono.

/**
 * @typedef {'es'|'en'|'pt-BR'|'fr'} LanguageId
 * @typedef {'system'|LanguageId} LanguageChoice   lo que se guarda en los ajustes
 */

/** En el orden en que se ofrecen. El nombre va en su propio idioma, para que cada quien lo reconozca. */
export const LANGUAGES = Object.freeze(
  /** @type {const} */ ([
    { id: 'es', name: 'Español', locale: 'es-MX' },
    { id: 'en', name: 'English', locale: 'en-US' },
    { id: 'pt-BR', name: 'Português (Brasil)', locale: 'pt-BR' },
    { id: 'fr', name: 'Français', locale: 'fr-FR' },
  ]),
);

/** El idioma en el que están escritos los textos dentro del código. */
export const SOURCE_LANGUAGE = 'es';
/** El que se usa si el dispositivo está en un idioma que la app no tiene. */
export const FALLBACK_LANGUAGE = 'en';

export const LANGUAGE_IDS = Object.freeze(LANGUAGES.map((l) => l.id));
export const LANGUAGE_CHOICES = Object.freeze(['system', ...LANGUAGE_IDS]);

const baseOf = (tag) => tag.split('-')[0];

/**
 * El primer idioma de la app que entiende quien usa el dispositivo. Sirve cualquier variante:
 * "es-419" y "es-ES" son español, y "pt-PT" es el portugués que hay.
 * @param {readonly string[]|null|undefined} preferred  idiomas del sistema, del preferido al último ("es-MX", "en")
 * @returns {LanguageId}
 */
export function matchLanguage(preferred) {
  for (const raw of preferred ?? []) {
    if (typeof raw !== 'string') continue;
    const tag = raw.trim().replace(/_/g, '-').toLowerCase();
    if (!tag) continue;
    const found = LANGUAGE_IDS.find((id) => id.toLowerCase() === tag) ?? LANGUAGE_IDS.find((id) => baseOf(id) === baseOf(tag));
    if (found) return found;
  }
  return FALLBACK_LANGUAGE;
}

/**
 * El idioma que toca: el elegido en los ajustes o, con "system" (o algo que no se conoce), el del dispositivo.
 * @param {string|null|undefined} choice
 * @param {readonly string[]|null|undefined} preferred
 * @returns {LanguageId}
 */
export function resolveLanguage(choice, preferred) {
  return LANGUAGE_IDS.includes(/** @type {any} */ (choice)) ? /** @type {LanguageId} */ (choice) : matchLanguage(preferred);
}
