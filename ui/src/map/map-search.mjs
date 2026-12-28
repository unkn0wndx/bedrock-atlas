// Lo que la búsqueda del mapa resuelve sin ir a la base de datos: coordenadas escritas
// ("184 -96", "184, 70, -96"; las lee core/tools/coords.mjs) y nombres de tipos de estructura ("naufragio", "aldeas").
// Los marcadores y las notas los busca core/db/search.mjs. Funciones puras
// (map-search.test.mjs); la lista la dibuja screens/map/MapSearch.jsx.
//
// Un resultado (lo que recibe onPick) es:
//   { kind: 'coords', x, y, z }              ir a ese bloque de la dimensión que se ve
//   { kind: 'structure', item, distance }    una estructura que ya se ve en el mapa
//   { kind: 'marker'|'mark', ... }           un SearchResult del contrato
// Los biomas y las herramientas que también salen están en map-finds.mjs.

import { seedDoubt } from './real-text.mjs';
import { STRUCTURE_TYPES, isListedType, typeInfo } from './structure-types.mjs';
import { distance } from './view.mjs';
import { foldText, wordForms } from '../../../core/guides/search-text.mjs';
import { parseCoords } from '../../../core/tools/coords.mjs';
import { perLanguage, t } from '../../../core/i18n/index.mjs';

export { foldText, parseCoords };

const NETHER_TYPES = new Set(['fortress', 'bastion_remnant', 'ruined_portal_nether']);
const END_TYPES = new Set(['end_city', 'end_gateway']);

/** La dimensión de un tipo de estructura. */
export function dimOfType(type) {
  if (NETHER_TYPES.has(type)) return 'nether';
  return END_TYPES.has(type) ? 'end' : 'overworld';
}

/** Dónde está un tipo que no es de la dimensión que se ve. */
const IN_DIM = perLanguage(() => ({ overworld: t('Está en la superficie.'), nether: t('Está en el Nether.'), end: t('Está en el End.') }));

/** Con menos letras, un nombre de tipo coincide con demasiadas cosas. */
const MIN_TYPE_LETTERS = 3;
const MAX_TYPES = 4;
const MAX_PER_TYPE = 5;

/** Otros nombres con los que se busca un tipo. El del motor (en inglés) también sirve. */
const OTHER_NAMES = perLanguage(() => ({
  desert_pyramid: t('pirámide'),
  jungle_pyramid: t('pirámide jungla'),
  pillager_outpost: t('torre'),
  swamp_hut: t('casa pantano'),
  monument: t('templo océano guardianes'),
  mansion: t('illagers'),
  stronghold: t('portal end'),
  trial_chambers: t('pruebas'),
  mineshaft: t('minas'),
  shipwreck: t('barco hundido'),
  ancient_city: t('warden'),
  ocean_ruin: t('océano'),
}));
/** Las que sobran en cualquiera de los idiomas de la app. */
const SMALL_WORDS = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'en', 'un', 'una', 'the', 'of', 'le', 'les', 'l', 'd', 'du', 'des', 'do', 'da', 'dos', 'das']);

const wordsOf = (text) =>
  foldText(text)
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !SMALL_WORDS.has(w));

const matchesAll = (terms, words) => terms.every((term) => wordForms(term).some((f) => words.some((w) => w.startsWith(f))));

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
  return `${OTHER_NAMES()[type] ?? ''} ${type.replaceAll('_', ' ')}`;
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
 * Las estructuras de un tipo que ya se ven, de la más cercana a la más lejana.
 * @param {import('./marks.mjs').StructureItem[]} items
 * @param {string} type
 * @param {{ x: number, z: number }|null} center  desde dónde se mide: "Tú" o el centro del mapa (measureFrom, zone-text.mjs)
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
 *   items: import('./marks.mjs').StructureItem[], center: { x: number, z: number }|null, onlyMarked?: boolean,
 * }} map  lo que hay en el mapa: tipos de la dimensión, los prendidos, los que se ven solo de
 *   cerca y las estructuras a la vista. center: desde dónde se mide, "Tú" o el centro del mapa.
 *   onlyMarked: un mundo hecho a mano, solo se ven las marcadas
 * @returns {{ type: string, dim: 'overworld'|'nether'|'end', label: string,
 *   state: 'visible'|'none'|'far'|'hidden'|'elsewhere', note: string|null,
 *   action: 'show-type'|'find'|null, results: object[], total: number }[]}
 *   action 'find': buscar el más cercano, en `dim`
 */
export function typeSections(text, { types, enabled, farTypes, items, center, onlyMarked = false }) {
  const here = new Set(types);
  const others = types.length ? matchTypes(text, Object.keys(STRUCTURE_TYPES()).filter((type) => !here.has(type) && isListedType(type))) : [];
  // El de otra dimensión puede llamarse igual que uno de aquí (los portales en ruinas): se dice el
  // de aquí.
  const labelOf = (type) => typeInfo(type).label;
  const sameHere = types.filter((type) => others.some((o) => labelOf(o) === labelOf(type)));
  const sections = [...new Set([...matchTypes(text, types), ...sameHere])].map((type) => {
    const label = typeInfo(type).label;
    const all = visibleOfType(items, type, center);
    const base = { type, dim: dimOfType(type), label, note: null, action: null, results: all.slice(0, MAX_PER_TYPE), total: all.length };
    if (all.length) {
      const extra = all.length - base.results.length;
      return { ...base, state: /** @type {const} */ ('visible'), note: extra ? t('Y {extra} más en esta parte del mapa.', { extra }) : null };
    }
    if (!enabled.has(type)) return { ...base, state: /** @type {const} */ ('hidden'), note: t('Está oculto en el mapa.'), action: /** @type {const} */ ('show-type') };
    if (onlyMarked) return { ...base, state: /** @type {const} */ ('none'), note: seedDoubt(), action: /** @type {const} */ ('find') };
    if (farTypes.has(type)) return { ...base, state: /** @type {const} */ ('far'), note: t('Acércate para ver dónde hay.'), action: /** @type {const} */ ('find') };
    return { ...base, state: /** @type {const} */ ('none'), note: t('No hay en esta parte del mapa: aléjate o muévete.'), action: /** @type {const} */ ('find') };
  });
  // Un tipo que existe pero en otra dimensión: mejor decirlo que "sin resultados".
  const labels = new Set(sections.map((s) => s.label));
  for (const type of others) {
    const label = typeInfo(type).label;
    if (labels.has(label)) continue;
    labels.add(label);
    const dim = dimOfType(type);
    sections.push({ type, dim, label, state: 'elsewhere', note: IN_DIM()[dim], action: 'find', results: [], total: 0 });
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

/**
 * Lo que salió con la palabra corregida y no había salido con la escrita.
 * @param {import('../../../core/api/contract.mjs').SearchResult[]} more
 * @param {import('../../../core/api/contract.mjs').SearchResult[]} already
 */
export function notYetFound(more, already) {
  const key = (r) => `${r.kind}|${r.markerId ?? r.type}|${r.dim}|${r.x}|${r.z}`;
  const had = new Set(already.map(key));
  return more.filter((r) => !had.has(key(r)));
}
