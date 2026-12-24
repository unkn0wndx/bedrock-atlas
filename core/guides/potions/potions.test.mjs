import assert from 'node:assert/strict';
import { test } from 'node:test';
import { availability } from '../version.mjs';
import { RECIPES, routesTo } from './recipes.mjs';
import {
  BASES,
  EFFECTS,
  FORMS,
  INGREDIENTS,
  INGREDIENT_IDS,
  POTION_MILESTONES,
  STRENGTHS,
  arrowSeconds,
  cleanPotionsMemory,
  clock,
  hasEnough,
  hasVariant,
  openPotionsWith,
  parsePotionId,
  potionId,
  potionInfo,
  potionName,
  potionNeeds,
  potionSeconds,
  toggleHave,
  toggleNeed,
  whatCanIBrew,
} from './index.mjs';
import { perLanguage } from '../../i18n/index.mjs';

/** Todo lo que se puede preparar: cada efecto con sus variantes y sus tres formas. */
const EVERYTHING = perLanguage(() => EFFECTS().flatMap((e) => STRENGTHS.filter((s) => hasVariant(e.id, s)).flatMap((strength) => FORMS.map((form) => ({ effect: e.id, strength, form })))));
const nameOf = (w) => `${w.effect} ${w.strength} ${w.form}`;

const IDS = [
  'night_vision', 'invisibility', 'leaping', 'fire_resistance', 'swiftness', 'slowness', 'turtle_master', 'water_breathing', 'healing', 'harming',
  'poison', 'regeneration', 'strength', 'weakness', 'slow_falling', 'wind_charged', 'weaving', 'oozing', 'infested', 'freezing',
];

test('están los veinte efectos, cada uno con lo que pide la otra guía', () => {
  assert.deepEqual(EFFECTS().map((e) => e.id).sort(), [...IDS].sort());
  for (const id of IDS) {
    const info = potionInfo(id);
    assert.equal(info.id, id);
    assert.ok(info.label && info.use && info.potion.startsWith('Poción de'), id);
    assert.ok(info.strengths.includes('normal'), id);
  }
  assert.equal(potionInfo('luck'), null);
  assert.equal(potionInfo('toString'), null);
});

test('cada receta usa ingredientes y pociones que existen, y no hay dos con la misma base e ingrediente', () => {
  const seen = new Set();
  for (const [base, ingredient, result] of RECIPES()) {
    const where = `${base} + ${ingredient}`;
    assert.ok(Object.hasOwn(INGREDIENTS(), ingredient), where);
    for (const p of [base, result]) assert.ok(Object.hasOwn(BASES(), p) || parsePotionId(p), `${where}: ${p}`);
    assert.ok(!seen.has(where), `repetida: ${where}`);
    seen.add(where);
  }
  // Las 74 que publica Mojang en la 26.70, menos las dos que cambian la forma (pólvora y aliento
  // de dragón) y la de la mundana larga, que no se consigue en Supervivencia.
  assert.equal(RECIPES().length, 71);
});

test('todo ingrediente sirve para algo y dice de dónde sale', () => {
  const used = new Set([...RECIPES().map((r) => r[1]), 'gunpowder', 'dragon_breath']);
  assert.deepEqual([...used].sort(), [...INGREDIENT_IDS()].sort());
  for (const [id, i] of Object.entries(INGREDIENTS())) {
    assert.equal(i.id, id);
    assert.ok(i.label && i.from.endsWith('.'), id);
  }
});

test('todas las combinaciones se preparan desde agua, y los pasos van encadenados', () => {
  for (const what of EVERYTHING()) {
    const plan = potionNeeds({ ...what, version: '26.70' });
    const where = nameOf(what);
    assert.ok(plan, where);
    assert.deepEqual(plan.steps[0].base, { potion: 'water', form: 'drink' }, where);
    assert.deepEqual(plan.steps.at(-1).result, { potion: potionId(what.effect, what.strength), form: what.form }, where);
    plan.steps.slice(1).forEach((s, i) => assert.deepEqual(s.base, plan.steps[i].result, where));
    for (const s of plan.steps) {
      const formStep = s.base.potion === s.result.potion;
      const known = formStep
        ? (s.ingredient === 'gunpowder' && s.base.form === 'drink' && s.result.form === 'splash') ||
          (s.ingredient === 'dragon_breath' && s.base.form === 'splash' && s.result.form === 'lingering')
        : RECIPES().some(([b, i, r]) => b === s.base.potion && i === s.ingredient && r === s.result.potion);
      assert.ok(known, `${where}: ${s.base.potion} + ${s.ingredient}`);
    }
  }
});

test('las cantidades cuadran con las tandas para cualquier número de botellas', () => {
  for (const what of EVERYTHING()) {
    for (let bottles = 1; bottles <= 27; bottles++) {
      const plan = potionNeeds({ ...what, bottles, version: '26.70' });
      const where = `${nameOf(what)} × ${bottles}`;
      assert.equal(plan.bottles, bottles, where);
      assert.equal(plan.batches * 3, bottles + plan.spare, where);
      assert.ok(plan.spare >= 0 && plan.spare < 3, where);
      assert.equal(plan.brews, plan.steps.length * plan.batches, where);
      assert.equal(Object.values(plan.ingredients).reduce((a, b) => a + b, 0), plan.brews, `${where}: 1 ingrediente por preparación`);
      assert.ok(plan.fuel * 20 >= plan.brews && (plan.fuel - 1) * 20 < plan.brews, `${where}: combustible`);

      const items = Object.fromEntries(plan.items.map((i) => [i.id, i.amount]));
      assert.equal(items.brewing_stand, 1, where);
      assert.equal(items.water, null, where);
      assert.equal(items.glass_bottle, bottles + (plan.ingredients.dragon_breath ?? 0), where);
      assert.equal(items.blaze_powder, plan.fuel + (plan.ingredients.blaze_powder ?? 0), where);
      for (const [id, n] of Object.entries(plan.ingredients)) if (id !== 'blaze_powder') assert.equal(items[id], n, `${where}: ${id}`);
      assert.equal(plan.items.length, new Set(plan.items.map((i) => i.id)).size, where);
    }
  }
});

test('algunas recetas, contadas a mano', () => {
  const needs = (what) => potionNeeds({ version: '26.70', ...what }).ingredients;
  assert.deepEqual(needs({ effect: 'swiftness' }), { nether_wart: 1, sugar: 1 });
  assert.deepEqual(needs({ effect: 'strength', strength: 'strong', bottles: 7 }), { nether_wart: 3, blaze_powder: 3, glowstone_dust: 3 });
  assert.deepEqual(needs({ effect: 'slowness', strength: 'strong' }), { nether_wart: 1, sugar: 1, fermented_spider_eye: 1, glowstone_dust: 1 });
  assert.deepEqual(needs({ effect: 'invisibility', strength: 'long' }), { nether_wart: 1, golden_carrot: 1, fermented_spider_eye: 1, redstone: 1 });
  assert.deepEqual(needs({ effect: 'weakness', form: 'splash' }), { fermented_spider_eye: 1, gunpowder: 1 });
  assert.deepEqual(needs({ effect: 'healing', form: 'lingering', bottles: 4 }), { nether_wart: 2, glistering_melon_slice: 2, gunpowder: 2, dragon_breath: 2 });

  // Fuerza para 27: 9 tandas de 2 pasos son 18 preparaciones, y 9 polvos más son el ingrediente.
  const strength = potionNeeds({ effect: 'strength', bottles: 27 });
  assert.equal(strength.fuel, 1);
  assert.equal(strength.items.find((i) => i.id === 'blaze_powder').amount, 10);
  assert.match(strength.items.find((i) => i.id === 'blaze_powder').note, /5 varas de Blaze/);
  // La persistente larga para 27: 9 × 5 = 45 preparaciones piden 3 polvos, y 9 alientos piden 9 botellas.
  const cloud = potionNeeds({ effect: 'swiftness', strength: 'long', form: 'lingering', bottles: 27 });
  assert.equal(cloud.brews, 45);
  assert.equal(cloud.fuel, 3);
  assert.equal(cloud.items.find((i) => i.id === 'glass_bottle').amount, 36);
  assert.equal(cloud.brewSeconds, 900);
});

test('lo que se arma en la mesa dice cuánto pide en total', () => {
  const note = (what, id) => potionNeeds(what).items.find((i) => i.id === id).note;
  assert.match(note({ effect: 'healing', bottles: 6 }, 'glistering_melon_slice'), /2 rodajas de sandía y 16 pepitas de oro/);
  assert.match(note({ effect: 'turtle_master' }, 'turtle_shell'), /5 escamas de tortuga/);
  assert.match(note({ effect: 'weakness' }, 'fermented_spider_eye'), /1 ojo de araña, 1 hongo marrón y 1 azúcar/);
});

test('Lentitud y Daño se preparan de dos formas; lo demás, de una', () => {
  for (const { id } of EFFECTS()) {
    const plan = potionNeeds({ effect: id, version: '26.70' });
    const two = { slowness: ['sugar', 'rabbit_foot'], harming: ['spider_eye', 'glistering_melon_slice'] }[id];
    assert.deepEqual(two ? plan.ways.map((w) => w.via) : plan.ways.length, two ?? 1, id);
  }
  const other = potionNeeds({ effect: 'harming', strength: 'strong', via: 'glistering_melon_slice' });
  assert.deepEqual(Object.keys(other.ingredients).sort(), ['fermented_spider_eye', 'glistering_melon_slice', 'glowstone_dust', 'nether_wart']);
  assert.equal(potionNeeds({ effect: 'harming', via: 'stone' }).via, 'spider_eye');
});

test('en Bedrock la Fuerza se vuelve Debilidad y las bases también dan Debilidad', () => {
  const eye = Object.fromEntries(RECIPES().filter((r) => r[1] === 'fermented_spider_eye').map(([b, , r]) => [b, r]));
  for (const base of ['water', 'awkward', 'mundane', 'thick', 'strength', 'strong_strength']) assert.equal(eye[base], 'weakness', base);
  assert.equal(eye.long_strength, 'long_weakness');
  assert.equal(eye.strong_swiftness, undefined, 'la Rapidez II no se puede cambiar');
  assert.equal(eye.strong_leaping, undefined);
  assert.deepEqual(routesTo('weakness')[0].map((s) => s.ingredient), ['fermented_spider_eye']);
});

test('lo que no existe en esa versión no se puede preparar', () => {
  for (const id of ['wind_charged', 'weaving', 'oozing', 'infested']) {
    assert.equal(potionNeeds({ effect: id, version: '1.20.80' }), null, id);
    assert.ok(potionNeeds({ effect: id, version: '1.21.0' }), id);
  }
  assert.equal(potionNeeds({ effect: 'slowness', strength: 'strong', version: '1.14' }), null);
  assert.ok(potionNeeds({ effect: 'slowness', strength: 'strong', version: '1.16' }));
  assert.equal(potionNeeds({ effect: 'freezing', version: '26.50' }), null);
  assert.equal(potionNeeds({ effect: 'freezing', version: '26.60' }).experiment, true);
  assert.equal(potionNeeds({ effect: 'freezing', strength: 'long', version: '26.60' }), null);
  assert.equal(potionNeeds({ effect: 'freezing', strength: 'long', version: '1.26.70' }).experiment, false);
  assert.equal(potionNeeds({ effect: 'healing', strength: 'long' }), null);
  assert.equal(potionNeeds({ effect: 'luck' }), null);
  assert.deepEqual([...POTION_MILESTONES()], ['26.70', '26.60', '1.21', '1.16']);
});

test('los lugares de cada renglón son los de esa versión', () => {
  const places = (effect, id, version) => potionNeeds({ effect, version }).items.find((i) => i.id === id).places.map((p) => p.id);
  assert.deepEqual(places('swiftness', 'nether_wart', '1.14'), ['fortress']);
  assert.deepEqual(places('swiftness', 'nether_wart', '1.16'), ['fortress', 'bastion_remnant']);
  assert.deepEqual(places('oozing', 'slime_block', '1.21'), ['swamp', 'mangrove_swamp']);
  assert.deepEqual(places('freezing', 'ice_ball', '26.60'), ['snowy_plains']);
});

test('duraciones de Bedrock', () => {
  const t = (effect, strength, form, version) => clock(potionSeconds({ effect, strength, form, version }));
  assert.equal(t('poison', 'long'), '2:00');
  assert.equal(t('regeneration', 'long'), '2:00');
  assert.equal(t('poison', 'long', 'lingering'), '0:30');
  assert.equal(t('poison', 'strong'), '0:22');
  assert.equal(t('poison', 'strong', 'lingering'), '0:05');
  assert.equal(t('swiftness', 'normal'), '3:00');
  assert.equal(t('swiftness', 'long', 'lingering'), '2:00');
  assert.equal(t('slowness', 'strong', 'lingering'), '0:05');
  assert.equal(t('weakness', 'long'), '4:00');
  assert.equal(t('turtle_master', 'long'), '0:40');
  assert.equal(t('swiftness', 'normal', 'splash', '1.20.80'), '2:15');
  assert.equal(t('swiftness', 'normal', 'splash', '1.21'), '3:00');
  assert.equal(potionSeconds({ effect: 'healing' }), null);
  assert.equal(clock(arrowSeconds('swiftness')), '0:22');
  assert.equal(arrowSeconds('harming'), null);
});

test('nombres', () => {
  assert.equal(potionName({ effect: 'swiftness' }), 'Poción de rapidez');
  assert.equal(potionName({ effect: 'swiftness', strength: 'strong', form: 'splash' }), 'Poción arrojadiza de rapidez II');
  assert.equal(potionName({ effect: 'slowness', strength: 'strong' }), 'Poción de lentitud IV');
  assert.equal(potionName({ effect: 'turtle_master', strength: 'long', form: 'lingering' }), 'Poción persistente del maestro tortuga');
});

test('"Al revés" da lo mismo que "Lo que necesitas"', () => {
  for (const version of ['1.16', '1.21', '26.60', '26.70']) {
    for (const what of EVERYTHING()) {
      const plan = potionNeeds({ ...what, version });
      if (!plan) continue;
      for (const { via } of plan.ways) {
        const { items } = potionNeeds({ ...what, version, via });
        const ingredients = items.map((i) => i.id).filter((id) => Object.hasOwn(INGREDIENTS(), id));
        const where = `${nameOf(what)} (${via}) en ${version}`;
        const ready = whatCanIBrew(ingredients, version).ready.find((r) => r.effect === what.effect);
        assert.ok(ready?.strengths.includes(what.strength), where);
        assert.ok(ready.forms.includes(what.form), where);

        // Sin uno de los suyos ya no se puede esa misma: o falta el efecto, o la variante, o la forma.
        for (const gone of ingredients) {
          const { ready: still, almost } = whatCanIBrew(ingredients.filter((i) => i !== gone), version);
          const r = still.find((x) => x.effect === what.effect);
          assert.ok(!(r?.strengths.includes(what.strength) && r.forms.includes(what.form)), `${where}, sin ${gone}`);
          if (!r) assert.ok(almost.find((x) => x.effect === what.effect).missing.includes(gone), `${where}: falta ${gone}`);
        }
      }
    }
  }
});

test('"Al revés" al empezar: sin nada, solo falta una cosa donde de verdad falta una', () => {
  assert.deepEqual(whatCanIBrew([]), { ready: [], almost: [] });
  const start = whatCanIBrew(['blaze_powder', 'nether_wart'], '1.21');
  assert.deepEqual(start.ready.map((r) => r.effect), ['strength']);
  assert.ok(start.almost.some((a) => a.effect === 'swiftness' && a.missing[0] === 'sugar'));
  assert.ok(!start.almost.some((a) => a.effect === 'freezing'));
  const harming = whatCanIBrew(['blaze_powder', 'nether_wart', 'fermented_spider_eye']).almost.find((a) => a.effect === 'harming');
  assert.deepEqual(harming.missing, ['spider_eye', 'glistering_melon_slice']);
});

test('lo anotado aguanta datos dañados o viejos', () => {
  const start = cleanPotionsMemory(null);
  assert.deepEqual(start, { view: 'brew', effect: null, strength: 'normal', form: 'drink', bottles: 3, via: null, have: {} });
  for (const bad of [7, 'x', [], { effect: 'luck', bottles: 900, form: 'x', have: [1], view: 5, via: 'toString', strength: 'long' }]) assert.deepEqual(cleanPotionsMemory(bad), start);
  const saved = { view: 'have', effect: 'healing', strength: 'long', form: 'splash', bottles: 9, via: 'sugar', have: { sugar: 2, water: 1, luck: 1, stone: -1, cobweb: '3' } };
  assert.deepEqual(cleanPotionsMemory(saved), { ...saved, strength: 'normal', have: { sugar: 2, water: 1 } });
});

test('params abre un efecto elegido y conserva lo que ya tienes', () => {
  const memory = cleanPotionsMemory({ effect: 'poison', strength: 'long', bottles: 6, view: 'have', have: { sugar: 1 } });
  assert.deepEqual(openPotionsWith(memory, { effect: 'fire_resistance' }), { ...memory, view: 'brew', effect: 'fire_resistance', strength: 'normal', form: 'drink' });
  assert.equal(openPotionsWith(memory, { effect: 'swiftness', strength: 'long', form: 'splash', bottles: 12 }).bottles, 12);
  for (const nothing of [undefined, {}, { effect: 'luck' }]) assert.equal(openPotionsWith(memory, nothing), memory);
});

test('palomear anota la cantidad: con más botellas hay que volver a revisar', () => {
  const wart = (bottles) => potionNeeds({ effect: 'swiftness', bottles }).items.find((i) => i.id === 'nether_wart');
  const water = potionNeeds({ effect: 'swiftness' }).items.find((i) => i.id === 'water');
  let have = toggleNeed({}, wart(3));
  assert.deepEqual(have, { nether_wart: 1 });
  assert.equal(hasEnough(have, wart(9)), false);
  have = toggleNeed(have, wart(9));
  assert.deepEqual(have, { nether_wart: 3 });
  assert.equal(hasEnough(have, wart(3)), true);
  assert.deepEqual(toggleNeed(have, wart(3)), {});
  assert.deepEqual(toggleNeed({}, water), { water: 1 });
  assert.deepEqual(toggleHave(toggleHave({}, 'sugar'), 'sugar'), {});
});

test('lo que llega con una versión no trae un ingrediente más nuevo que la poción', () => {
  for (const [, ingredient, result] of RECIPES()) {
    const p = parsePotionId(result);
    if (!p) continue;
    const effect = EFFECTS().find((e) => e.id === p.effect);
    if (effect.since) assert.equal(availability(INGREDIENTS()[ingredient], effect.since), 'yes', `${result}: ${ingredient}`);
  }
});
