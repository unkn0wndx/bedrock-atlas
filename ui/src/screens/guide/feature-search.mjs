// Buscar en la Guía y en Inicio como lo diría cualquiera: "me morí", "no sé dónde está mi casa",
// "necesito hierro". Compara sin acentos ni mayúsculas, con principios de palabra y plurales
// (core/guides/search-text.mjs), contra el nombre de la ficha, sus situaciones (`asks`) y sus
// otras palabras (`words`). Funciones puras (feature-search.test.mjs).

import { FEATURES, featureAvailable } from '../../../../core/guide/features.mjs';
import { matchName, splitWords } from '../../../../core/guides/search-text.mjs';
import { perLanguage, t } from '../../../../core/i18n/index.mjs';
import { searchTopics } from '../guides/topics.mjs';

/** Palabras que casi siempre sobran: solas no dicen qué se busca. */
const FILLER = perLanguage(
  () =>
    new Set(
      splitWords(
        t(
          'a al algo aqui asi busco buscar como con cual cuando de deje del donde el ella ellos en encontrar encuentro es esa ese eso esta estan este esto estoy fue guarde ha hacer hago hay la las le lo los me mi mis mio mucho muy necesito no nos o para pero poder por porque puedo puse que quiero se ser si sin sobre son su sus tengo tu tus un una unas uno unos va voy y ya yo||las palabras que sobran al buscar, como "quiero" o "dónde"',
        ),
      ),
    ),
);

/** Las que sobran también están bien escritas (typo-guess.mjs). */
export const fillerWords = () => [...FILLER()];

/**
 * Las palabras que dicen qué se busca. Si todas sobran ("cómo", "qué"), se usan tal cual.
 * @param {string} text
 */
export function searchTerms(text) {
  const all = splitWords(text);
  const key = all.filter((w) => !FILLER().has(w));
  return key.length ? key : all;
}

const hits = (terms, text) => terms.filter((term) => matchName(term, text) > 0).length;

/** Qué tan bien coincide una ficha; 0 si no. `phrase` es todo lo escrito, palabra por palabra. */
function scoreOf(feature, terms, filler, phrase) {
  const name = `${feature.title} ${feature.short}`;
  const inName = hits(terms, name);
  // La situación que más se parece: cuentan también las palabras cortas ("me", "mi", "dónde").
  const inAsk = Math.max(...feature.asks.map((ask) => hits(terms, ask) + 0.1 * filler.filter((w) => splitWords(ask).includes(w)).length));
  const found = terms.filter((term) => matchName(term, `${name} ${feature.asks.join(' ')}`, feature.words) > 0).length;
  if (!found || found * 2 < terms.length) return 0;
  const all = found === terms.length ? 1000 : 0;
  const same = [feature.title, ...feature.asks].some((name) => splitWords(name).join(' ') === phrase) ? 200 : 0;
  return all + same + found * 20 + (inName / terms.length) * 60 + (inAsk / terms.length) * 50;
}

/**
 * Las fichas que coinciden con lo escrito, de la mejor a la peor. Lo que esta plataforma no
 * tiene va al final: así se sabe que existe y que es de la PC.
 * @param {string} text
 * @param {readonly import('../../../../core/guide/features.mjs').Feature[]} features
 * @param {import('../../../../core/api/capabilities.mjs').Capabilities} caps
 */
export function searchFeatures(text, features, caps) {
  const terms = searchTerms(text);
  if (terms.join('').length < 2) return [];
  const written = splitWords(text);
  const filler = written.filter((w) => !terms.includes(w));
  const scored = features.map((feature, i) => ({ feature, i, score: scoreOf(feature, terms, filler, written.join(' ')) })).filter((s) => s.score > 0);
  // Si algo coincide completo, lo que coincide a medias solo estorba.
  const best = scored.some((s) => s.score >= 1000) ? scored.filter((s) => s.score >= 1000) : scored;
  const missing = (s) => (featureAvailable(s.feature, caps) ? 0 : 1);
  return best.sort((a, b) => missing(a) - missing(b) || b.score - a.score || a.i - b.i).map((s) => s.feature);
}

/** matchName: coincide por el nombre. */
const BY_NAME = 3;

/**
 * Las fichas y, de las guías del juego, el tema exacto. Quien escribe "hierro" quiere su altura,
 * no la guía; quien escribe "pociones" quiere la guía, no una poción cualquiera.
 * @param {string} text
 * @param {import('../../../../core/api/capabilities.mjs').Capabilities} caps
 * @param {number} maxTopics
 * @param {string|null} [version]  la del mundo abierto
 * @returns {{ features: import('../../../../core/guide/features.mjs').Feature[], topics: import('../guides/topics.mjs').Topic[], cardsFirst: boolean }}
 *   cardsFirst: lo escrito es el nombre de una ficha ("portales"), y los temas solo lo mencionan
 */
export function searchGuide(text, caps, maxTopics, version = null) {
  const words = searchTerms(text).join(' ');
  const found = searchFeatures(text, FEATURES(), caps);
  const named = (f) => matchName(words, `${f.title} ${f.short}`) === BY_NAME;
  const isGuide = (f) => f.category === 'guides' && named(f);
  const whole = new Set(found.filter(isGuide).map((f) => f.open.page));
  const topics = searchTopics(words, maxTopics, (topic) => !whole.has(topic.guide), version);
  const inside = new Set(topics.map((topic) => topic.guide));
  const features = found.filter((f) => f.category !== 'guides' || isGuide(f) || !inside.has(f.open.page));
  return { topics, features, cardsFirst: features.length > 0 && named(features[0]) };
}
