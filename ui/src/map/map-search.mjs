// Lo que la búsqueda del mapa resuelve sin ir a la base de datos: coordenadas escritas
// ("184 -96", "184, 70, -96") y nombres de tipos de estructura ("naufragio", "aldeas").
// Los marcadores y las notas los busca core/db/search.mjs. Funciones puras
// (map-search.test.mjs); la lista la dibuja screens/map/MapSearch.jsx.
//
// Un resultado (lo que recibe onPick) es:
//   { kind: 'coords', x, y, z }              ir a ese bloque de la dimensión que se ve
//   { kind: 'structure', item, distance }    una estructura que ya se ve en el mapa
//   { kind: 'marker'|'mark', ... }           un SearchResult del contrato
// Para buscar en todo el mundo ("lo más cercano"), agrega otro kind y ponlo en la sección de
// su tipo (typeSections): MapSearch.jsx dibuja `results` y `action` de cada sección.

import { STRUCTURE_TYPES, isListedType, typeInfo } from './structure-types.mjs';
import { distance } from './view.mjs';

/** El borde del mundo está a 30 millones de bloques. */
const MAX_COORD = 30_000_000;
/** Con menos letras, un nombre de tipo coincide con demasiadas cosas. */
const MIN_TYPE_LETTERS = 3;
const MAX_TYPES = 4;
const MAX_PER_TYPE = 5;

const NUMBER = /^[-+]?\d+(\.\d+)?$/;

/**
 * Coordenadas escritas de cualquier forma en la que se suelen copiar: "184 -96",
 * "184, 70, -96", "X 184 · Z -96", "184 ~ -96", "Posición: 184, 70, -96".
 * Con dos números son X y Z; con tres, X, Y y Z.
 * @param {string} text
 * @returns {{ x: number, y: number|null, z: number }|null}
 */
export function parseCoords(text) {
  if (typeof text !== 'string') return null;
  const parts = text
    .replace(/[\u2212\u2013]/g, '-')
    .replace(/^[^\d:~+-]*:/, '')
    .replace(/\b[xyz]\s*[:=]?\s*(?=[-+~\d])/gi, ' ')
    .split(/[\s,;·/()[\]]+/)
    .filter(Boolean);
  if (parts.length !== 2 && parts.length !== 3) return null;
  const [px, py, pz] = parts.length === 3 ? parts : [parts[0], '~', parts[1]];
  if (!NUMBER.test(px) || !NUMBER.test(pz) || !(py === '~' || NUMBER.test(py))) return null;
  const block = (s) => Math.floor(Number(s)) + 0;
  const x = block(px);
  const z = block(pz);
  if (Math.abs(x) > MAX_COORD || Math.abs(z) > MAX_COORD) return null;
  return { x, y: py === '~' ? null : block(py), z };
}

/** Texto sin acentos ni mayúsculas, para comparar. */
export function foldText(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/** Otros nombres con los que se busca un tipo. El del motor (en inglés) también sirve. */
const OTHER_NAMES = {
  desert_pyramid: 'pirámide',
  jungle_pyramid: 'pirámide jungla',
  pillager_outpost: 'torre',
  swamp_hut: 'casa pantano',
  monument: 'templo océano guardianes',
  mansion: 'illagers',
  stronghold: 'portal end',
  trial_chambers: 'pruebas',
  mineshaft: 'minas',
  shipwreck: 'barco hundido',
  ancient_city: 'warden',
  ocean_ruin: 'océano',
};
const SMALL_WORDS = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'en', 'un', 'una', 'the', 'of']);

const wordsOf = (text) =>
  foldText(text)
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !SMALL_WORDS.has(w));

/** La palabra y su singular: "aldeas" también busca "aldea", y "mansiones", "mansion". */
function forms(word) {
  const out = [word];
  if (word.length > 4 && word.endsWith('es')) out.push(word.slice(0, -2));
  if (word.length > 3 && word.endsWith('s')) out.push(word.slice(0, -1));
  return out;
}

const matchesAll = (terms, words) => terms.every((t) => forms(t).some((f) => words.some((w) => w.startsWith(f))));

/**
 * Qué tan bien coincide lo escrito con un nombre: 2 por el nombre mismo, 1 por otras palabras
 * con las que se busca, 0 nada. Sin acentos ni mayúsculas, en cualquier orden y con plurales.
 * @param {string} text
 * @param {string} label
 * @param {string} [others]
 */
export function matchName(text, label, others = '') {
  const terms = wordsOf(text);
  if (!terms.length) return 0;
  const words = wordsOf(label);
  if (matchesAll(terms, words)) return 2;
  return matchesAll(terms, [...words, ...wordsOf(others)]) ? 1 : 0;
}

/** Otras palabras con las que se busca un tipo de estructura, con el nombre del motor. */
export function otherTypeNames(type) {
  return `${OTHER_NAMES[type] ?? ''} ${type.replaceAll('_', ' ')}`;
}

/**
 * Tipos de estructura cuyo nombre coincide con lo escrito: primero los que coinciden por su
 * nombre en español y después los que lo hacen por otro nombre.
 * @param {string} text
 * @param {string[]} types
 * @returns {string[]}
 */
export function matchTypes(text, types) {
  const terms = wordsOf(text);
  if (terms.join('').length < MIN_TYPE_LETTERS) return [];
  const matches = types.map((type) => ({ type, score: matchName(text, typeInfo(type).label, otherTypeNames(type)) }));
  return [...matches.filter((m) => m.score === 2), ...matches.filter((m) => m.score === 1)].map((m) => m.type);
}

/**
 * Las estructuras de un tipo que ya se ven, de la más cercana a la más lejana del centro.
 * @param {import('./marks.mjs').StructureItem[]} items
 * @param {string} type
 * @param {{ x: number, z: number }|null} center
 */
export function visibleOfType(items, type, center) {
  return items
    .filter((it) => it.type === type)
    .map((item) => ({ kind: /** @type {const} */ ('structure'), item, distance: center ? distance(item.x, item.z, center.x, center.z) : 0 }))
    .sort((a, b) => a.distance - b.distance);
}

/**
 * Una sección por cada tipo que coincide con lo escrito.
 * @param {string} text
 * @param {{
 *   types: string[], enabled: Set<string>, farTypes: Set<string>,
 *   items: import('./marks.mjs').StructureItem[], center: { x: number, z: number }|null,
 * }} map  lo que hay en el mapa: tipos de la dimensión, los prendidos, los que se ven solo de
 *   cerca y las estructuras a la vista
 * @returns {{ type: string, label: string, state: 'visible'|'none'|'far'|'hidden'|'elsewhere',
 *   note: string|null, action: 'show-type'|null, results: object[], total: number }[]}
 */
export function typeSections(text, { types, enabled, farTypes, items, center }) {
  const here = new Set(types);
  const sections = matchTypes(text, types).map((type) => {
    const label = typeInfo(type).label;
    const all = visibleOfType(items, type, center);
    const base = { type, label, note: null, action: null, results: all.slice(0, MAX_PER_TYPE), total: all.length };
    if (all.length) {
      const extra = all.length - base.results.length;
      return { ...base, state: /** @type {const} */ ('visible'), note: extra ? `Y ${extra} más en esta parte del mapa.` : null };
    }
    if (!enabled.has(type)) return { ...base, state: /** @type {const} */ ('hidden'), note: 'Está oculto en el mapa.', action: /** @type {const} */ ('show-type') };
    if (farTypes.has(type)) return { ...base, state: /** @type {const} */ ('far'), note: 'Acércate para ver dónde hay.' };
    return { ...base, state: /** @type {const} */ ('none'), note: 'No hay en esta parte del mapa: aléjate o muévete.' };
  });
  // Un tipo que existe pero en otra dimensión: mejor decirlo que "sin resultados".
  const labels = new Set(sections.map((s) => s.label));
  const others = Object.keys(STRUCTURE_TYPES).filter((t) => !here.has(t) && isListedType(t));
  for (const type of types.length ? matchTypes(text, others) : []) {
    const label = typeInfo(type).label;
    if (labels.has(label)) continue;
    labels.add(label);
    sections.push({ type, label, state: 'elsewhere', note: 'No hay en esta dimensión.', action: null, results: [], total: 0 });
  }
  return sections.slice(0, MAX_TYPES);
}

/** Nombre de un resultado de la base de datos: una nota lleva el nombre de su estructura en español. */
export function resultTitle(r) {
  return r.kind === 'mark' && r.type ? typeInfo(r.type).label : r.title;
}

/** Quita de los resultados de la base las estructuras que ya salen en una sección de tipo. */
export function withoutListed(found, sections) {
  const listed = new Set(sections.flatMap((s) => s.results.filter((r) => r.kind === 'structure').map((r) => `${r.item.type}|${r.item.x}|${r.item.z}`)));
  return found.filter((r) => r.kind !== 'mark' || !listed.has(`${r.type}|${r.x}|${r.z}`));
}
