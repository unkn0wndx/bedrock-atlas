// La mesa de pociones. Todo lo que usan la pantalla y las otras guías sale de aquí.
//
//   potionInfo('slowness')   → qué es, para qué sirve, desde cuándo y qué variantes tiene
//   potionNeeds({ effect: 'slowness', strength: 'long', form: 'splash', bottles: 6, version: '1.21.132' })
//                            → pasos, cantidades y la lista de lo que hay que juntar

import { effectById, strengthsOf } from './effects.mjs';

export * from './effects.mjs';
export { INGREDIENTS, INGREDIENT_IDS, placesIn } from './ingredients.mjs';
export { cleanPotionsMemory, hasEnough, openPotionsWith, toggleHave, toggleNeed } from './memory.mjs';
export { BATCH, BREWS_PER_POWDER, BREW_SECONDS, MAX_BOTTLES, ingredientNote, potionNeeds } from './plan.mjs';
export { BASES, parsePotionId, potionId } from './recipes.mjs';
export { whatCanIBrew } from './reverse.mjs';

/**
 * Lo básico de una poción, o null si no la conocemos.
 * @param {string} effect
 * @returns {{ id: import('./effects.mjs').EffectId, label: string, potion: string, use: string, since?: string, experiment?: string,
 *   strengths: import('./effects.mjs').Strength[] }|null}
 */
export function potionInfo(effect) {
  const e = effectById(effect);
  if (!e) return null;
  const { id, label, potion, use, since, experiment } = e;
  return { id, label, potion, use, since, experiment, strengths: strengthsOf(id) };
}
