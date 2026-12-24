import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawsOf, parseLoose } from '../../../scripts/loot-tables.mjs';
import { NEWEST_GUIDE_VERSION } from '../version.mjs';
import { lootChance, missChance } from './chance.mjs';
import { ITEM_GROUPS, LOOT_ITEMS, TRIM_IDS } from './items.mjs';
import { cleanLoot, openLoot } from './memory.mjs';
import { LOOT_VERSIONS, beforeTables, bestText, chanceText, foundSince, isFound, oneInText, searchLoot, trimsAt, whereToGet } from './plan.mjs';
import { GROUPS, KINDS, SOURCES } from './sources.mjs';
import { FIRST_VERSION, LAST_VERSION, TABLES } from './tables.mjs';

const near = (actual, expected, what) => assert.ok(Math.abs(actual - expected) < 1e-4, `${what ?? ''} ${actual} ≠ ${expected}`);
const chanceOf = (item, source, version = '26.70') => whereToGet(item, version).groups.flatMap((g) => g.rows).find((r) => r.id === source)?.chance;

test('la cuenta de una tabla: tiradas, pesos y grupos', () => {
  near(lootChance([[1, 1, 1, 7]]), 1 / 7, 'una tirada');
  near(lootChance([[3, 3, 1, 2]]), 7 / 8, 'tres volados');
  near(lootChance([[0, 1, 1, 1]]), 1 / 2, 'de 0 a 1 tiradas');
  near(lootChance([[1, 3, 1, 2]]), 1 - (1 / 2 + 1 / 4 + 1 / 8) / 3, 'de 1 a 3 tiradas');
  near(lootChance([[1, 1, 1, 1, 0.25]]), 0.25, 'un grupo que no siempre sale');
  near(lootChance([[1, 1, 1, 2], [1, 1, 1, 2]]), 3 / 4, 'dos grupos');
  assert.equal(missChance([1, 1, 1, 1]), 0);
});

test('unas probabilidades hechas a mano con las tablas de la 26.70', () => {
  near(chanceOf('dune_trim', 'desert_pyramid'), 1 / 7);
  near(chanceOf('heart_of_the_sea', 'buried_treasure'), 1);
  near(chanceOf('heavy_core', 'trial_ominous'), 0.075);
  near(chanceOf('trident', 'trial_vault'), 0.25 / 12);
  near(chanceOf('netherite_ingot', 'bastion_treasure'), 1 - (87 / 102) ** 3);
  near(chanceOf('enchanted_golden_apple', 'desert_pyramid'), 1 - ((245 / 247) ** 2 + (245 / 247) ** 3 + (245 / 247) ** 4) / 3);
  near(chanceOf('disc_cat', 'creeper'), 1 / 12, 'lo mata un solo esqueleto');
  near(chanceOf('wind_burst', 'trial_ominous'), 0.8 * (2 / 29));
});

test('cada versión tiene sus cofres', () => {
  assert.ok(chanceOf('saddle', 'dungeon', '1.21.80') > 0);
  assert.equal(chanceOf('saddle', 'dungeon', '1.21.90'), undefined, 'la silla salió de las mazmorras en la 1.21.90');
  assert.equal(isFound('silence_trim', '1.19.80'), false);
  assert.equal(isFound('heavy_core', '1.20.80'), false);
  assert.equal(isFound('heavy_core', '1.21'), true);
  assert.equal(isFound('disc_flurry', '26.60'), false);
  assert.equal(trimsAt('1.20.80').length, 16);
  assert.equal(trimsAt(null).length, 18);
  assert.ok(isFound('enchanted_golden_apple', '1.16'), 'antes de los archivos se usan los primeros');
  assert.ok(beforeTables('1.16') && !beforeTables('1.19.30') && !beforeTables(null));
});

test('las tablas van con la versión más nueva de las guías', () => {
  assert.equal(LAST_VERSION, NEWEST_GUIDE_VERSION, 'corre scripts/loot-tables.mjs con las tablas de la versión nueva (docs/guides/loot.md)');
});

test('todo objeto sale en algún lado, y todo lo que se usa existe', () => {
  const groups = new Set(ITEM_GROUPS().map((g) => g.id));
  for (const item of LOOT_ITEMS()) {
    assert.ok(isFound(item.id, null), item.id);
    assert.ok(groups.has(item.group), item.id);
    for (const { rows } of whereToGet(item.id, null).groups) for (const r of rows) assert.ok(r.chance > 0 && r.chance <= 1, `${item.id} ${r.id}`);
  }
  for (const id of Object.keys(TABLES)) for (const source of Object.keys(TABLES[id])) assert.ok(SOURCES()[source], source);
  const used = new Set(Object.values(TABLES).flatMap((s) => Object.keys(s)));
  for (const [id, s] of Object.entries(SOURCES())) {
    assert.ok(used.has(id), `nada sale en ${id}`);
    assert.ok(GROUPS()[s.group] && KINDS.includes(s.kind), id);
  }
  // Lo que no se puede buscar en el mapa lo dice, si es un lugar.
  for (const [id, g] of Object.entries(GROUPS())) if (g.icon && !g.places.length) assert.ok(g.note, id);
  assert.equal(new Set(TRIM_IDS).size, 18);
  for (const v of LOOT_VERSIONS) assert.match(v, /^\d+(\.\d+)*$/);
});

test('de más a menos probable, y lo que no es de un lugar va aparte', () => {
  const { groups } = whereToGet('eye_trim', null);
  assert.deepEqual(groups[0].rows.map((r) => r.id), ['stronghold_library', 'stronghold_corridor']);
  const elytra = whereToGet('elytra', null);
  assert.deepEqual(elytra.groups.map((g) => [g.id, g.rows.length, g.extra.length]), [['end_city', 0, 1]]);
  assert.equal(whereToGet('saddle', '1.21.80').others.length, 1, 'fabricarla llegó en la 1.21.90');
  assert.equal(whereToGet('saddle', '1.21.90').others.length, 2);
});

test('el botón busca el lugar que de verdad lo tiene', () => {
  const want = (item, group, version = null) => whereToGet(item, version).groups.find((g) => g.id === group).places[0].want;
  assert.equal(want('elytra', 'end_city'), 'ship');
  assert.equal(want('disc_flurry', 'igloo'), 'basement', 'el cofre del iglú está en el sótano');
  assert.equal(want('spire_trim', 'end_city'), undefined, 'también sale en ciudades sin barco');
  assert.equal(want('shulker_shell', 'end_city'), undefined);
  for (const item of LOOT_ITEMS()) {
    for (const g of whereToGet(item.id, null).groups) {
      const asked = new Set(g.rows.map((r) => SOURCES()[r.id].want));
      if (g.rows.length && !g.extra.length) assert.equal(g.places[0]?.want, asked.size === 1 && g.places.length ? [...asked][0] : undefined, `${item.id} ${g.id}`);
    }
  }
});

test('cómo se dice la probabilidad', () => {
  assert.equal(chanceText(1 / 7), '14 %');
  assert.equal(chanceText(0.0208), '2.1 %');
  assert.equal(chanceText(1), '100 %');
  assert.equal(chanceText(0.999), '99 %');
  assert.equal(oneInText({ kind: 'chest', chance: 1 / 7 }), 'más o menos 1 de cada 7 cofres');
  assert.equal(oneInText({ kind: 'chest', chance: 0.9 }), null);
  assert.match(bestText('dune_trim', null), /^Templo del desierto: 14 % por cofre$/);
});

test('se busca por su nombre, por otro o por el que tiene en inglés', () => {
  const first = (text) => searchLoot(text, null)[0]?.id;
  assert.equal(first('manzana encantada'), 'enchanted_golden_apple');
  assert.equal(first('notch'), 'enchanted_golden_apple');
  assert.equal(first('élitros'), 'elytra');
  assert.equal(first('heavy core'), 'heavy_core');
  assert.equal(first('pigstep'), 'disc_pigstep');
  assert.equal(first('silencio'), 'silence_trim');
  assert.deepEqual(searchLoot('zzz', null), []);
  assert.ok(!searchLoot('', '1.19.80').some((i) => i.group === 'trims'));
});

test('lo guardado se revisa y se abre donde se pide', () => {
  assert.deepEqual(cleanLoot({ view: 'x', item: 'nada', trims: ['rib_trim', 'nada', 'rib_trim'] }), { view: 'find', item: null, trims: ['rib_trim'] });
  assert.deepEqual(cleanLoot(null), { view: 'find', item: null, trims: [] });
  const s = cleanLoot(null);
  assert.equal(openLoot({ ...s, view: 'trims' }, { item: 'elytra' }).view, 'find');
  assert.equal(openLoot(s, { view: 'trims' }).view, 'trims');
  assert.equal(openLoot(s, { item: 'nada' }), s);
});

test('el script lee las tablas como las escribe el juego', () => {
  const table = parseLoose(`{ // nota
    "pools": [ { "rolls": { "min": 1, "max": 2 }, "entries": [
      { "type": "item", "name": "minecraft:elytra", "weight": 1, },
      { "type": "item", "name": "minecraft:http://x", "weight": 3 }, ] } ] }`);
  assert.deepEqual(drawsOf(table, { ids: ['elytra'] }), [[1, 2, 1, 4]]);
  assert.equal(drawsOf(table, { ids: ['saddle'] }), null);
  const odd = { pools: [{ rolls: 1, conditions: [{ condition: 'algo_nuevo' }], entries: [{ type: 'item', name: 'minecraft:elytra' }] }] };
  assert.throws(() => drawsOf(odd, { ids: ['elytra'] }), /sin revisar/);
});

test('desde qué versión sale cada objeto', () => {
  assert.deepEqual([foundSince('elytra'), foundSince('heavy_core'), foundSince('sniffer_egg')], [undefined, '1.21', '1.20']);
  for (const { id } of LOOT_ITEMS()) {
    const since = foundSince(id);
    assert.ok(isFound(id, since ?? FIRST_VERSION), id);
    if (since) assert.ok(!isFound(id, FIRST_VERSION), id);
  }
});
