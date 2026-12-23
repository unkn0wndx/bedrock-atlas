// Los efectos que se pueden preparar en Bedrock: nombre, para qué sirven, cuánto duran y desde
// cuándo están. Las recetas están aparte (recipes.mjs). De dónde sale cada dato:
// docs/guides/potions.md.

import { availability } from '../version.mjs';
import { compareVersions } from '../../worlds/game-version.mjs';

/**
 * @typedef {'night_vision'|'invisibility'|'leaping'|'fire_resistance'|'swiftness'|'slowness'|'turtle_master'
 *   |'water_breathing'|'healing'|'harming'|'poison'|'regeneration'|'strength'|'weakness'|'slow_falling'
 *   |'wind_charged'|'weaving'|'oozing'|'infested'|'freezing'} EffectId
 * @typedef {'normal'|'long'|'strong'} Strength
 * @typedef {'drink'|'splash'|'lingering'} Form
 *
 * @typedef {object} Variant
 * @property {number|null} seconds  cuánto dura tomada; null: el efecto es al instante
 * @property {string} [level]       cómo la llama el juego ("II")
 * @property {string} [since]       si llegó después que el efecto
 * @property {boolean} [unconfirmed]  la duración no está confirmada para Bedrock
 *
 * @typedef {object} Effect
 * @property {EffectId} id
 * @property {string} label    el efecto, corto
 * @property {string} potion   la poción, como la llama el juego en es_MX
 * @property {string} use      para qué sirve, en una frase
 * @property {string} [since]
 * @property {string} [experiment]
 * @property {Partial<Record<Strength, Variant>>} variants  solo las que existen
 */

export const STRENGTHS = /** @type {const} */ (['normal', 'long', 'strong']);
export const FORMS = /** @type {const} */ (['drink', 'splash', 'lingering']);

/** Desde esta versión la arrojadiza dura lo mismo que la tomable. Antes, tres cuartas partes. */
export const SPLASH_FULL_SINCE = '1.21';

const MIN = 60;
/** 3:00, 8:00 con redstone y 1:30 la fuerte. */
const LONG_LASTING = { normal: { seconds: 3 * MIN }, long: { seconds: 8 * MIN } };
const THREE_KINDS = { ...LONG_LASTING, strong: { seconds: 1.5 * MIN, level: 'II' } };
/** Veneno y Regeneración: en Bedrock la larga dura 2:00 (en Java, 1:30). */
const HEALTH_OVER_TIME = { normal: { seconds: 45 }, long: { seconds: 2 * MIN }, strong: { seconds: 22.5, level: 'II' } };
const INSTANT = { normal: { seconds: null }, strong: { seconds: null, level: 'II' } };
const ONLY_NORMAL = { normal: { seconds: 3 * MIN } };

/** @type {readonly Effect[]} */
export const EFFECTS = Object.freeze([
  { id: 'night_vision', label: 'Visión nocturna', potion: 'Poción de visión nocturna', use: 'Ves bien en la oscuridad y bajo el agua.', variants: LONG_LASTING },
  { id: 'fire_resistance', label: 'Resistencia al fuego', potion: 'Poción de resistencia al fuego', use: 'La lava y el fuego no te hacen daño.', variants: LONG_LASTING },
  { id: 'water_breathing', label: 'Respiración acuática', potion: 'Poción de respiración', use: 'No te ahogas bajo el agua.', variants: LONG_LASTING },
  { id: 'swiftness', label: 'Rapidez', potion: 'Poción de rapidez', use: 'Caminas y corres más rápido.', variants: THREE_KINDS },
  { id: 'strength', label: 'Fuerza', potion: 'Poción de fuerza', use: 'Tus golpes hacen más daño.', variants: THREE_KINDS },
  { id: 'healing', label: 'Curación', potion: 'Poción de curación', use: 'Cura al instante. A zombis y esqueletos los lastima.', variants: INSTANT },
  { id: 'regeneration', label: 'Regeneración', potion: 'Poción de regeneración', use: 'Recuperas vida poco a poco.', variants: HEALTH_OVER_TIME },
  { id: 'leaping', label: 'Salto', potion: 'Poción de salto', use: 'Saltas más alto y te lastimas menos al caer.', variants: THREE_KINDS },
  {
    id: 'slow_falling',
    label: 'Caída lenta',
    potion: 'Poción de caída lenta',
    use: 'Caes despacio y sin lastimarte.',
    since: '1.6',
    variants: { normal: { seconds: 1.5 * MIN }, long: { seconds: 4 * MIN } },
  },
  { id: 'invisibility', label: 'Invisibilidad', potion: 'Poción de invisibilidad', use: 'Los mobs te ven menos. La armadura que traes sí se nota.', variants: LONG_LASTING },
  {
    id: 'turtle_master',
    label: 'Maestro tortuga',
    potion: 'Poción del maestro tortuga',
    use: 'Aguantas mucho más daño, pero te mueves muy lento.',
    since: '1.5',
    variants: { normal: { seconds: 20 }, long: { seconds: 40 }, strong: { seconds: 20, level: 'II' } },
  },
  {
    id: 'weakness',
    label: 'Debilidad',
    potion: 'Poción de debilidad',
    use: 'Baja el daño de los golpes. Arrojadiza, sirve para curar aldeanos zombis junto con una manzana de oro.',
    variants: { normal: { seconds: 1.5 * MIN }, long: { seconds: 4 * MIN } },
  },
  {
    id: 'slowness',
    label: 'Lentitud',
    potion: 'Poción de lentitud',
    use: 'Frena a quien le caiga.',
    variants: { normal: { seconds: 1.5 * MIN }, long: { seconds: 4 * MIN }, strong: { seconds: 20, level: 'IV', since: '1.16' } },
  },
  { id: 'poison', label: 'Veneno', potion: 'Poción de veneno', use: 'Quita vida poco a poco, pero no mata. A zombis, esqueletos y arañas no les hace nada.', variants: HEALTH_OVER_TIME },
  { id: 'harming', label: 'Daño', potion: 'Poción de daño', use: 'Lastima al instante. A zombis y esqueletos los cura.', variants: INSTANT },
  { id: 'wind_charged', label: 'Vendaval', potion: 'Poción de vendaval', use: 'Quien la tenga suelta una ráfaga de viento al morir.', since: '1.21', variants: ONLY_NORMAL },
  { id: 'weaving', label: 'Tejedura', potion: 'Poción de tejedura', use: 'Las telarañas te frenan menos, y al morir aparecen más.', since: '1.21', variants: ONLY_NORMAL },
  { id: 'oozing', label: 'Exudación', potion: 'Poción de exudación', use: 'Quien la tenga suelta slimes al morir.', since: '1.21', variants: ONLY_NORMAL },
  { id: 'infested', label: 'Infestación', potion: 'Poción de infestación', use: 'Quien la tenga puede soltar peces de plata al recibir daño.', since: '1.21', variants: ONLY_NORMAL },
  {
    id: 'freezing',
    label: 'Congelamiento',
    potion: 'Poción de congelamiento',
    use: 'Frena y quita vida poco a poco. A zombis, esqueletos, osos polares y gólems de nieve no les hace nada.',
    since: '26.70',
    experiment: '26.60',
    // Con el experimento de la 26.60 la larga no se podía preparar (MCPE-243361).
    variants: { normal: { seconds: 45 }, long: { seconds: 1.5 * MIN, since: '26.70', unconfirmed: true } },
  },
]);

const BY_ID = new Map(EFFECTS.map((e) => [e.id, e]));

/** @returns {Effect|null} */
export function effectById(id) {
  return BY_ID.get(id) ?? null;
}

/** Si ese efecto existe normal, más largo o más fuerte. */
export function hasVariant(effect, strength) {
  const e = effectById(effect);
  return Boolean(e) && Object.hasOwn(e.variants, strength);
}

/** Las que existen de ese efecto, en el orden de STRENGTHS. */
export function strengthsOf(effect) {
  return STRENGTHS.filter((s) => hasVariant(effect, s));
}

/** Desde cuándo está, contando lo que haya llegado después que el efecto. */
export function variantVersions(effect, strength) {
  const e = effectById(effect);
  const v = e.variants[strength];
  return v.since ? { since: v.since } : { since: e.since, experiment: e.experiment };
}

/** @returns {import('../version.mjs').Availability} */
export function variantAvailability(effect, strength, version) {
  return hasVariant(effect, strength) ? availability(variantVersions(effect, strength), version) : 'no';
}

/**
 * Cuántos segundos dura, o null si es al instante.
 * @param {{ effect: EffectId, strength?: Strength, form?: Form, version?: string|null }} what
 */
export function potionSeconds({ effect, strength = 'normal', form = 'drink', version = null }) {
  const { seconds } = effectById(effect).variants[strength];
  if (seconds == null) return null;
  if (form === 'splash' && availability({ since: SPLASH_FULL_SINCE }, version) !== 'yes') return seconds * 0.75;
  return form === 'lingering' ? seconds / 4 : seconds;
}

/** Lo que dura el efecto de una flecha mojada en esa poción. */
export function arrowSeconds(effect, strength = 'normal') {
  const { seconds } = effectById(effect).variants[strength];
  return seconds == null ? null : seconds / 8;
}

/** "3:00", como lo escribe el juego: sin las fracciones de segundo. */
export function clock(seconds) {
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Cómo se llama en el juego: "Poción arrojadiza de rapidez II". La larga se llama igual que la
 * normal; lo que cambia es su tiempo.
 * @param {{ effect: EffectId, strength?: Strength, form?: Form }} what
 */
export function potionName({ effect, strength = 'normal', form = 'drink' }) {
  const e = effectById(effect);
  const { level } = e.variants[strength];
  const kind = { drink: '', splash: ' arrojadiza', lingering: ' persistente' }[form];
  return e.potion.replace(/^Poción/, `Poción${kind}`) + (level ? ` ${level}` : '');
}

/** Versiones donde cambia algo de esta guía, para el selector de versión. */
export const POTION_MILESTONES = Object.freeze(
  [...new Set([SPLASH_FULL_SINCE, ...EFFECTS.flatMap((e) => [e.since, e.experiment, ...Object.values(e.variants).map((v) => v.since)])])]
    .filter((v) => v && compareVersions(v, '1.16') >= 0)
    .sort((a, b) => compareVersions(b, a)),
);
