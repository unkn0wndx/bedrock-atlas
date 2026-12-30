import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanChoices, knownItem } from '../../../../core/guides/enchanting/choices.mjs';
import { tripById } from '../../../../core/guides/adventure/plan.mjs';
import { goalById } from '../../../../core/guides/achievements/goals.mjs';
import { farmById } from '../../../../core/guides/farms/data.mjs';
import { colorById, kinById } from '../../../../core/guides/horses/data.mjs';
import { VIEWS as HORSE_VIEWS } from '../../../../core/guides/horses/plan.mjs';
import { lootItem } from '../../../../core/guides/loot/items.mjs';
import { LOOT_VIEWS } from '../../../../core/guides/loot/memory.mjs';
import { isMiningChoice } from '../../../../core/guides/mining/advice.mjs';
import { blockById, pickById } from '../../../../core/guides/pickaxes/data.mjs';
import { effectById } from '../../../../core/guides/potions/index.mjs';
import { GAME_GUIDES } from '../../../../core/guides/registry.mjs';
import { cleanVillagers, openWith } from '../../../../core/guides/villagers/memory.mjs';
import { TOPICS, searchTopics } from './topics.mjs';

/** Si la guía entiende esos params. */
const OPENS = {
  loot: ({ item, view }) => (view ? LOOT_VIEWS.includes(view) : lootItem(item)),
  horses: ({ color, kin, view }) => (view ? HORSE_VIEWS.includes(view) : color ? colorById(color) : kinById(kin)),
  farms: ({ farm }) => farmById(farm),
  achievements: ({ goal }) => goalById(goal),
  potions: ({ effect }) => effectById(effect),
  mining: ({ ore }) => isMiningChoice(ore),
  pickaxes: ({ pick, block }) => (pick ? pickById(pick) : blockById(block)),
  adventure: ({ trip }) => tripById(trip),
  enchanting: ({ item }) => knownItem(item) && cleanChoices({ item }).item === item,
  villagers: ({ want, job, view }) => {
    const s = openWith(cleanVillagers(null), { want, job, view });
    if (view) return s.view === view;
    return want ? s.want === want : s.view === 'jobs' && s.job === job;
  },
  whatsnew: () => true,
};

test('cada guía del juego tiene temas, y todos se abren', () => {
  for (const { id } of GAME_GUIDES()) assert.ok(TOPICS().some((t) => t.guide === id), `la guía ${id} no sale en el buscador: agrégala en topics.mjs`);
  for (const t of TOPICS()) {
    assert.ok(OPENS[t.guide](t.params), `${t.title}: ${JSON.stringify(t.params)}`);
    assert.ok(t.title && t.meta, JSON.stringify(t));
    assert.doesNotMatch(`${t.title} ${t.name} ${t.words} ${t.inside}`, /undefined/);
  }
});

test('lo que alguien escribiría llega a su tema', () => {
  const first = (words) => searchTopics(words, 4)[0]?.params;
  assert.deepEqual(first('hierro'), { ore: 'iron' });
  assert.deepEqual(first('diamante'), { ore: 'diamond' });
  assert.deepEqual(first('diamantes'), { ore: 'diamond' }, 'en plural también');
  assert.deepEqual(first('pocion curacion'), { effect: 'healing' });
  assert.deepEqual(first('caída lenta'), { effect: 'slow_falling' });
  assert.deepEqual(first('wither'), { trip: 'wither' });
  assert.deepEqual(first('encantar espada'), { item: 'sword' });
  assert.deepEqual(first('perlas'), { want: 'ender_pearl' });
  assert.deepEqual(first('bibliotecario'), { job: 'librarian' });
  assert.ok(searchTopics('fortuna', 4).some((t) => t.params.item === 'pickaxe'));
});

test('también por lo que hace, por otro nombre o por el que tiene en inglés', () => {
  const first = (words) => searchTopics(words, 4)[0]?.params;
  const cases = [
    ['respirar', { effect: 'water_breathing' }],
    ['invisible', { effect: 'invisibility' }],
    ['velocidad', { effect: 'swiftness' }],
    ['veneno', { effect: 'poison' }],
    ['ojo ender', { trip: 'end' }],
    ['warden', { trip: 'ancient_city' }],
    ['esponja', { item: 'sponge' }],
    ['pigstep', { item: 'disc_pigstep' }],
    ['adventuring time', { goal: 'adventuring_time' }],
    ['logro atlantis', { goal: 'atlantis' }],
    ['netherite', { ore: 'ancient_debris' }],
    ['mending', { want: 'enchanted_book' }],
    ['silk touch', { want: 'enchanted_book' }],
    ['tridente', { item: 'trident' }],
    ['elytra', { item: 'elytra' }],
    ['curar aldeano zombi', { view: 'how' }],
    ['pico de hierro', { pick: 'iron' }],
    ['obsidiana', { block: 'obsidian' }],
    ['obsidian', { block: 'obsidian' }],
    ['todos los minerales', { ore: 'all' }],
    ['caballo negro', { color: 'black' }],
    ['mula', { kin: 'mule' }],
    ['caballo rapido', { view: 'stats' }],
    ['domar', { view: 'care' }],
    ['granja de hierro', { farm: 'iron' }],
    ['granja creepers', { farm: 'gunpowder' }],
    ['iron farm', { farm: 'iron' }],
    ['granja de arañas', { farm: 'spider' }],
    ['granja con caída', { farm: 'drop' }],
    ['granja sin caída', { farm: 'xp' }],
  ];
  for (const [words, params] of cases) assert.deepEqual(first(words), params, words);
  assert.ok(searchTopics('esponja', 4).some((t) => t.params.trip === 'monument'));
  assert.ok(searchTopics('elytra', 4).some((t) => t.guide === 'loot'), 'también dónde se consigue');
  assert.ok(searchTopics('élitros', 4).some((t) => t.params.item === 'elytra'));
  assert.ok(searchTopics('mending', 4).some((t) => t.guide === 'enchanting'));
  assert.ok(searchTopics('herrero', 4).every((t) => t.params.job));
});

test('con poco escrito o sin relación no sale nada', () => {
  assert.deepEqual(searchTopics('en', 4), []);
  assert.deepEqual(searchTopics('mori', 4), []);
  assert.deepEqual(searchTopics('respaldo', 4), []);
  assert.equal(searchTopics('diamante', 2).length, 2);
});
