import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanChoices, knownItem } from '../../../../core/guides/enchanting/choices.mjs';
import { tripById } from '../../../../core/guides/adventure/plan.mjs';
import { oreById } from '../../../../core/guides/mining/ores.mjs';
import { effectById } from '../../../../core/guides/potions/index.mjs';
import { GAME_GUIDES } from '../../../../core/guides/registry.mjs';
import { cleanVillagers, openWith } from '../../../../core/guides/villagers/memory.mjs';
import { TOPICS, searchTopics } from './topics.mjs';

/** Si la guía entiende esos params. */
const OPENS = {
  potions: ({ effect }) => effectById(effect),
  mining: ({ ore }) => oreById(ore)?.id === ore,
  adventure: ({ trip }) => tripById(trip),
  enchanting: ({ item }) => knownItem(item) && cleanChoices({ item }).item === item,
  villagers: ({ want, job }) => {
    const s = openWith(cleanVillagers(null), { want, job });
    return want ? s.want === want : s.view === 'jobs' && s.job === job;
  },
};

test('cada guía del juego tiene temas, y todos se abren', () => {
  for (const { id } of GAME_GUIDES) assert.ok(TOPICS.some((t) => t.guide === id), `la guía ${id} no sale en el buscador: agrégala en topics.mjs`);
  for (const t of TOPICS) {
    assert.ok(OPENS[t.guide](t.params), `${t.title}: ${JSON.stringify(t.params)}`);
    assert.ok(t.title && t.meta, JSON.stringify(t));
    assert.doesNotMatch(`${t.title} ${t.name} ${t.words}`, /undefined/);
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

test('con poco escrito o sin relación no sale nada', () => {
  assert.deepEqual(searchTopics('en', 4), []);
  assert.deepEqual(searchTopics('mori', 4), []);
  assert.deepEqual(searchTopics('respaldo', 4), []);
  assert.equal(searchTopics('diamante', 2).length, 2);
});
