// Lo que hay dentro de las guías del juego, para llegar directo desde el buscador de Inicio:
// "hierro" abre la altura del hierro, y "curación", esa poción. Sale de los datos de cada guía:
// no hay nada que mantener aquí cuando una guía crece (topics.test.mjs).

import { TRIPS } from '../../../../core/guides/adventure/trips.mjs';
import { ENCHANTMENTS, ITEMS } from '../../../../core/guides/enchanting/data.mjs';
import { ORES } from '../../../../core/guides/mining/ores.mjs';
import { EFFECTS } from '../../../../core/guides/potions/index.mjs';
import { gameGuide } from '../../../../core/guides/registry.mjs';
import { JOBS, WANDERING_TRADER } from '../../../../core/guides/villagers/jobs.mjs';
import { GOALS } from '../../../../core/guides/villagers/search.mjs';
import { matchName } from '../../map/map-search.mjs';

/**
 * @typedef {object} Topic
 * @property {import('../../../../core/guides/registry.mjs').GuideId} guide
 * @property {object} params  con lo que se abre la guía (GuideProps)
 * @property {string} title
 * @property {string} meta    qué es, debajo del título
 * @property {string} name    por lo que se busca
 * @property {string} words   otras palabras; cuentan menos
 */

const english = (id) => id.replaceAll('_', ' ');
const topic = (guide, params, title, name, words, meta = gameGuide(guide).title) => ({ guide, params, title, meta, name, words });

/** @type {readonly Topic[]} */
export const TOPICS = Object.freeze([
  ...EFFECTS.map((e) => topic('potions', { effect: e.id }, e.potion, `${e.potion} ${e.label}`, english(e.id))),
  ...ORES.map((o) => topic('mining', { ore: o.id }, `A qué altura hay ${o.noun}`, `${o.label} minar altura`, english(o.id))),
  ...TRIPS.map((t) => topic('adventure', { trip: t.id }, t.title, t.title, `${t.gain} ${english(t.id)}`)),
  ...Object.entries(ITEMS).map(([id, item]) =>
    topic('enchanting', { item: id }, `Encantar ${item.piece}`, `Encantar ${item.name}`, `${item.accepts.map((e) => ENCHANTMENTS[e].name).join(' ')} ${english(id)}`),
  ),
  ...GOALS.map((g) => topic('villagers', { want: g.id }, g.label, g.label, g.other ?? '', g.id === 'emerald' ? 'Qué te compran los aldeanos' : 'Qué aldeano lo vende')),
  ...[...JOBS, WANDERING_TRADER].map((j) => topic('villagers', { job: j.id }, `${j.name}, el oficio`, j.name, english(j.id))),
]);

const MIN_LETTERS = 3;

/**
 * Los temas que coinciden: primero por su nombre y, de esos, los que empiezan así y los más cortos.
 * @param {string} words  lo que se busca, ya sin las palabras que sobran
 * @param {number} max
 * @param {(topic: Topic) => boolean} [wanted]
 * @returns {Topic[]}
 */
export function searchTopics(words, max, wanted = () => true) {
  if (words.length < MIN_LETTERS) return [];
  const [first] = words.split(' ');
  const scoreOf = (t) => {
    const match = matchName(words, t.name, t.words);
    return match && match * 2 + (matchName(first, t.name.split(' ')[0]) ? 1 : 0);
  };
  return TOPICS.map((t, i) => ({ t, i, score: scoreOf(t) }))
    .filter((x) => x.score > 0 && wanted(x.t))
    .sort((a, b) => b.score - a.score || a.t.name.length - b.t.name.length || a.i - b.i)
    .slice(0, max)
    .map((x) => x.t);
}
