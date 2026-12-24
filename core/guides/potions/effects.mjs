// Los efectos que se pueden preparar en Bedrock: nombre, para qué sirven, cuánto duran y desde
// cuándo están. Las recetas están aparte (recipes.mjs). De dónde sale cada dato:
// docs/guides/potions.md.

import { availability } from '../version.mjs';
import { compareVersions } from '../../worlds/game-version.mjs';
import { perLanguage, t } from '../../i18n/index.mjs';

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
 * @property {string} [other]  otras palabras con las que se busca
 * @property {string} potion   la poción, como la llama el juego en es_MX
 * @property {string} splash   la arrojadiza
 * @property {string} lingering  la persistente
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

/** @type {() => readonly Effect[]} */
export const EFFECTS = perLanguage(() => Object.freeze([
  {
    id: 'night_vision',
    label: t('Visión nocturna'),
    other: t('ver oscuridad'),
    potion: t('Poción de visión nocturna'),
    splash: t('Poción arrojadiza de visión nocturna'),
    lingering: t('Poción persistente de visión nocturna'),
    use: t('Ves bien en la oscuridad y bajo el agua.'),
    variants: LONG_LASTING,
  },
  {
    id: 'fire_resistance',
    label: t('Resistencia al fuego'),
    other: t('lava quemar antifuego'),
    potion: t('Poción de resistencia al fuego'),
    splash: t('Poción arrojadiza de resistencia al fuego'),
    lingering: t('Poción persistente de resistencia al fuego'),
    use: t('La lava y el fuego no te hacen daño.'),
    variants: LONG_LASTING,
  },
  {
    id: 'water_breathing',
    label: t('Respiración acuática'),
    other: t('respirar agua bucear ahogar'),
    potion: t('Poción de respiración'),
    splash: t('Poción arrojadiza de respiración'),
    lingering: t('Poción persistente de respiración'),
    use: t('No te ahogas bajo el agua.'),
    variants: LONG_LASTING,
  },
  {
    id: 'swiftness',
    label: t('Rapidez'),
    other: t('velocidad correr rápido'),
    potion: t('Poción de rapidez'),
    splash: t('Poción arrojadiza de rapidez'),
    lingering: t('Poción persistente de rapidez'),
    use: t('Caminas y corres más rápido.'),
    variants: THREE_KINDS,
  },
  {
    id: 'strength',
    label: t('Fuerza'),
    other: t('pegar daño'),
    potion: t('Poción de fuerza'),
    splash: t('Poción arrojadiza de fuerza'),
    lingering: t('Poción persistente de fuerza'),
    use: t('Tus golpes hacen más daño.'),
    variants: THREE_KINDS,
  },
  {
    id: 'healing',
    label: t('Curación'),
    other: t('curar vida salud'),
    potion: t('Poción de curación'),
    splash: t('Poción arrojadiza de curación'),
    lingering: t('Poción persistente de curación'),
    use: t('Cura al instante. A zombis y esqueletos los lastima.'),
    variants: INSTANT,
  },
  {
    id: 'regeneration',
    label: t('Regeneración'),
    other: t('curar vida'),
    potion: t('Poción de regeneración'),
    splash: t('Poción arrojadiza de regeneración'),
    lingering: t('Poción persistente de regeneración'),
    use: t('Recuperas vida poco a poco.'),
    variants: HEALTH_OVER_TIME,
  },
  {
    id: 'leaping',
    label: t('Salto'),
    other: t('saltar brincar'),
    potion: t('Poción de salto'),
    splash: t('Poción arrojadiza de salto'),
    lingering: t('Poción persistente de salto'),
    use: t('Saltas más alto y te lastimas menos al caer.'),
    variants: THREE_KINDS,
  },
  {
    id: 'slow_falling',
    label: t('Caída lenta'),
    other: t('caer planear'),
    potion: t('Poción de caída lenta'),
    splash: t('Poción arrojadiza de caída lenta'),
    lingering: t('Poción persistente de caída lenta'),
    use: t('Caes despacio y sin lastimarte.'),
    since: '1.6',
    variants: { normal: { seconds: 1.5 * MIN }, long: { seconds: 4 * MIN } },
  },
  {
    id: 'invisibility',
    label: t('Invisibilidad'),
    other: t('invisible'),
    potion: t('Poción de invisibilidad'),
    splash: t('Poción arrojadiza de invisibilidad'),
    lingering: t('Poción persistente de invisibilidad'),
    use: t('Los mobs te ven menos. La armadura que traes sí se nota.'),
    variants: LONG_LASTING,
  },
  {
    id: 'turtle_master',
    label: t('Maestro tortuga'),
    other: t('resistencia aguantar'),
    potion: t('Poción del maestro tortuga'),
    splash: t('Poción arrojadiza del maestro tortuga'),
    lingering: t('Poción persistente del maestro tortuga'),
    use: t('Aguantas mucho más daño, pero te mueves muy lento.'),
    since: '1.5',
    variants: { normal: { seconds: 20 }, long: { seconds: 40 }, strong: { seconds: 20, level: 'II' } },
  },
  {
    id: 'weakness',
    label: t('Debilidad'),
    other: t('curar aldeano zombi'),
    potion: t('Poción de debilidad'),
    splash: t('Poción arrojadiza de debilidad'),
    lingering: t('Poción persistente de debilidad'),
    use: t('Baja el daño de los golpes. Arrojadiza, sirve para curar aldeanos zombis junto con una manzana de oro.'),
    variants: { normal: { seconds: 1.5 * MIN }, long: { seconds: 4 * MIN } },
  },
  {
    id: 'slowness',
    label: t('Lentitud'),
    other: t('lento'),
    potion: t('Poción de lentitud'),
    splash: t('Poción arrojadiza de lentitud'),
    lingering: t('Poción persistente de lentitud'),
    use: t('Frena a quien le caiga.'),
    variants: { normal: { seconds: 1.5 * MIN }, long: { seconds: 4 * MIN }, strong: { seconds: 20, level: 'IV', since: '1.16' } },
  },
  {
    id: 'poison',
    label: t('Veneno'),
    potion: t('Poción de veneno'),
    splash: t('Poción arrojadiza de veneno'),
    lingering: t('Poción persistente de veneno'),
    use: t('Quita vida poco a poco, pero no mata. A zombis, esqueletos y arañas no les hace nada.'),
    variants: HEALTH_OVER_TIME,
  },
  {
    id: 'harming',
    label: t('Daño'),
    other: t('lastimar'),
    potion: t('Poción de daño'),
    splash: t('Poción arrojadiza de daño'),
    lingering: t('Poción persistente de daño'),
    use: t('Lastima al instante. A zombis y esqueletos los cura.'),
    variants: INSTANT,
  },
  {
    id: 'wind_charged',
    label: t('Vendaval'),
    other: t('viento'),
    potion: t('Poción de vendaval'),
    splash: t('Poción arrojadiza de vendaval'),
    lingering: t('Poción persistente de vendaval'),
    use: t('Quien la tenga suelta una ráfaga de viento al morir.'),
    since: '1.21',
    variants: ONLY_NORMAL,
  },
  {
    id: 'weaving',
    label: t('Tejedura'),
    other: t('telaraña'),
    potion: t('Poción de tejedura'),
    splash: t('Poción arrojadiza de tejedura'),
    lingering: t('Poción persistente de tejedura'),
    use: t('Las telarañas te frenan menos, y al morir aparecen más.'),
    since: '1.21',
    variants: ONLY_NORMAL,
  },
  {
    id: 'oozing',
    label: t('Exudación'),
    potion: t('Poción de exudación'),
    splash: t('Poción arrojadiza de exudación'),
    lingering: t('Poción persistente de exudación'),
    use: t('Quien la tenga suelta slimes al morir.'),
    since: '1.21',
    variants: ONLY_NORMAL,
  },
  {
    id: 'infested',
    label: t('Infestación'),
    other: t('pez de plata'),
    potion: t('Poción de infestación'),
    splash: t('Poción arrojadiza de infestación'),
    lingering: t('Poción persistente de infestación'),
    use: t('Quien la tenga puede soltar peces de plata al recibir daño.'),
    since: '1.21',
    variants: ONLY_NORMAL,
  },
  {
    id: 'freezing',
    label: t('Congelamiento'),
    other: t('hielo frío congelar'),
    potion: t('Poción de congelamiento'),
    splash: t('Poción arrojadiza de congelamiento'),
    lingering: t('Poción persistente de congelamiento'),
    use: t('Frena y quita vida poco a poco. A zombis, esqueletos, osos polares y gólems de nieve no les hace nada.'),
    since: '26.70',
    experiment: '26.60',
    // Con el experimento de la 26.60 la larga no se podía preparar (MCPE-243361).
    variants: { normal: { seconds: 45 }, long: { seconds: 1.5 * MIN, since: '26.70', unconfirmed: true } },
  },
]));

const BY_ID = perLanguage(() => new Map(EFFECTS().map((e) => [e.id, e])));

/** @returns {Effect|null} */
export function effectById(id) {
  return BY_ID().get(id) ?? null;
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
  const name = { drink: e.potion, splash: e.splash, lingering: e.lingering }[form];
  return level ? `${name} ${level}` : name;
}

/** Versiones donde cambia algo de esta guía, para el selector de versión. */
export const POTION_MILESTONES = perLanguage(() => Object.freeze(
  [...new Set([SPLASH_FULL_SINCE, ...EFFECTS().flatMap((e) => [e.since, e.experiment, ...Object.values(e.variants).map((v) => v.since)])])]
    .filter((v) => v && compareVersions(v, '1.16') >= 0)
    .sort((a, b) => compareVersions(b, a)),
));
