import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DIM, loadEngine } from '../../../engine/index.mjs';
import { compareVersions } from '../../worlds/game-version.mjs';
import { NEWEST_GUIDE_VERSION } from '../version.mjs';
import { ERAS, NEW_THINGS, OLDEST, cleanWhatsNew, countNew, eraOf, erasUntil, guessFrom, newBetween, onMap, updateNews } from './updates.mjs';

const ids = ({ groups }) => groups.flatMap((g) => g.items.map((i) => i.id));

test('cada versión con algo nuevo tiene su tramo, y ninguna pasa de la más nueva', () => {
  const versions = [...new Set(NEW_THINGS.map((n) => n.since))];
  assert.deepEqual(ERAS().map((e) => e.from), [OLDEST, ...versions]);
  assert.ok(versions.every((v, i) => !i || compareVersions(v, versions[i - 1]) > 0), 'en orden');
  assert.ok(versions.every((v) => compareVersions(v, NEWEST_GUIDE_VERSION) <= 0));
  assert.equal(new Set(NEW_THINGS.map((n) => n.id)).size, NEW_THINGS.length);
});

test('`gen` es la primera generación del motor que calcula cada estructura', async () => {
  const engine = await loadEngine();
  for (const item of NEW_THINGS.filter((n) => n.kind === 'structure')) {
    const first = engine.versions.find(({ name }) => {
      const world = engine.world({ version: name, seed: '4242', dim: DIM[item.dim] });
      const types = world.structureTypesHere();
      world.dispose();
      return types.includes(item.id);
    });
    assert.equal(first?.name, item.gen, item.id);
  }
});

test('un mundo de la 1.18 que hoy está en la 1.21.132', () => {
  const news = newBetween('1.18', '1.21.132');
  assert.deepEqual(news.groups.map((g) => g.since), ['1.21.50', '1.21', '1.20', '1.19']);
  assert.deepEqual(ids(news), ['pale_garden', 'trial_chambers', 'cherry_grove', 'trail_ruins', 'mangrove_swamp', 'deep_dark', 'ancient_city']);
  assert.deepEqual(news.experiments, []);
  assert.equal(countNew(newBetween('1.21.50', '1.21.132')), 0);
});

test('las cuevas de hielo: experimento en la 26.60, normales desde la 26.70', () => {
  const at60 = newBetween('26.30', '26.60');
  assert.deepEqual(ids(at60), ['dappled_forest', 'abandoned_camp']);
  assert.deepEqual(at60.experiments.map((n) => n.id), ['ice_caves']);
  const at70 = newBetween('26.50', '26.70');
  assert.deepEqual(ids(at70), ['ice_caves']);
  assert.deepEqual(at70.experiments, []);
  assert.deepEqual(ids(newBetween('26.50', null)), ['ice_caves'], 'sin versión, la más nueva');
});

test('los tramos: a cuál toca cada versión y cuáles se ofrecen', () => {
  assert.deepEqual(['1.14', '1.16.220', '1.17.41', '1.21.44', '1.21.132', '26.20', '1.26.60', 'beta', null].map(eraOf), [OLDEST, '1.16', '1.16', '1.21', '1.21.50', '1.21.50', '26.50', null, null]);
  assert.deepEqual(erasUntil('1.19.50').map((e) => e.from), ['1.19', '1.18', '1.16', OLDEST]);
  assert.equal(erasUntil(null)[0].from, eraOf(NEWEST_GUIDE_VERSION));
});

test('la generación del mapa solo sirve de pista si es de un tramo anterior', () => {
  assert.equal(guessFrom({ gameVersion: '26.60', genVersion: '1.21.60' }), '1.21.50');
  assert.equal(guessFrom({ gameVersion: '1.21.132', genVersion: '1.21.60' }), null);
  assert.equal(guessFrom({ gameVersion: null, genVersion: '1.18' }), null);
  assert.equal(guessFrom({ gameVersion: '1.18', genVersion: '26.60' }), null);
  assert.equal(guessFrom(null), null);
});

test('qué puede hacer el mapa con cada cosa', () => {
  const ice = NEW_THINGS.find((n) => n.id === 'ice_caves');
  assert.equal(onMap(ice, { gameVersion: '26.70', genVersion: '26.60' }), 'find');
  assert.equal(onMap(ice, { gameVersion: '26.60', genVersion: '26.60' }), 'find', 'con su experimento');
  assert.equal(onMap(ice, { gameVersion: '26.70', genVersion: '1.21.60' }), 'old-map');
  assert.equal(onMap(ice, { gameVersion: '26.50', genVersion: '26.50' }), 'not-yet');
  assert.equal(onMap(ice, { gameVersion: null, genVersion: '1.21.60' }), 'old-map');
});

test('Inicio avisa una vez por versión', () => {
  const world = { gameVersion: '26.60', genVersion: '1.21.60' };
  assert.equal(countNew(updateNews(world, null)), 3);
  assert.equal(updateNews(world, { seen: '26.60' }), null);
  assert.ok(updateNews({ ...world, gameVersion: '26.70' }, { seen: '26.60' }));
  assert.equal(updateNews({ ...world, genVersion: '26.60' }, null), null);
  assert.deepEqual(cleanWhatsNew({ from: '9.9', seen: 4 }), { from: null, guess: null, seen: null });
});
