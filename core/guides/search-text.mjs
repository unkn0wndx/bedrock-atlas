// Comparar lo que alguien escribe con un nombre, en cualquier idioma de la app: sin acentos ni
// mayúsculas, con principios de palabra ("lib enc") y en plural. Al final, los errores de dedo
// ("naufrajio"), que solo se usan cuando lo escrito no da nada. Funciones puras.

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

// ---------- errores de dedo ----------

/** Cuántos errores se perdonan en una palabra. En una corta, cualquier letra la vuelve otra. */
export const typosAllowed = (word) => (word.length >= 8 ? 2 : word.length >= 4 ? 1 : 0);

/**
 * Cuántas letras de más, de menos, cambiadas o volteadas con la de junto hay de una palabra a otra.
 * @param {string} a
 * @param {string} b
 * @param {number} max  si pasan de aquí se deja de contar y da `max + 1`
 */
export function typosBetween(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before = [];
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1] ? 0 : 1;
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + same);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], before[j - 2] + 1);
    }
    if (Math.min(...next) > max) return max + 1;
    [before, row] = [row, next];
  }
  return Math.min(row[b.length], max + 1);
}

/** Con menos letras, el principio de una palabra se parece a demasiadas. */
const MIN_START = 6;
/** Letras que se confunden porque suenan igual en alguno de los idiomas. */
const SAME_SOUND = ['bv', 'ckqsz', 'gj', 'iy'];
const soundsLike = (a, b) => a === b || SAME_SOUND.some((group) => group.includes(a) && group.includes(b));

/** Las palabras de unos textos: sin acentos → como se escriben. */
function wordsByFold(texts) {
  const words = new Map();
  for (const text of texts) {
    for (const [word] of String(text).toLocaleLowerCase().matchAll(/[\p{L}\p{M}\p{N}]+/gu)) {
      const [folded, more] = splitWords(word);
      if (folded && !more && !words.has(folded)) words.set(folded, word);
    }
  }
  return words;
}

/**
 * Lo que un buscador entiende, para saber si lo escrito trae un error de dedo.
 * @param {string[][]} names   los nombres de lo que se puede encontrar, por grupos: si dos se parecen
 *   igual a lo escrito, gana el del primer grupo
 * @param {string[]} [others]  lo demás con lo que se encuentra algo. Está bien escrito, pero no se propone
 */
export function vocabularyOf(names, others = []) {
  const groups = names.map(wordsByFold);
  const targets = [...new Map(groups.flatMap((words, group) => [...words].map(([folded, word]) => [folded, { folded, word, group }])).reverse()).values()];
  const known = [...new Set([...targets.map((x) => x.folded), ...others.flatMap(splitWords)])];
  return { targets, known };
}

/** La palabra bien escrita que más se parece, o null si ninguna se parece lo suficiente. */
function closestWord(word, { targets }) {
  const max = typosAllowed(word);
  if (!max) return null;
  const forms = wordForms(word).filter((f) => f === word || f.length >= 4);
  let best = null;
  for (const { folded, word: shown, group } of targets) {
    if (!typosAllowed(folded)) continue; // «sala» no es «ala»
    // De cuatro letras, con otra al principio ya es otra palabra: «gema» no es «tema».
    if (word.length === 4 && folded.length === 4 && !soundsLike(word[0], folded[0]) && word[0] !== folded[1]) continue;
    let typos = Math.min(...forms.map((f) => typosBetween(f, folded, max)));
    // A medio escribir: «naufraj». Pesa menos que una palabra completa.
    if (typos > max && word.length >= MIN_START && folded.length > word.length) {
      const start = Math.min(...[-1, 0, 1].map((d) => typosBetween(word, folded.slice(0, word.length + d), 1)));
      if (start <= 1) typos = max + 0.5;
    }
    if (typos > max + 0.5) continue;
    const rank = [typos, folded[0] === word[0] ? 0 : 1, group, Math.abs(folded.length - word.length)];
    const i = best ? rank.findIndex((v, k) => v !== best.rank[k]) : 0;
    if (!best || (i >= 0 && rank[i] < best.rank[i])) best = { shown, rank };
  }
  return best?.shown ?? null;
}

/**
 * Lo escrito con sus errores de dedo corregidos ("aldeaa del rio" → "aldea del rio"), o null si no
 * trae ninguno o si hay una palabra que no se parece a nada. Una palabra que el buscador ya entiende
 * nunca se cambia por otra parecida.
 * @param {string} text
 * @param {ReturnType<typeof vocabularyOf>} vocabulary
 * @param {{ whole?: boolean }} [opts]  whole: el principio de una palabra no cuenta como bien escrito
 *   («cuidad» es como empieza «cuidado», pero casi siempre es «ciudad»)
 */
export function fixTypos(text, vocabulary, { whole = false } = {}) {
  const isKnown = (word) => wordForms(word).some((f) => (whole ? vocabulary.known.includes(f) : vocabulary.known.some((w) => w.startsWith(f))));
  let fixed = 0;
  let lost = false;
  const out = String(text ?? '').replace(/[\p{L}\p{M}\p{N}]+/gu, (written) => {
    const words = splitWords(written);
    if (lost || !words.length || /\d/.test(written) || words.every(isKnown)) return written;
    const word = words.length === 1 ? closestWord(words[0], vocabulary) : null;
    if (word) fixed += 1;
    else lost = true;
    return word ?? written;
  });
  return fixed && !lost ? out.trim() : null;
}
