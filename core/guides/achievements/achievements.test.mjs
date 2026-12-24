import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lootItem } from '../loot/items.mjs';
import { gameGuide } from '../registry.mjs';
import { COLLECTIONS, DIMS, SINGLES, goalById } from './goals.mjs';
import { cleanDevice, cleanWorld, goalsAt, nextStop, openedGoal, pending, settle, stopsAt, toggleDone, toggleStop } from './progress.mjs';

const all = () => [...COLLECTIONS(), ...SINGLES()];

test('cada logro dice qué hacer y a dónde ir', () => {
  assert.equal(new Set(all().map((g) => g.id)).size, all().length);
  for (const g of all()) {
    assert.ok(g.title && g.en && g.how, g.id);
    assert.ok(g.stops ? g.stops.length >= g.need : g.places.length, g.id);
    if (g.guide) assert.ok(gameGuide(g.guide.id) && g.guide.label, g.id);
  }
  for (const g of SINGLES()) assert.ok(DIMS.includes(g.dim), g.id);
});

test('los que piden varios lugares son los de Bedrock', () => {
  assert.equal(goalById('adventuring_time').need, 17, 'en Java son todos los biomas');
  assert.equal(goalById('adventuring_time').stops.length, 55);
  assert.equal(goalById('adventuring_time').stops.filter((s) => s.easy).length, 17);
  assert.equal(goalById('seven_seas').stops.length, 9);
  assert.equal(goalById('hot_tourist').stops.length, 5);
  for (const s of goalById('smithing_style').stops) assert.ok(lootItem(s.loot), s.id);
  for (const g of COLLECTIONS()) assert.equal(new Set(g.stops.map((s) => s.id)).size, g.stops.length, g.id);
});

test('según la versión salen unos u otros', () => {
  const ids = (v) => goalsAt(v).singles.map((g) => g.id);
  assert.ok(!ids('26.60').includes('frostbite') && ids('26.70').includes('frostbite'));
  assert.equal(goalsAt(null).later, 0);
  assert.ok(goalsAt('1.20').later > 0);
  assert.ok(!stopsAt(goalById('adventuring_time'), '1.19').some((s) => s.id === 'cherry_grove'));
});

test('la parada que sigue es la primera que falta', () => {
  const seas = goalById('seven_seas');
  assert.equal(nextStop(seas, [], null).id, 'ocean');
  assert.equal(nextStop(seas, ['ocean'], null).id, 'deep_ocean');
  assert.equal(nextStop(seas, seas.stops.map((s) => s.id), null), null);
  const adventuring = goalById('adventuring_time');
  assert.equal(nextStop(adventuring, adventuring.stops.slice(20, 37).map((s) => s.id), null), null, 'con 17 ya no falta');
  assert.equal(pending(null, [])[0].id, 'ahoy');
  assert.equal(pending(null, ['ahoy'])[0].id, 'atlantis');
});

test('al completar las paradas se palomea el logro, y se quita si se quita una', () => {
  const device = cleanDevice(null);
  assert.deepEqual(settle(device, 'hot_tourist', 4, 5).done, ['hot_tourist']);
  assert.deepEqual(settle({ ...device, done: ['hot_tourist'] }, 'hot_tourist', 5, 4).done, []);
  assert.deepEqual(settle({ ...device, done: ['hot_tourist'] }, 'hot_tourist', 2, 1).done, ['hot_tourist'], 'palomeado a mano se queda');
  assert.equal(settle(device, 'hot_tourist', 5, 6), device);
});

test('los océanos se guardan en el mundo y lo demás en el dispositivo', () => {
  assert.deepEqual(Object.keys(cleanWorld(null).stops), ['seven_seas']);
  assert.ok(!Object.hasOwn(cleanDevice(null).stops, 'seven_seas'));
  const saved = { done: ['ahoy', 'nada'], stops: { hot_tourist: ['basalt_deltas', 'nada'], nada: ['x'] } };
  const d = cleanDevice(saved);
  assert.deepEqual(d.done, ['ahoy']);
  assert.deepEqual(d.stops.hot_tourist, ['basalt_deltas']);
  assert.ok(!Object.hasOwn(d.stops, 'nada'));
  assert.deepEqual(cleanDevice('dañado'), cleanDevice(null));
  assert.deepEqual(toggleDone(d, 'ahoy').done, []);
  assert.deepEqual(toggleStop(d, 'hot_tourist', 'nether_wastes').stops.hot_tourist, ['basalt_deltas', 'nether_wastes']);
  assert.equal(openedGoal({ goal: 'ahoy' }), 'ahoy');
  assert.equal(openedGoal({ goal: 'nada' }), null);
});
