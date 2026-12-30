// Los textos de la pantalla que dependen de las cuentas de core/guides/horses. Funciones puras
// (horses.test.mjs).

import { foalQuality, foalsFor, heartsOf, jumpBlocks, seenFor, speedOf, wantChance } from '../../../../../core/guides/horses/plan.mjs';
import { chanceText } from '../../../../../core/guides/loot/plan.mjs';
import { currentLocale, perLanguage, t, tn } from '../../../../../core/i18n/index.mjs';

const oneDecimal = perLanguage(() => new Intl.NumberFormat(currentLocale(), { maximumFractionDigits: 1 }));
/** 12.25 → "12.3" ("12,3" en francés). */
export const short = (n) => oneDecimal().format(n);

/**
 * Qué tan fácil es que salga la cría que se busca, o null si no se eligió nada.
 * @returns {{ chance: string, foals: string|null, herd: string|null }|null}
 *   herd: el consejo de buscar una manada, si ningún padre tiene ese color
 */
export function wantAnswer(want, a, b, version) {
  if (!want.color && !want.mark) return null;
  const chance = wantChance(want, a, b, version);
  const missing = want.color && want.color !== a.color && want.color !== b.color;
  const herd = missing ? t('Ninguno de los dos tiene ese color. Sale más rápido buscar una manada: todos los de una manada son del mismo color.') : null;
  if (chance <= 0) return { chance: t('De estos dos no puede salir.'), foals: null, herd };
  const half = foalsFor(chance, 0.5);
  const almost = foalsFor(chance, 0.9);
  return {
    chance: t('Sale en el {percent} de las crías.', { percent: chanceText(chance) }),
    foals: almost > 1 ? tn(half, 'Con {n} cría ya tienes la mitad de probabilidad; con {almost}, 9 de cada 10.', 'Con {n} crías ya tienes la mitad de probabilidad; con {almost}, 9 de cada 10.', { almost }) : null,
    herd,
  };
}

/** Lo que se anota, con su unidad: "11 corazones", "10.3 segundos", "3 bloques". */
export const SEEN_TEXT = {
  health: (n) => tn(n, '{hearts} corazón', '{hearts} corazones', { hearts: short(n) }),
  speed: (n) => t('{seconds} segundos en 100 bloques', { seconds: short(n) }),
  jump: (n) => tn(n, 'Salta {blocks} bloque', 'Salta {blocks} bloques', { blocks: short(n) }),
};

/** De 0 a 1, qué tan bueno es, con una palabra. */
export function qualityText(q) {
  if (q >= 0.85) return t('De los mejores');
  if (q >= 0.65) return t('Muy bueno');
  if (q >= 0.4) return t('Normal||caballo');
  return q >= 0.2 ? t('Flojo') : t('De los peores');
}

/** Lo que se puede esperar de la cría en una de las tres cosas. */
export function foalText(stat, seenA, seenB) {
  const foal = foalQuality(stat, seenA, seenB);
  const seen = (q) => short(seenFor(stat, q));
  return {
    ...foal,
    text: FOAL_TEXT[stat]({ usual: seen(foal.usual), from: seen(foal.from), to: seen(foal.to) }),
    betterText: foal.better < 0.01 ? t('Casi nunca sale mejor que los dos.') : t('Mejor que los dos: {percent}', { percent: chanceText(foal.better) }),
  };
}

const FOAL_TEXT = {
  health: (v) => t('Lo normal: {usual} corazones. Puede salir de {from} a {to}.', v),
  speed: (v) => t('Lo normal: {usual} segundos en 100 bloques. Puede salir de {from} a {to}.', v),
  jump: (v) => t('Lo normal: salta {usual} bloques. Puede salir de {from} a {to}.', v),
};

/** Un número fijo o de tanto a tanto. */
const span = (value, text) => (Array.isArray(value) ? t('{from} a {to}', { from: text(value[0]), to: text(value[1]) }) : text(value));

/** Los tres números de un pariente, listos para leer. @param {import('../../../../../core/guides/horses/data.mjs').Kin} kin */
export const kinNumbers = (kin) => ({
  hearts: span(kin.health, (n) => short(heartsOf(n))),
  speed: span(kin.speed, (n) => short(speedOf(n))),
  jump: span(kin.jump, (n) => short(jumpBlocks(n))),
});

/** Cuánto adelanta una comida a la cría: "30 segundos", "4 minutos". */
export const growText = (seconds) => (seconds < 60 ? tn(seconds, '{n} segundo antes', '{n} segundos antes') : tn(seconds / 60, '{n} minuto antes', '{n} minutos antes'));
