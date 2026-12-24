// "Lo que necesitas" y "Cómo se prepara": sale de recorrer las recetas (recipes.mjs), así que
// los pasos y las cantidades siempre cuadran.

import { potionSeconds, variantAvailability, FORMS } from './effects.mjs';
import { INGREDIENTS, placesIn } from './ingredients.mjs';
import { FORM_STEPS, potionId, routesTo } from './recipes.mjs';
import { listAnd, t } from '../../i18n/index.mjs';

/** Botellas por tanda del puesto. */
export const BATCH = 3;
/** Preparaciones que da un polvo de Blaze de combustible. */
export const BREWS_PER_POWDER = 20;
export const BREW_SECONDS = 20;
export const MAX_BOTTLES = 27;

/**
 * @typedef {import('./effects.mjs').EffectId} EffectId
 * @typedef {import('./effects.mjs').Strength} Strength
 * @typedef {import('./effects.mjs').Form} Form
 *
 * @typedef {{ potion: string, form: Form }} Bottle  potion: potionId(...) o una base
 * @typedef {{ base: Bottle, ingredient: string, result: Bottle }} Step
 *
 * @typedef {object} Need
 * @property {string} id       'brewing_stand', 'glass_bottle', 'water' o un ingrediente
 * @property {string} label
 * @property {number|null} amount  null: no se gasta
 * @property {string} note
 * @property {{ kind: 'structure'|'biome', id: string, dim: 'overworld'|'nether'|'end' }[]} places
 *
 * @typedef {object} PotionPlan
 * @property {EffectId} effect
 * @property {Strength} strength
 * @property {Form} form
 * @property {number} bottles   las que pediste
 * @property {number} batches   tandas de 3
 * @property {number} spare     botellas más que caben en la última tanda con lo mismo
 * @property {boolean} experiment  hace falta el experimento en esa versión
 * @property {number|null} seconds
 * @property {Step[]} steps     los de una tanda; cada uno gasta 1 ingrediente
 * @property {number} brews     preparaciones en total
 * @property {number} brewSeconds
 * @property {Record<string, number>} ingredients  lo que se le pone al puesto, sin el combustible
 * @property {number} fuel      polvo de Blaze de combustible
 * @property {Need[]} items     la lista completa, en el orden en que conviene juntarla
 * @property {{ via: string, ingredients: string[] }[]} ways  formas de prepararla; `via` la distingue
 * @property {string|null} via  la que se usó, si hay más de una
 */

/** "2 rodajas de sandía y 16 pepitas de oro" para armar esa cantidad. */
export function craftText({ makes, parts }, amount) {
  const times = Math.ceil(amount / makes);
  return listAnd(parts.map(([text, n]) => text(n * times)));
}

/** Cómo se arma y de dónde sale un ingrediente, para esa cantidad. */
export function ingredientNote(id, amount = 1) {
  const { craft, from } = INGREDIENTS()[id];
  return craft ? t('Se arma con {craft}. {from}', { craft: craftText(craft, amount), from }) : from;
}

/** Las formas de preparar una poción, cada una con el ingrediente que la distingue de las otras. */
export function waysToBrew(effect, strength, version = null) {
  const routes = routesTo(potionId(effect, strength), version);
  return routes.map((steps) => {
    const ingredients = steps.map((s) => s.ingredient);
    const others = routes.filter((r) => r !== steps).flatMap((r) => r.map((s) => s.ingredient));
    return { via: ingredients.find((i) => !others.includes(i)) ?? ingredients.at(-1), ingredients, steps };
  });
}

/**
 * Todo lo que hace falta para preparar una poción, o null si no existe (o no en esa versión).
 * @param {{ effect: EffectId, strength?: Strength, form?: Form, bottles?: number, version?: string|null, via?: string|null }} what
 *   version: null, la más nueva. via: cuál de las formas de prepararla (`ways`); si no, la primera.
 * @returns {PotionPlan|null}
 */
export function potionNeeds({ effect, strength = 'normal', form = 'drink', bottles = BATCH, version = null, via = null }) {
  const available = variantAvailability(effect, strength, version);
  if (available === 'no' || !FORMS.includes(form)) return null;
  const wanted = Math.min(MAX_BOTTLES, Math.max(1, Math.round(Number(bottles)) || BATCH));
  const batches = Math.ceil(wanted / BATCH);

  const ways = waysToBrew(effect, strength, version);
  const way = ways.find((w) => w.via === via) ?? ways[0];
  const potion = potionId(effect, strength);
  /** @type {Step[]} */
  const steps = way.steps.map((s) => ({ base: { potion: s.base, form: 'drink' }, ingredient: s.ingredient, result: { potion: s.result, form: 'drink' } }));
  for (const s of FORM_STEPS[form]) {
    steps.push({ base: { potion, form: steps.at(-1).result.form }, ingredient: s.ingredient, result: { potion, form: s.form } });
  }

  /** @type {Record<string, number>} */
  const ingredients = {};
  for (const s of steps) ingredients[s.ingredient] = (ingredients[s.ingredient] ?? 0) + batches;
  const brews = steps.length * batches;
  const fuel = Math.ceil(brews / BREWS_PER_POWDER);

  return {
    effect,
    strength,
    form,
    bottles: wanted,
    batches,
    spare: batches * BATCH - wanted,
    experiment: available === 'experiment',
    seconds: potionSeconds({ effect, strength, form, version }),
    steps,
    brews,
    brewSeconds: brews * BREW_SECONDS,
    ingredients,
    fuel,
    items: itemsFor({ ingredients, fuel, bottles: wanted, version }),
    ways: ways.map(({ via: id, ingredients: ids }) => ({ via: id, ingredients: ids })),
    via: ways.length > 1 ? way.via : null,
  };
}

function itemsFor({ ingredients, fuel, bottles, version }) {
  const breath = ingredients.dragon_breath ?? 0;
  const glass = bottles + breath;
  const powder = fuel + (ingredients.blaze_powder ?? 0);
  const rods = craftText(INGREDIENTS().blaze_powder.craft, powder);
  /** @type {Need[]} */
  const items = [
    {
      id: 'brewing_stand',
      label: t('Puesto de destilado'),
      amount: 1,
      note: t('Se arma con 1 vara de Blaze y 3 adoquines. No se gasta.'),
      places: [],
    },
    {
      id: 'glass_bottle',
      label: t('Botella'),
      amount: glass,
      note: breath ? t('{bottles} para las pociones y {breath} para el aliento. Con 3 vidrios salen 3.', { bottles, breath }) : t('Con 3 vidrios salen 3.'),
      places: [],
    },
    { id: 'water', label: t('Agua'), amount: null, note: t('Llena cada botella en agua o en un caldero. El agua del mundo no se gasta.'), places: [] },
    {
      id: 'blaze_powder',
      label: INGREDIENTS().blaze_powder.label,
      amount: powder,
      note: ingredients.blaze_powder
        ? t('{fuel} de combustible y {extra} de ingrediente: 1 alcanza para {brews} preparaciones. Sale de {rods}.', { fuel, extra: ingredients.blaze_powder, brews: BREWS_PER_POWDER, rods })
        : t('Es el combustible: 1 alcanza para {brews} preparaciones. Sale de {rods}.', { brews: BREWS_PER_POWDER, rods }),
      places: placesIn(INGREDIENTS().blaze_powder.places, version),
    },
  ];
  for (const [id, amount] of Object.entries(ingredients)) {
    if (id === 'blaze_powder') continue;
    const { label, places } = INGREDIENTS()[id];
    items.push({ id, label, amount, note: ingredientNote(id, amount), places: placesIn(places, version) });
  }
  return items;
}
