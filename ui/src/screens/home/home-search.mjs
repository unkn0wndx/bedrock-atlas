// El buscador de Inicio: con lo que ya resuelve la búsqueda del mapa (coordenadas y nombres de
// estructura, map/map-search.mjs) y la de la Guía (guide/feature-search.mjs). Los marcadores y las
// notas los da la base de datos (atlas.search.query). Funciones puras (home-search.test.mjs).

import { BIOMES, biomeLabel, biomesFor } from '../../map/biomes.mjs';
import { matchName, matchTypes, parseCoords } from '../../map/map-search.mjs';
import { STRUCTURE_TYPES, isListedType, typeInfo } from '../../map/structure-types.mjs';
import { findInside } from '../../map/map-finds.mjs';
import { matchName as nameMatch, splitWords } from '../../../../core/guides/search-text.mjs';
import { searchGuide, searchTerms } from '../guide/feature-search.mjs';
import { guessAnywhere } from '../guide/typo-guess.mjs';

const MAX_FEATURES = 5;
const FEW_FEATURES = 3;
const MAX_NEAREST = 3;
const MAX_TOPICS = 4;
/** Con menos letras, cualquier estructura o bioma coincide. */
const MIN_PLACE_LETTERS = 3;

const NETHER_TYPES = new Set(['fortress', 'bastion_remnant', 'ruined_portal_nether']);
const END_TYPES = new Set(['end_city']);

/** En qué dimensión se busca un tipo de estructura. */
export function dimOfType(type) {
  if (NETHER_TYPES.has(type)) return 'nether';
  return END_TYPES.has(type) ? 'end' : 'overworld';
}

/**
 * Estructuras (también por lo que tienen adentro: "elytra") y biomas que se pueden buscar con "Lo
 * más cercano".
 * @param {string} text
 * @param {string} genVersion
 * @returns {{ kind: 'structure'|'biome', id: string, want?: string, dim: 'overworld'|'nether'|'end', label: string }[]}
 */
export function nearestTargets(text, genVersion) {
  const words = searchTerms(text).join(' ');
  if (words.length < MIN_PLACE_LETTERS) return [];
  const types = matchTypes(words, Object.keys(STRUCTURE_TYPES()).filter(isListedType)).map((id) => ({ kind: 'structure', id, dim: dimOfType(id), label: typeInfo(id).label }));
  const inside = findInside(words, genVersion).map(({ id, want, dim, label }) => ({ kind: 'structure', id, want, dim, label }));
  const biomes = ['overworld', 'nether', 'end']
    .flatMap((dim) => biomesFor(dim, genVersion).map((id) => ({ kind: 'biome', id, dim, label: biomeLabel(id) })))
    .map((b) => ({ ...b, score: matchName(words, b.label, `${BIOMES()[b.id].other ?? ''} ${b.id.replaceAll('_', ' ')}`) }))
    .filter((b) => b.score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ score: _, ...b }) => b);
  return [...types, ...inside, ...biomes].slice(0, MAX_NEAREST);
}

/**
 * Lo que se encuentra sin ir a la base de datos.
 * @param {string} text
 * @param {{ world: import('../../../../core/api/contract.mjs').World|null, caps: import('../../../../core/api/capabilities.mjs').Capabilities }} ctx
 */
export function searchHome(text, { world, caps }) {
  const coords = parseCoords(text);
  if (coords) return { coords: world ? coords : null, features: [], topics: [], nearest: [], nearestFirst: false };
  const nearest = world ? nearestTargets(text, world.genVersion) : [];
  // Quien escribe "aldea" busca una aldea, no lo que la app hace con ellas.
  const nearestFirst = nearest.length > 0 && searchTerms(nearest[0].label).join(' ').startsWith(searchTerms(text).join(' '));
  const { features, topics } = searchGuide(text, caps, MAX_TOPICS, world?.gameVersion);
  return { coords: null, topics, features: features.slice(0, nearestFirst ? FEW_FEATURES : MAX_FEATURES), nearest, nearestFirst };
}

/**
 * «Quizás buscabas…»: lo escrito sin su error de dedo («aldeaa» → «aldea»), o null si está bien escrito o
 * si con eso tampoco sale nada.
 * @param {string} text
 * @param {Parameters<typeof searchHome>[1]} ctx
 */
export function guessHome(text, ctx) {
  if (parseCoords(text)) return null;
  return guessAnywhere(text, (other) => {
    const { features, topics, nearest } = searchHome(other, ctx);
    return features.length + topics.length + nearest.length > 0;
  });
}

/** matchName de search-text.mjs: coincide por el nombre. */
const BY_NAME = 3;

/**
 * Tus marcadores que se llaman como lo escrito, que van antes que lo demás: quien escribe «granja»
 * o «base principal» busca la suya. Con dos excepciones:
 * - Si lo escrito es el nombre o la situación de una función («me morí»), solo se le adelanta el que
 *   se llama igual: «Morí aquí» no es lo que se busca.
 * - Si hay un tema de las guías o una estructura con ese nombre («hierro», «aldea»), solo los que
 *   empiezan así: «Granja de hierro» va después de a qué altura hay hierro.
 * @param {import('../../../../core/api/contract.mjs').SearchResult[]} saved
 * @param {string} text
 * @param {ReturnType<typeof searchHome>} found
 */
export function splitSaved(saved, text, { features, topics, nearestFirst }) {
  const phrase = (s) => splitWords(s).join(' ');
  const written = phrase(text);
  const terms = searchTerms(text).join(' ');
  const forFeature = features.some((f) => [f.title, f.short, ...f.asks].some((s) => phrase(s) === written));
  const hasSubject = topics.length > 0 || nearestFirst;
  const matches = (name) => (hasSubject ? searchTerms(name).join(' ').startsWith(terms) : nameMatch(terms, name) === BY_NAME);
  const isNamed = (r) => r.kind === 'marker' && (phrase(r.title) === written || (!forFeature && matches(r.title)));
  return { named: saved.filter(isNamed), rest: saved.filter((r) => !isNamed(r)) };
}

/** Lo que se le pide a la base: sin las palabras que sobran ("dónde guardé mi hierro" → "hierro"). */
export function savedQuery(text) {
  return searchTerms(text).join(' ');
}
