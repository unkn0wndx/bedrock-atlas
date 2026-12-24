// "Al revés": con los ingredientes que tienes, qué puedes preparar ya y a qué le falta uno solo.
// Usa las mismas recetas que "Lo que necesitas". El polvo de Blaze cuenta siempre: sin
// combustible el puesto no trabaja. El puesto, las botellas y el agua se dan por hechos.

import { EFFECTS, FORMS, strengthsOf, variantAvailability } from './effects.mjs';
import { FORM_STEPS } from './recipes.mjs';
import { waysToBrew } from './plan.mjs';

const FUEL = 'blaze_powder';

/** Lo que falta para cada forma de preparar esa poción (sin repetir). */
function missingFor(effect, strength, have, version) {
  return waysToBrew(effect, strength, version).map((w) => ({ via: w.via, missing: [...new Set([FUEL, ...w.ingredients])].filter((i) => !have.has(i)) }));
}

/**
 * @typedef {object} ReadyPotion
 * @property {import('./effects.mjs').EffectId} effect
 * @property {string|null} via     la forma que se puede con lo que tienes, si hay más de una
 * @property {import('./effects.mjs').Strength[]} strengths  las que ya se pueden
 * @property {import('./effects.mjs').Form[]} forms
 *
 * @param {Iterable<string>} haveIds
 * @param {string|null} [version]
 * @returns {{ ready: ReadyPotion[], almost: { effect: import('./effects.mjs').EffectId, missing: string[] }[] }}
 *   missing: con cualquiera de esos se puede (casi siempre es uno)
 */
export function whatCanIBrew(haveIds, version = null) {
  const have = new Set(haveIds);
  const forms = FORMS.filter((f) => FORM_STEPS[f].every((s) => have.has(s.ingredient)));
  const ready = [];
  const almost = [];
  for (const { id } of EFFECTS()) {
    if (variantAvailability(id, 'normal', version) === 'no') continue;
    const ways = missingFor(id, 'normal', have, version);
    const now = ways.find((w) => !w.missing.length);
    if (now) {
      const strengths = strengthsOf(id).filter(
        (s) => variantAvailability(id, s, version) !== 'no' && missingFor(id, s, have, version).some((w) => !w.missing.length),
      );
      ready.push({ effect: id, via: ways.length > 1 ? now.via : null, strengths, forms });
      continue;
    }
    const missing = [...new Set(ways.filter((w) => w.missing.length === 1).map((w) => w.missing[0]))];
    if (missing.length) almost.push({ effect: id, missing });
  }
  return { ready, almost };
}
