// Lo que hay dentro de las guías del juego, para llegar directo desde los buscadores de Inicio y de la Guía:
// "hierro" abre la altura del hierro, y "curación", esa poción. Sale de los datos de cada guía:
// no hay nada que mantener aquí cuando una guía crece (topics.test.mjs).

import { COLLECTIONS, SINGLES } from '../../../../core/guides/achievements/goals.mjs';
import { TRIPS } from '../../../../core/guides/adventure/trips.mjs';
import { ENCHANTMENTS, ITEMS } from '../../../../core/guides/enchanting/data.mjs';
import { FARMS } from '../../../../core/guides/farms/data.mjs';
import { COLORS as HORSE_COLORS, KIN as HORSE_KIN } from '../../../../core/guides/horses/data.mjs';
import { LOOT_ITEMS } from '../../../../core/guides/loot/items.mjs';
import { foundSince } from '../../../../core/guides/loot/plan.mjs';
import { inSentence } from '../../../../core/guides/names.mjs';
import { idWords, matchName } from '../../../../core/guides/search-text.mjs';
import { ALL_ORES, ORES } from '../../../../core/guides/mining/ores.mjs';
import { BLOCKS, PICKS } from '../../../../core/guides/pickaxes/data.mjs';
import { EFFECTS } from '../../../../core/guides/potions/index.mjs';
import { gameGuide } from '../../../../core/guides/registry.mjs';
import { JOBS, WANDERING_TRADER } from '../../../../core/guides/villagers/jobs.mjs';
import { GOALS } from '../../../../core/guides/villagers/search.mjs';
import { availability } from '../../../../core/guides/version.mjs';
import { perLanguage, t } from '../../../../core/i18n/index.mjs';

/**
 * @typedef {object} Topic
 * @property {import('../../../../core/guides/registry.mjs').GuideId} guide
 * @property {object} params  con lo que se abre la guía (GuideProps)
 * @property {string} title
 * @property {string} meta    qué es, debajo del título
 * @property {string} name    por lo que se busca
 * @property {string} words   otras palabras; cuentan menos
 * @property {string} [since]       primera versión que lo tiene (core/guides/version.mjs)
 * @property {string} [experiment]  desde cuándo está, solo con su experimento
 * @property {string} inside  lo que lleva adentro (los encantamientos de un objeto); cuenta todavía menos
 */

const topic = (guide, params, title, name, words, { meta = gameGuide(guide).title, inside = '', since, experiment } = {}) => ({ guide, params, title, meta, name, words: words.filter(Boolean).join(' '), inside, since, experiment });
/** Desde cuándo está, como lo dicen los datos de su guía. */
const from = ({ since, experiment }) => ({ since, experiment });

/** Los libros que alguien vende; los demás solo salen en cofres. */
const soldBooks = () => Object.entries(ENCHANTMENTS()).filter(([, e]) => e.source === 'common' || e.source === 'treasure');
/** El nombre de esos encantamientos, también el que tienen en inglés. */
const enchantWords = (list) => list.map(([id, e]) => `${e.name} ${idWords(id)}`).join(' ');
const otherWords = (list) => list.map(([, e]) => e.other ?? '').join(' ');

/** @type {() => readonly Topic[]} */
export const TOPICS = perLanguage(() => Object.freeze([
  ...EFFECTS().map((e) => topic('potions', { effect: e.id }, e.potion, `${e.potion} ${e.label}`, [idWords(e.id), e.other], from(e))),
  ...ORES().map((o) => topic('mining', { ore: o.id }, t('A qué altura hay {noun}', { noun: o.noun }), `${o.label} ${t('minar altura')}`, [idWords(o.id), o.other], from(o))),
  topic('mining', { ore: ALL_ORES }, t('Todos los minerales por altura'), t('Todos los minerales por altura'), ['all ores distribution chart', t('grafica tabla capas mejor')]),
  ...PICKS().map((p) => topic('pickaxes', { pick: p.id }, p.label, p.label, [idWords(p.id), 'pickaxe'], from(p))),
  ...BLOCKS().map((b) => topic('pickaxes', { block: b.id }, t('Con qué pico sale: {block}', { block: b.label }), b.label, [idWords(b.id), b.other, t('pico romper picar')], from(b))),
  ...TRIPS().map((trip) => topic('adventure', { trip: trip.id }, trip.title, trip.title, [trip.gain, idWords(trip.id), trip.other], from(trip))),
  ...Object.entries(ITEMS()).map(([id, item]) => {
    const accepts = item.accepts.map((e) => [e, ENCHANTMENTS()[e]]);
    return topic('enchanting', { item: id }, t('Encantar {piece}', { piece: item.piece }), t('Encantar {name}', { name: item.name }), [idWords(id), item.other], { ...from(item), inside: `${enchantWords(accepts)} ${otherWords(accepts)}` });
  }),
  ...GOALS().map((g) => {
    const books = g.items.includes('enchanted_book');
    return topic('villagers', { want: g.id }, g.label, g.label, [idWords(g.id), g.other, books && enchantWords(soldBooks())], {
      meta: g.id === 'emerald' ? t('Qué te compran los aldeanos') : t('Qué aldeano lo vende'),
      inside: books ? otherWords(soldBooks()) : '',
    });
  }),
  ...[...JOBS(), WANDERING_TRADER()].map((j) => topic('villagers', { job: j.id }, t('{name}, el oficio', { name: j.name }), j.name, [idWords(j.id)])),
  topic('villagers', { view: 'how' }, t('Curar a un aldeano zombi'), t('Curar a un aldeano zombi'), ['zombie villager cure', t('precios baratos descuento')]),
  ...HORSE_COLORS().map((c) => topic('horses', { color: c.id }, t('Cría de caballo de color {color}', { color: inSentence(c.label) }), `${t('Caballo')} ${c.label}`, ['horse breeding', c.other])),
  ...HORSE_KIN().map((k) => topic('horses', { kin: k.id }, k.label, k.label, [k.other])),
  topic('horses', { view: 'stats' }, t('Qué tan rápido es un caballo'), t('Caballo rápido'), ['horse speed jump health', t('velocidad salto corazones medir')]),
  topic('horses', { view: 'care' }, t('Domar y criar caballos'), t('Domar caballo'), ['horse tame breed armor food', t('silla comida armadura criar')]),
  ...FARMS().map((f) => topic('farms', { farm: f.id }, t('Granja: {name}', { name: inSentence(f.label) }), `${t('Granja')} ${f.label}`, [idWords(f.id), 'farm', f.other, f.gives], { since: f.since })),
  // De un libro cuenta más que es un libro: "velocidad" es primero la poción.
  ...LOOT_ITEMS().map((i) => topic('loot', { item: i.id }, i.name, i.match.enchant ? t('Libro de encantamientos') : i.name, [idWords(i.id), i.words], { meta: t('En qué cofres o criaturas sale'), since: foundSince(i.id), inside: i.name })),
  topic('loot', { view: 'trims' }, t('Plantillas de armadura'), t('Plantillas de armadura'), ['armor trim smithing template', t('acabados coleccion')]),
  ...[...COLLECTIONS(), ...SINGLES()].map((g) => topic('achievements', { goal: g.id }, g.title, `${t('Logro')} ${g.title}`, [g.en, g.words], { ...from(g), meta: t('Logro que depende de un lugar') })),
  topic('whatsnew', {}, t('Qué trajo cada versión'), t('Qué trajo cada versión'), [t('actualizar novedades')]),
]));

const MIN_LETTERS = 3;
/** Lo que cuenta algo que solo va adentro: menos que cualquier palabra propia (matchName). */
const INSIDE = 0.5;
/** Si empatan, primero la guía que lo explica completo y luego dónde encontrarlo o con qué pico sale. "Velocidad" sola es antes la poción que un caballo. */
const LAST = { loot: 0.1, pickaxes: 0.2, horses: 0.1 };

/**
 * Los temas que coinciden: primero por su nombre y, de esos, los que empiezan así y los más cortos.
 * @param {string} words  lo que se busca, ya sin las palabras que sobran
 * @param {number} max
 * @param {(topic: Topic) => boolean} [wanted]
 * @param {string|null} [version]  la del mundo: lo que no tiene va al final
 * @returns {Topic[]}
 */
export function searchTopics(words, max, wanted = () => true, version = null) {
  if (words.length < MIN_LETTERS) return [];
  const [first] = words.split(' ');
  const scoreOf = (entry) => {
    const match = matchName(words, entry.name, entry.words) || (matchName(words, entry.name, `${entry.words} ${entry.inside}`) ? INSIDE : 0);
    return match && match * 2 + (matchName(first, entry.name.split(' ')[0]) ? 1 : 0) - (LAST[entry.guide] ?? 0);
  };
  const rank = { yes: 0, experiment: 1, no: 2 };
  const missing = (entry) => rank[availability(entry, version)];
  return TOPICS().map((entry, i) => ({ t: entry, i, score: scoreOf(entry) }))
    .filter((x) => x.score > 0 && wanted(x.t))
    .sort((a, b) => b.score - a.score || a.t.name.length - b.t.name.length || a.i - b.i)
    .slice(0, max)
    .map((x) => x.t)
    .sort((a, b) => missing(a) - missing(b));
}

/**
 * Lo que va debajo del título: qué es y, si la versión del mundo no lo tiene, desde cuál llega.
 * @param {Topic} entry
 * @param {string|null} version
 */
export function topicMeta(entry, version) {
  const has = availability(entry, version);
  if (has === 'yes') return entry.meta;
  const values = { what: entry.meta, version: entry.since };
  return has === 'experiment' ? t('{what}. Existe desde la {version}; en la tuya, solo con su experimento.', values) : t('{what}. Tu mundo no lo tiene: existe desde la {version}.', values);
}
