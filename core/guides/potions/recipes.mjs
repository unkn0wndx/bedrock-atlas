// Las recetas del puesto de destilado de Bedrock como un grafo: qué base, qué ingrediente y qué
// da. De aquí salen los pasos, la lista de lo que necesitas y "Al revés"; no hay textos sueltos
// por poción. Son las que publica Mojang para Bedrock (docs/guides/potions.md).
//
// Una poción se nombra como en esas recetas: el efecto ("poison"), con "long_" si le pusiste
// redstone o "strong_" si le pusiste piedra luminosa. Arrojadiza y persistente van aparte: la
// pólvora y el aliento de dragón sirven con cualquier poción.

import { availability } from '../version.mjs';
import { EFFECTS, effectById, hasVariant, variantAvailability } from './effects.mjs';
import { INGREDIENTS } from './ingredients.mjs';
import { perLanguage, t } from '../../i18n/index.mjs';

/** Pociones que no hacen nada: solo son un paso. */
export const BASES = perLanguage(() => Object.freeze({
  water: t('Botella de agua'),
  awkward: t('Poción rara'),
  mundane: t('Poción mundana'),
  thick: t('Poción gruesa'),
}));

/** Lo que cambia cualquier poción a arrojadiza, y la arrojadiza a persistente. */
export const FORM_STEPS = Object.freeze({
  drink: [],
  splash: [{ ingredient: 'gunpowder', form: 'splash' }],
  lingering: [
    { ingredient: 'gunpowder', form: 'splash' },
    { ingredient: 'dragon_breath', form: 'lingering' },
  ],
});

const EYE = 'fermented_spider_eye';

/**
 * [base, ingrediente, lo que sale]. El orden decide cuál de dos caminos igual de cortos se ofrece
 * primero, y que redstone y piedra luminosa vayan después de cambiar el efecto.
 * Falta a propósito la mundana larga con ojo fermentado: esa base no se consigue en Supervivencia.
 * @type {() => readonly (readonly [string, string, string])[]}
 */
export const RECIPES = perLanguage(() => Object.freeze([
  // Con agua. Casi todo lo que no es verruga da una mundana.
  ['water', 'nether_wart', 'awkward'],
  ['water', EYE, 'weakness'],
  ['water', 'glowstone_dust', 'thick'],
  ...['redstone', 'sugar', 'rabbit_foot', 'glistering_melon_slice', 'spider_eye', 'magma_cream', 'blaze_powder', 'ghast_tear', 'breeze_rod', 'stone', 'cobweb', 'slime_block'].map(
    (ingredient) => ['water', ingredient, 'mundane'],
  ),

  // Con una poción rara: el ingrediente da el efecto.
  ['awkward', 'sugar', 'swiftness'],
  ['awkward', 'rabbit_foot', 'leaping'],
  ['awkward', 'spider_eye', 'poison'],
  ['awkward', 'glistering_melon_slice', 'healing'],
  ['awkward', 'golden_carrot', 'night_vision'],
  ['awkward', 'magma_cream', 'fire_resistance'],
  ['awkward', 'pufferfish', 'water_breathing'],
  ['awkward', 'blaze_powder', 'strength'],
  ['awkward', 'ghast_tear', 'regeneration'],
  ['awkward', 'turtle_shell', 'turtle_master'],
  ['awkward', 'phantom_membrane', 'slow_falling'],
  ['awkward', 'breeze_rod', 'wind_charged'],
  ['awkward', 'cobweb', 'weaving'],
  ['awkward', 'slime_block', 'oozing'],
  ['awkward', 'stone', 'infested'],
  ['awkward', 'ice_ball', 'freezing'],

  // El ojo de araña fermentado cambia el efecto por otro.
  ['awkward', EYE, 'weakness'],
  ['mundane', EYE, 'weakness'],
  ['thick', EYE, 'weakness'],
  ['strength', EYE, 'weakness'],
  ['long_strength', EYE, 'long_weakness'],
  ['strong_strength', EYE, 'weakness'],
  ['swiftness', EYE, 'slowness'],
  ['long_swiftness', EYE, 'long_slowness'],
  ['leaping', EYE, 'slowness'],
  ['long_leaping', EYE, 'long_slowness'],
  ['night_vision', EYE, 'invisibility'],
  ['long_night_vision', EYE, 'long_invisibility'],
  ['poison', EYE, 'harming'],
  ['long_poison', EYE, 'harming'],
  ['strong_poison', EYE, 'strong_harming'],
  ['healing', EYE, 'harming'],
  ['strong_healing', EYE, 'strong_harming'],

  // Redstone: dura más. Piedra luminosa: más fuerte.
  ...EFFECTS().filter((e) => e.variants.long).map((e) => [e.id, 'redstone', `long_${e.id}`]),
  ...EFFECTS().filter((e) => e.variants.strong).map((e) => [e.id, 'glowstone_dust', `strong_${e.id}`]),
]));

/** El nombre de una poción en el grafo. */
export function potionId(effect, strength = 'normal') {
  return strength === 'normal' ? effect : `${strength}_${effect}`;
}

/** Al revés: qué efecto es, o null si es una base. */
export function parsePotionId(id) {
  const m = /^(long|strong)_(.+)$/.exec(id);
  const [effect, strength] = m ? [m[2], m[1]] : [id, 'normal'];
  return hasVariant(effect, strength) ? { effect: effectById(effect).id, strength: /** @type {import('./effects.mjs').Strength} */ (strength) } : null;
}

/** true si esa receta se puede hacer en esa versión (aunque haga falta un experimento). */
export function recipeWorks([, ingredient, result], version) {
  const p = parsePotionId(result);
  return availability(INGREDIENTS()[ingredient], version) !== 'no' && (!p || variantAvailability(p.effect, p.strength, version) !== 'no');
}

/** @typedef {{ base: string, ingredient: string, result: string }} BrewStep */

/** true si con `more` alcanza para todo lo de `less`. */
function covers(more, less) {
  const left = [...more];
  return less.every((x) => {
    const i = left.indexOf(x);
    if (i >= 0) left.splice(i, 1);
    return i >= 0;
  });
}

/** Ya buscadas, por versión y poción: la pantalla las pide en cada cambio. @type {Map<string, BrewStep[][]>} */
const found = new Map();

/**
 * Las formas de llegar desde una botella de agua, de la más corta a la más larga. Las que piden lo
 * mismo que otra y algo más no salen.
 * @param {string} target  potionId(...)
 * @param {string|null} [version]
 * @returns {BrewStep[][]}
 */
export function routesTo(target, version = null) {
  const key = `${version ?? ''}|${target}`;
  if (!found.has(key)) found.set(key, findRoutes(target, version));
  return found.get(key);
}

function findRoutes(target, version) {
  const recipes = RECIPES().filter((r) => recipeWorks(r, version));
  const all = [];
  const walk = (at, seen, steps) => {
    if (at === target) return void all.push(steps);
    for (const [base, ingredient, result] of recipes) {
      if (base === at && !seen.has(result)) walk(result, new Set([...seen, result]), [...steps, { base, ingredient, result }]);
    }
  };
  walk('water', new Set(['water']), []);
  const kept = [];
  for (const route of all.sort((a, b) => a.length - b.length)) {
    const needs = route.map((s) => s.ingredient);
    if (!kept.some((k) => covers(needs, k.map((s) => s.ingredient)))) kept.push(route);
  }
  return kept;
}
