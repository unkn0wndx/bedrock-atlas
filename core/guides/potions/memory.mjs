// Lo que recuerda la mesa de pociones en cada mundo: la poción elegida y lo que ya tienes. Lo que
// tienes se anota con cantidad, así que palomear 1 verruga no da por buena una lista que pide 9.
// "Lo que necesitas" y "Al revés" usan la misma anotación.

import { FORMS, effectById, hasVariant } from './effects.mjs';
import { INGREDIENTS } from './ingredients.mjs';
import { BATCH, MAX_BOTTLES } from './plan.mjs';

const BASICS = ['brewing_stand', 'glass_bottle', 'water'];
const MAX_AMOUNT = 9999;

/**
 * @typedef {object} PotionsMemory
 * @property {'brew'|'have'} view
 * @property {import('./effects.mjs').EffectId|null} effect
 * @property {import('./effects.mjs').Strength} strength
 * @property {import('./effects.mjs').Form} form
 * @property {number} bottles
 * @property {string|null} via
 * @property {Record<string, number>} have
 */

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const whole = (v, min, max, otherwise) => (Number.isInteger(v) && v >= min && v <= max ? v : otherwise);

/** Lo guardado, sin nada dañado ni que ya no exista. Con null, el estado inicial. @returns {PotionsMemory} */
export function cleanPotionsMemory(saved) {
  const s = isObject(saved) ? saved : {};
  const effect = effectById(s.effect)?.id ?? null;
  const have = {};
  for (const [id, n] of Object.entries(isObject(s.have) ? s.have : {})) {
    if ((BASICS.includes(id) || Object.hasOwn(INGREDIENTS(), id)) && whole(n, 1, MAX_AMOUNT, 0)) have[id] = n;
  }
  return {
    view: s.view === 'have' ? 'have' : 'brew',
    effect,
    strength: effect && hasVariant(effect, s.strength) ? s.strength : 'normal',
    form: FORMS.includes(s.form) ? s.form : 'drink',
    bottles: whole(s.bottles, 1, MAX_BOTTLES, BATCH),
    via: typeof s.via === 'string' && Object.hasOwn(INGREDIENTS(), s.via) ? s.via : null,
    have,
  };
}

/**
 * Con qué se abre la guía. `params.effect` abre ese efecto elegido; puede traer también
 * `strength`, `form` y `bottles`. Lo que ya tienes se conserva.
 * @param {PotionsMemory} memory
 * @param {{ effect?: string, strength?: string, form?: string, bottles?: number }} [params]
 */
export function openPotionsWith(memory, params) {
  if (!effectById(params?.effect)) return memory;
  const { effect, strength, form, bottles } = params;
  return cleanPotionsMemory({ ...memory, view: 'brew', via: null, effect, strength, form, bottles: bottles ?? memory.bottles });
}

/** true si lo anotado alcanza para ese renglón de la lista. */
export function hasEnough(have, { id, amount }) {
  return (have[id] ?? 0) >= (amount ?? 1);
}

/** Palomea un renglón con la cantidad que pide, o lo quita. */
export function toggleNeed(have, item) {
  const { [item.id]: _old, ...others } = have;
  return hasEnough(have, item) ? others : { ...others, [item.id]: item.amount ?? 1 };
}

/** En "Al revés" solo importa si tienes o no. */
export function toggleHave(have, id) {
  const { [id]: old, ...others } = have;
  return old ? others : { ...others, [id]: 1 };
}
