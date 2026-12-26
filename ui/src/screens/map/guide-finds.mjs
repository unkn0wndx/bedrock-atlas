// Lo que la búsqueda del mapa encuentra en la Guía, igual que la de Inicio: los temas de las guías
// del juego ("diamante" → a qué altura hay) y lo que hace la app. Funciones puras
// (guide-finds.test.mjs); la lista la dibuja MapSearch.jsx.

import { featureAvailable } from '../../../../core/guide/features.mjs';
import { searchGuide } from '../guide/feature-search.mjs';

/** Menos que en Inicio: aquí se busca sobre todo lo que hay en el mapa. */
const MAX_TOPICS = 4;
const FEW_TOPICS = 2;
const MAX_FEATURES = 2;
const MIN_LETTERS = 3;

const sameIntent = (a, b) => a.type === b.type && a.tool === b.tool && a.layer === b.layer;

/**
 * @param {string} text
 * @param {{
 *   caps: import('../../../../core/api/capabilities.mjs').Capabilities,
 *   gameVersion: string|null,
 *   commands?: { intent: object }[],
 *   placesFound?: boolean,
 * }} ctx  commands: lo que ya se ofrece abrir, para no repetirlo. placesFound: ya hay lugares que se llaman
 *   así; entonces van menos temas, y de las funciones solo las que también se llaman así.
 * @returns {{ topics: import('../guides/topics.mjs').Topic[], features: import('../../../../core/guide/features.mjs').Feature[] }}
 */
export function findInGuide(text, { caps, gameVersion, commands = [], placesFound = false }) {
  if (text.trim().length < MIN_LETTERS) return { topics: [], features: [] };
  const { topics, features, cardsFirst } = searchGuide(text, caps, placesFound ? FEW_TOPICS : MAX_TOPICS, gameVersion);
  const wanted = cardsFirst || (!placesFound && !topics.length) ? features : [];
  return {
    topics,
    features: wanted
      .filter((f) => featureAvailable(f, caps) && f.id !== 'search' && !commands.some((c) => f.open.intent && sameIntent(c.intent, f.open.intent)))
      .slice(0, MAX_FEATURES),
  };
}
