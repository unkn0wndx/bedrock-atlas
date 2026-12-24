// Los textos de la app en cada idioma (ADR 0021).
//
// El texto en español va en el código y es la llave: `t('Guardar')`. Los demás idiomas son
// diccionarios de ese texto a su traducción (en/, pt-BR/, fr/). `npm run i18n` dice qué falta, y
// una prueba falla si un texto no pasa por aquí o no está en todos los idiomas.
//
// - t('Bedrock {version} no está soportado', { version })   con datos
// - tn(n, '{n} mundo', '{n} mundos')                        con una cantidad
// - 'Otro||plataforma'                                      lo que va después de || no se muestra:
//                                                           separa textos iguales que se traducen distinto
// - const TEMAS = perLanguage(() => [t('Oscuro'), …])       un texto en una constante del módulo:
//                                                           se lee con TEMAS() y sigue al idioma
//
// Cada proceso (la ventana, el principal de Electron, el Worker del teléfono) carga su propio
// idioma con useLanguage() antes de mostrar algo. Sin llamarlo, los textos salen en español.

import { LANGUAGES, LANGUAGE_IDS, SOURCE_LANGUAGE } from './languages.mjs';

export * from './languages.mjs';

/** Cada idioma se carga solo cuando se usa. @type {Record<string, () => Promise<{ default: Record<string, string> }>>} */
const DICTIONARIES = {
  en: () => import('./en/index.mjs'),
  'pt-BR': () => import('./pt-BR/index.mjs'),
  fr: () => import('./fr/index.mjs'),
};

/** @type {import('./languages.mjs').LanguageId} */
let current = SOURCE_LANGUAGE;
/** @type {Record<string, string>|null} */
let dictionary = null;
/** El último idioma pedido: si se piden dos seguidos, gana el último aunque cargue antes el primero. */
let wanted = SOURCE_LANGUAGE;

/**
 * Carga un idioma y lo pone. Si no se puede cargar, se queda el que había.
 * @param {import('./languages.mjs').LanguageId} id
 * @returns {Promise<import('./languages.mjs').LanguageId>} el idioma que quedó puesto
 */
export async function useLanguage(id) {
  if (!LANGUAGE_IDS.includes(id)) throw new Error(`Idioma desconocido: "${id}"`);
  wanted = id;
  const loaded = id === SOURCE_LANGUAGE ? null : (await DICTIONARIES[id]()).default;
  if (wanted === id) {
    dictionary = loaded;
    current = id;
  }
  return current;
}

export const currentLanguage = () => current;

/** El código para Intl: "es-MX", "en-US"... */
export const currentLocale = () => LANGUAGES.find((l) => l.id === current).locale;

const withoutContext = (text) => {
  const i = text.indexOf('||');
  return i < 0 ? text : text.slice(0, i);
};

/** El texto en el idioma actual, todavía con sus {datos}. */
export const translated = (text) => dictionary?.[text] ?? withoutContext(text);

/**
 * Un texto en el idioma actual.
 * @param {string} text     en español, tal cual está en los diccionarios
 * @param {Record<string, string|number>} [values]  lo que va en cada {dato}
 */
export function t(text, values) {
  const out = translated(text);
  return values ? out.replace(/\{(\w+)\}/g, (whole, key) => (values[key] === undefined ? whole : String(values[key]))) : out;
}

/**
 * Un texto con una cantidad. En francés y portugués, 0 también va en singular.
 * @param {number} n
 * @param {string} one    '{n} mundo'
 * @param {string} many   '{n} mundos'
 * @param {Record<string, string|number>} [values]  otros datos, o `n` ya con formato
 */
export function tn(n, one, many, values) {
  const single = current === SOURCE_LANGUAGE ? n === 1 : pluralRules().select(n) === 'one';
  return t(single ? one : many, { n, ...values });
}

/**
 * Algo con textos que se arma una vez por idioma. Devuelve una función: `TEMAS()`.
 * @template T
 * @param {() => T} build
 * @returns {() => T}
 */
export function perLanguage(build) {
  let builtFor = null;
  /** @type {T} */
  let value;
  return () => {
    if (builtFor !== current) {
      value = build();
      builtFor = current;
    }
    return value;
  };
}

const pluralRules = perLanguage(() => new Intl.PluralRules(currentLocale()));
const numbers = perLanguage(() => new Intl.NumberFormat(currentLocale()));
const collator = perLanguage(() => new Intl.Collator(currentLocale()));
const lists = perLanguage(() => ({
  and: new Intl.ListFormat(currentLocale(), { type: 'conjunction' }),
  or: new Intl.ListFormat(currentLocale(), { type: 'disjunction' }),
}));

/** 12345 → "12,345" ("12 345" en francés) */
export const formatNumber = (n) => numbers().format(n);
/** Para ordenar nombres como se espera en el idioma actual. */
export const compareText = (a, b) => collator().compare(a, b);
/** ["a", "b", "c"] → "a, b y c" */
export const listAnd = (items) => lists().and.format(items);
/** ["a", "b", "c"] → "a, b o c" */
export const listOr = (items) => lists().or.format(items);
