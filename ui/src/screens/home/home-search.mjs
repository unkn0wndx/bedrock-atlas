// El buscador de Inicio: con lo que ya resuelve la búsqueda del mapa (coordenadas y nombres de
// estructura, map/map-search.mjs) y la de la Guía (guide/feature-search.mjs). Los marcadores y las
// notas los da la base de datos (atlas.search.query). Funciones puras (home-search.test.mjs).

import { FEATURES } from '../../../../core/guide/features.mjs';
import { BIOMES, biomeLabel, biomesFor } from '../../map/biomes.mjs';
import { foldText, matchName, matchTypes, parseCoords } from '../../map/map-search.mjs';
import { STRUCTURE_TYPES, isListedType, typeInfo } from '../../map/structure-types.mjs';
import { searchFeatures, searchTerms } from '../guide/feature-search.mjs';
import { searchTopics } from '../guides/topics.mjs';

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
 * Estructuras y biomas que se pueden buscar con "Lo más cercano".
 * @param {string} text
 * @param {string} genVersion
 * @returns {{ kind: 'structure'|'biome', id: string, dim: 'overworld'|'nether'|'end', label: string }[]}
 */
export function nearestTargets(text, genVersion) {
  const words = searchTerms(text).join(' ');
  if (words.length < MIN_PLACE_LETTERS) return [];
  const types = matchTypes(words, Object.keys(STRUCTURE_TYPES).filter(isListedType)).map((id) => ({ kind: 'structure', id, dim: dimOfType(id), label: typeInfo(id).label }));
  const biomes = ['overworld', 'nether', 'end']
    .flatMap((dim) => biomesFor(dim, genVersion).map((id) => ({ kind: 'biome', id, dim, label: biomeLabel(id) })))
    .map((b) => ({ ...b, score: matchName(words, b.label, `${BIOMES[b.id].other ?? ''} ${b.id.replaceAll('_', ' ')}`) }))
    .filter((b) => b.score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ score: _, ...b }) => b);
  return [...types, ...biomes].slice(0, MAX_NEAREST);
}

/**
 * Las funciones y, de las guías del juego, el tema exacto. Quien escribe "hierro" quiere su
 * altura, no la guía; quien escribe "pociones" quiere la guía, no una poción cualquiera.
 */
function featuresAndTopics(text, caps) {
  const words = searchTerms(text).join(' ');
  const found = searchFeatures(text, FEATURES, caps);
  const isGuide = (f) => f.category === 'guides' && matchName(words, `${f.title} ${f.short}`) === 2;
  const whole = new Set(found.filter(isGuide).map((f) => f.open.page));
  const topics = searchTopics(words, MAX_TOPICS, (t) => !whole.has(t.guide));
  const inside = new Set(topics.map((t) => t.guide));
  return { topics, features: found.filter((f) => f.category !== 'guides' || isGuide(f) || !inside.has(f.open.page)) };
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
  const nearestFirst = nearest.length > 0 && foldText(nearest[0].label).startsWith(searchTerms(text).join(' '));
  const { features, topics } = featuresAndTopics(text, caps);
  return { coords: null, topics, features: features.slice(0, nearestFirst ? FEW_FEATURES : MAX_FEATURES), nearest, nearestFirst };
}

/** Lo que se le pide a la base: sin las palabras que sobran ("dónde guardé mi hierro" → "hierro"). */
export function savedQuery(text) {
  return searchTerms(text).join(' ');
}
