// Los textos de la pantalla que dependen de las cuentas de core/guides/pickaxes. Funciones puras
// (pickaxes.test.mjs).

import { picksFor, picksIn, secondsToMine, whatItMines } from '../../../../../core/guides/pickaxes/plan.mjs';
import { blockById, pickById } from '../../../../../core/guides/pickaxes/data.mjs';
import { inVersion } from '../../../../../core/guides/version.mjs';
import { currentLocale, perLanguage, t } from '../../../../../core/i18n/index.mjs';

/** Qué pide cada nivel: el título de sus renglones en la tabla. */
export const TIER_TITLES = perLanguage(() => Object.freeze({
  wood: t('Con cualquier pico'),
  stone: t('Con el de piedra o uno mejor'),
  iron: t('Con el de hierro o uno mejor'),
  diamond: t('Solo con el de diamante o el de Netherita'),
}));

/** Lo que se le escapa a un pico, según el que hace falta. */
export const NEEDS = perLanguage(() => Object.freeze({
  stone: t('Para estos necesitas uno de piedra'),
  iron: t('Para estos necesitas uno de hierro'),
  diamond: t('Para estos necesitas uno de diamante'),
}));

/** Con qué se saca un bloque, en una frase. */
const ANSWERS = {
  wood: (block) => t('{block}: con cualquier pico, hasta el de madera.', { block }),
  stone: (block) => t('{block}: con el de piedra o uno mejor. El de oro no sirve.', { block }),
  iron: (block) => t('{block}: con el de hierro o uno mejor. El de oro no sirve.', { block }),
  diamond: (block) => t('{block}: solo con el de diamante o el de Netherita.', { block }),
  onlyDiamond: (block) => t('{block}: solo con el de diamante.', { block }),
};

const seconds = perLanguage(() => new Intl.NumberFormat(currentLocale(), { maximumFractionDigits: 2 }));
/** 1.15 → "1.15" ("1,15" en francés). */
export const secondsText = (n) => seconds().format(n);

/** La respuesta para un bloque, con el pico que lo saca más rápido, o null si no está en esa versión. */
export function blockAnswer(id, version) {
  const block = blockById(id);
  if (!block || !inVersion(block, version)) return null;
  const picks = picksFor(block, version);
  const best = picks.reduce((a, b) => (b.speed > a.speed ? b : a));
  const key = block.tier === 'diamond' && picks.length === 1 ? 'onlyDiamond' : block.tier;
  return {
    text: ANSWERS[key](block.label),
    fastest: picks.length > 1 ? t('El más rápido: {pick}, en {seconds} segundos.', { pick: best.label, seconds: secondsText(secondsToMine(best, block)) }) : null,
  };
}

/** El siguiente pico que saca algo más, o null si ya no hay. */
export function nextPick(pick, version) {
  const more = whatItMines(pick, version).missing.find((g) => g.blocks.length);
  const next = more && pickById(more.tier);
  return next && picksIn(version).includes(next) ? next : null;
}
