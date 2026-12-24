// i18n: archivo sin textos
// En qué orden salen los resultados de la búsqueda del mapa, para que lo primero (lo que abre
// Enter) sea lo que se buscaba: el nombre exacto, el nombre parecido, los tipos que coinciden por
// otra palabra y, al final, lo que solo coincide por una nota. Compara nombres con matchName, igual
// que la búsqueda de Inicio. Funciones puras (search-order.test.mjs).

import { foldText, matchName, resultTitle } from '../../map/map-search.mjs';

const EXACT = 3;
const PARTIAL = 2;
const OTHER_WORDS = 1;

/**
 * Qué tan bien coincide lo escrito con un nombre: 3 exacto (sin acentos, mayúsculas ni plurales),
 * 2 parecido, 0 nada.
 * @param {string} query
 * @param {string} name
 */
export function nameScore(query, name) {
  const q = foldText(query).trim();
  const n = foldText(name).trim();
  if (!q) return 0;
  if (q === n) return EXACT;
  if (matchName(query, name) === 2) return matchName(name, query) === 2 ? EXACT : PARTIAL;
  // Los nombres en otro alfabeto no tienen palabras para matchName.
  return n.includes(q) ? PARTIAL : 0;
}

/**
 * @template {{ kind: string, title: string, type?: string }} S
 * @template {{ label: string, results: object[] }} T
 * @param {string} query
 * @param {S[]} saved      lo que encontró la base de datos (marcadores y notas)
 * @param {T[]} sections   typeSections()
 * @returns {{ blocks: ({ kind: 'saved', results: S[] } | { kind: 'type', section: T })[], notes: S[], first: object|null }}
 *   blocks: lo que coincide por su nombre, en orden. notes: lo que solo coincide por su nota.
 *   first: lo que abre Enter. Si hay un tipo con ese nombre pero ninguno a la vista, una nota no
 *   toma su lugar: es null.
 */
export function orderResults(query, saved, sections) {
  const scored = saved.map((r) => ({ r, score: nameScore(query, resultTitle(r)) }));
  const typed = sections.map((section) => ({ section, score: nameScore(query, section.label) || OTHER_WORDS }));
  const blocks = [];
  for (const score of [EXACT, PARTIAL, OTHER_WORDS]) {
    const results = scored.filter((s) => s.score === score).map((s) => s.r);
    if (results.length) blocks.push({ kind: /** @type {const} */ ('saved'), results });
    for (const s of typed) if (s.score === score) blocks.push({ kind: /** @type {const} */ ('type'), section: s.section });
  }
  const notes = scored.filter((s) => s.score === 0).map((s) => s.r);
  const named = blocks.flatMap((b) => (b.kind === 'saved' ? b.results : b.section.results));
  return { blocks, notes, first: named[0] ?? (sections.length ? null : notes[0] ?? null) };
}

/** Una nota de hasta este largo cabe entera en los dos renglones del resultado. */
const FITS = 60;
/** Letras que se dejan antes de lo que coincide: así se ve aunque el renglón se corte. */
const BEFORE = 16;

/**
 * El pedazo de una nota donde está lo que se buscó, recortado por palabras: "…con tres aldeanos".
 * Si la nota cabe entera, no se encuentra o ya está al principio, la nota tal cual.
 * @param {string|null} snippet
 * @param {string} query
 */
export function aroundMatch(snippet, query) {
  if (!snippet) return snippet;
  const text = snippet.replace(/\s+/g, ' ').trim();
  if (text.length <= FITS) return text;
  // foldText puede cambiar cuántas letras hay: se recuerda de cuál salió cada una.
  let folded = '';
  const from = [];
  for (let i = 0; i < text.length; i++) {
    const letter = foldText(text[i]);
    for (let j = 0; j < letter.length; j++) from.push(i);
    folded += letter;
  }
  const found = foldText(query)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((term) => startOfWord(folded, term))
    .filter((at) => at >= 0);
  if (!found.length) return text;
  const at = from[Math.min(...found)];
  if (at <= BEFORE) return text;
  const space = text.indexOf(' ', at - BEFORE - 1);
  const start = space >= 0 && space < at ? space + 1 : at;
  return `…${text.slice(start)}`;
}

/** Dónde empieza la primera palabra que empieza con `term` (la base busca así), o -1. */
function startOfWord(text, term) {
  for (let at = text.indexOf(term); at >= 0; at = text.indexOf(term, at + 1)) {
    if (at === 0 || !/[\p{L}\p{N}]/u.test(text[at - 1])) return at;
  }
  return -1;
}
