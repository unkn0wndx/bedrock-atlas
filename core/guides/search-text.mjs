// Comparar lo que alguien escribe con un nombre, en cualquier idioma de la app: sin acentos ni
// mayúsculas, con principios de palabra ("lib enc") y en plural. Funciones puras.

/** Texto sin acentos ni mayúsculas, para comparar. */
export function foldText(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replaceAll('œ', 'oe')
    .replaceAll('æ', 'ae');
}

export const splitWords = (text) =>
  foldText(text)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

/** Cómo termina un plural (ya sin acentos) y su singular, en español, inglés, portugués y francés. */
const PLURALS = [
  ['s', ''],
  ['es', ''],
  ['x', ''],
  ['ies', 'y'],
  ['oes', 'ao'],
  ['aes', 'ao'],
  ['ais', 'al'],
  ['eis', 'el'],
  ['ois', 'ol'],
  ['aux', 'al'],
  ['ns', 'm'],
];
const MIN_SINGULAR = 3;

/** La palabra y lo que podría ser en singular: "aldeas" también busca "aldea". */
export function wordForms(word) {
  const singles = PLURALS.filter(([end]) => word.endsWith(end)).map(([end, one]) => word.slice(0, -end.length) + one);
  return [word, ...singles.filter((w) => w.length >= MIN_SINGULAR)];
}

/**
 * Qué tan bien coincide lo escrito: 3 por el nombre, 2 por otra palabra completa, 1 si otra solo
 * empieza igual, 0 nada. Todo lo escrito tiene que estar, en cualquier orden.
 * @param {string} text
 * @param {string} name
 * @param {string} [others]  otras palabras con las que se busca
 */
export function matchName(text, name, others = '') {
  const terms = splitWords(text).map(wordForms);
  if (!terms.length) return 0;
  const starts = (words) => terms.every((forms) => forms.some((f) => words.some((w) => w.startsWith(f))));
  const names = splitWords(name);
  if (starts(names)) return 3;
  const all = [...names, ...splitWords(others)];
  if (terms.every((forms) => forms.some((f) => all.includes(f)))) return 2;
  return starts(all) ? 1 : 0;
}

/** El nombre en inglés que usa el juego ("silk_touch"): se busca en todos los idiomas. */
export const idWords = (id) => id.replaceAll('_', ' ');
