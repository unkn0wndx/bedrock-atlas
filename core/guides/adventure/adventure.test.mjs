import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareVersions } from '../../worlds/game-version.mjs';
import { ITEMS, KINDS } from './items.mjs';
import { cleanNotes, emptyTrip, openStage, toggleRow } from './notes.mjs';
import { TRIP_VERSIONS, canVisit, hasEnough, linesFor, progress, tripById, tripPlan } from './plan.mjs';
import { LEVELS, TRIPS } from './trips.mjs';

/** Lo que entienden las otras guías al abrirlas. */
const LINK_PARAMS = {
  potions: {
    effect: [
      ...['night_vision', 'invisibility', 'leaping', 'fire_resistance', 'swiftness', 'slowness', 'turtle_master'],
      ...['water_breathing', 'healing', 'harming', 'poison', 'regeneration', 'strength', 'weakness', 'slow_falling'],
      ...['wind_charged', 'weaving', 'oozing', 'infested', 'freezing'],
    ],
  },
  enchanting: { item: ['sword', 'pickaxe', 'bow', 'helmet', 'chestplate', 'leggings', 'boots', 'trident', 'crossbow', 'mace', 'elytra'] },
  mining: { ore: ['coal', 'copper', 'iron', 'gold', 'redstone', 'lapis', 'diamond', 'emerald', 'quartz', 'ancient_debris'] },
};
/** Versiones que alguien puede tener anotadas, con las de los lados de cada cambio. */
const VERSIONS = ['1.2', '1.10', '1.16', '1.16.20', '1.18.12', '1.18.30', '1.19', '1.19.80', '1.20', '1.20.81', '1.21', '1.21.124', '1.21.130', '26.33', '26.40', '26.60', '26.70'];

const lineArrays = (t) => [t.gains, ...t.stages.flatMap((s) => [s.arrive, s.steps, s.dangers])];
const allTexts = (t) => [t.title, t.gain, t.levelWhy, t.team ?? '', ...t.stages.flatMap((s) => [s.title, ...s.pack.map((p) => p.why)]), ...lineArrays(t).flat().map((l) => (typeof l === 'string' ? l : l.text))];
const words = (texts) => texts.join(' ').split(/\s+/).filter((w) => /[\p{L}\d]/u.test(w)).length;

test('están los destinos que se pidieron, sin repetir ids', () => {
  const ids = TRIPS().map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ['nether', 'fortress', 'bastion', 'end', 'end_city', 'monument', 'trial_chambers', 'ancient_city', 'mansion', 'wither', 'raid', 'treasure']) {
    assert.ok(tripById(id), id);
  }
});

test('cada destino está completo y sus listas usan objetos que existen', () => {
  for (const t of TRIPS()) {
    assert.ok(LEVELS()[t.level] && t.levelWhy && t.gain && t.gains.length, t.id);
    assert.equal(new Set(t.stages.map((s) => s.id)).size, t.stages.length, t.id);
    for (const s of t.stages) {
      const where = `${t.id}/${s.id}`;
      assert.equal(new Set(s.pack.map((p) => p.item)).size, s.pack.length, where);
      assert.ok(s.pack.some((p) => !p.help), `${where}: sin nada indispensable`);
      assert.ok(!s.after || tripById(s.after), where);
      for (const p of s.pack) {
        assert.ok(ITEMS()[p.item], `${where}: ${p.item}`);
        assert.ok(p.why, `${where}: ${p.item}`);
        assert.ok(p.amount === undefined || (Number.isInteger(p.amount) && p.amount > 1), `${where}: ${p.item}`);
        assert.ok(!p.trip || (tripById(p.trip) && p.trip !== t.id), `${where}: ${p.item}`);
      }
    }
  }
  const used = new Set(TRIPS().flatMap((t) => t.stages.flatMap((s) => s.pack.map((p) => p.item))));
  assert.deepEqual(Object.keys(ITEMS()).filter((id) => !used.has(id)), []);
});

test('los enlaces a otras guías llevan algo que esas guías entienden', () => {
  for (const [id, item] of Object.entries(ITEMS())) {
    assert.ok(KINDS.includes(item.kind), id);
    if (item.kind === 'potions') assert.equal(item.link?.id, 'potions', id);
    if (!item.link) continue;
    const known = LINK_PARAMS[item.link.id];
    for (const [key, value] of Object.entries(item.link.params)) assert.ok(known[key]?.includes(value), `${id}: ${key}=${value}`);
  }
});

test('cada etapa se lee en menos de un minuto', () => {
  for (const t of TRIPS()) {
    for (const party of ['solo', 'team']) {
      const plan = tripPlan(t.id, '26.70', party);
      for (const s of plan.stages) {
        const rows = [...s.must, ...s.help];
        const n = words([t.title, t.levelWhy, ...plan.gains, ...rows.flatMap((r) => [r.label, r.why]), ...s.arrive, ...s.steps, ...s.dangers]);
        assert.ok(n <= 230, `${t.id}/${s.id}: ${n} palabras`);
      }
    }
  }
});

test('los textos: frases completas, sin raya ni la palabra en inglés para la semilla', () => {
  for (const t of TRIPS()) {
    for (const text of allTexts(t)) assert.doesNotMatch(text, /[—–]|\bseed\b|\s{2}/i, text);
    for (const l of lineArrays(t).flat()) assert.match(typeof l === 'string' ? l : l.text, /[.:]$/);
    for (const s of t.stages) for (const p of s.pack) assert.match(p.why, /\.$/, p.why);
  }
});

test('lo que cambió de una versión a otra: siempre se ve una sola de las dos, sin huecos', () => {
  for (const t of TRIPS()) {
    for (const lines of lineArrays(t)) {
      for (const l of lines.filter((x) => x.until)) {
        const next = lines.filter((x) => x.since && compareVersions(x.since, l.until) > 0);
        if (!next.length) continue;
        for (const v of VERSIONS) {
          const shown = linesFor([l, next[0]], v);
          assert.equal(shown.length, 1, `${t.id} en ${v}: ${l.text}`);
        }
      }
    }
  }
});

test('un destino que no existe en la versión del mundo lo dice; con experimento, se puede ver', () => {
  assert.equal(tripPlan('trial_chambers', '1.20.50', 'solo').availability, 'no');
  assert.equal(tripPlan('trial_chambers', '1.20.80', 'solo').availability, 'no');
  assert.equal(tripPlan('trial_chambers', '1.21', 'solo').availability, 'yes');
  assert.equal(tripPlan('ancient_city', '1.18.10', 'solo').availability, 'no');
  assert.equal(tripPlan('ancient_city', '1.18.30', 'solo').availability, 'experiment');
  assert.equal(tripPlan('ancient_city', '1.19', 'solo').availability, 'yes');
  assert.equal(tripPlan('bastion', '1.14', 'solo').availability, 'no');
  assert.equal(tripPlan('fortress', '1.2', 'solo').availability, 'yes');
  assert.equal(tripPlan('nope', '1.21', 'solo'), null);
  assert.equal(canVisit('raid', '1.8'), false);
});

test('la invasión empieza distinto antes y después de la 1.21', () => {
  const before = tripPlan('raid', '1.20.81', 'solo');
  const after = tripPlan('raid', '1.21', 'solo');
  const items = (plan) => plan.stages.flatMap((s) => [...s.must, ...s.help]).map((r) => r.item);
  assert.ok(!items(before).includes('ominous_bottle'));
  assert.ok(items(after).includes('ominous_bottle'));
  assert.match(before.stages[1].arrive.join(), /Mal presagio/);
  assert.match(after.stages[1].arrive.join(), /botella/);
});

test('antes de los piglins no se pide oro ni se habla de ellos', () => {
  const plan = tripPlan('nether', '1.14', 'solo');
  assert.ok(!plan.stages[0].must.some((r) => r.item === 'gold_helmet'));
  assert.deepEqual(plan.stages[0].places, []);
  assert.ok(tripPlan('nether', '1.16', 'solo').stages[0].must.some((r) => r.item === 'gold_helmet'));
});

test('ir con más gente solo cambia lo que de verdad cambia', () => {
  const find = (party, item) => tripPlan('end', '26.70', party).stages.flatMap((s) => [...s.must, ...s.help]).find((r) => r.item === item);
  assert.equal(find('solo', 'arrows').amount, 128);
  assert.equal(find('team', 'arrows').amount, 64);
  assert.equal(find('team', 'ender_eye').amount, 12);
  assert.equal(find('team', 'ender_eye').forAll, true);
  assert.equal(find('solo', 'ender_eye').forAll, false);
  assert.equal(find('team', 'food').amount, find('solo', 'food').amount);
});

test('lo indispensable va aparte y en orden: equipo, comida, bloques, pociones y útiles', () => {
  for (const t of TRIPS()) {
    for (const s of tripPlan(t.id, '26.70', 'solo').stages) {
      for (const list of [s.must, s.help]) {
        const kinds = list.map((r) => KINDS.indexOf(ITEMS()[r.item].kind));
        assert.deepEqual(kinds, [...kinds].sort((a, b) => a - b), `${t.id}/${s.id}`);
      }
    }
  }
});

test('las versiones para elegir están en orden y dentro de lo que conocen las guías', () => {
  const sorted = [...TRIP_VERSIONS].sort((a, b) => compareVersions(b, a));
  assert.deepEqual([...TRIP_VERSIONS], sorted);
});

test('lo guardado: aguanta datos dañados, viejos o de otra forma', () => {
  const empty = { party: 'solo', have: {}, stages: {} };
  for (const bad of [null, undefined, 3, 'x', [], { have: 'x', stages: 4, party: 7 }, { have: { 'end/nada/bow': 1, 'end/dragon/bow': -2, 'end/dragon/arrows': 'x' }, stages: { end: 'nada', otro: 'x' } }]) {
    assert.deepEqual(cleanNotes(bad), empty);
  }
  const ok = { party: 'team', have: { 'end/dragon/bow': 1 }, stages: { end: 'dragon' } };
  assert.deepEqual(cleanNotes(ok), { party: 'team', have: { 'end/dragon/bow': 1 }, stages: { end: 'dragon' } });
});

test('palomear, vaciar un destino y contar lo indispensable', () => {
  let notes = cleanNotes(null);
  notes = toggleRow(notes, { id: 'end/dragon/bow', amount: null });
  notes = toggleRow(notes, { id: 'end/dragon/golden_apple', amount: 4 });
  notes = toggleRow(notes, { id: 'end_city/city/bow', amount: null });
  notes = openStage(notes, 'end', 'dragon');
  const end = progress(tripPlan('end', '26.70', 'solo'), notes.have);
  assert.equal(end.done, 1);
  assert.equal(end.any, true);
  notes = emptyTrip(notes, 'end');
  assert.deepEqual(notes.have, { 'end_city/city/bow': 1 });
  assert.deepEqual(notes.stages, {});
  assert.deepEqual(toggleRow(notes, { id: 'end_city/city/bow', amount: null }).have, {});
});

test('lo palomeado para varios no alcanza si ahora pide más', () => {
  const arrows = (party) => tripPlan('end', '26.70', party).stages.flatMap((s) => [...s.must, ...s.help]).find((r) => r.id === 'end/dragon/arrows');
  assert.ok(arrows('solo').amount > arrows('team').amount);
  let notes = toggleRow(cleanNotes(null), arrows('team'));
  assert.equal(hasEnough(notes.have, arrows('team')), true);
  assert.equal(hasEnough(notes.have, arrows('solo')), false);
  notes = toggleRow(notes, arrows('solo'));
  assert.equal(hasEnough(notes.have, arrows('team')), true, 'con más de lo que pide sigue listo');
});
