// Textos cortos de la guía de encantamientos.

import { ENCHANTMENTS } from '../../../../../core/guides/enchanting/data.mjs';
import { enchantLabel, levelLabel, pieceName } from '../../../../../core/guides/enchanting/plan.mjs';
import { listAnd, t, tn } from '../../../../../core/i18n/index.mjs';

/** "1 nivel", "12 niveles". */
export const levels = (n) => tn(n, '{n} nivel', '{n} niveles');

/** "Filo V, Saqueo III y Reparación". */
export const enchantNames = (enchants) => listAnd(enchants.map(([id, level]) => enchantLabel(id, level)));

/**
 * Cómo se nombra en un paso: "la espada", "el libro de Filo V" o "el libro del paso 2".
 * @param {import('../../../../../core/guides/enchanting/plan.mjs').Piece} piece
 */
export function pieceText(piece, item) {
  if (piece.kind === 'item') return pieceName(item);
  return piece.from ? t('el libro del paso {from}', { from: piece.from }) : t('el libro de {enchants}', { enchants: enchantNames(piece.enchants) });
}

/** "Une la espada con el libro de Filo V"; "otro libro" si es igual a uno que ya se le puso. */
export function stepText({ left, right }, item) {
  const same = !left.from && !right.from && left.kind === 'book' && enchantNames(left.enchants) === enchantNames(right.enchants);
  if (same) return t('Une dos libros de {enchants}', { enchants: enchantNames(left.enchants) });
  const again = !right.from && raised({ left, right }).length > 0;
  return t('Une {left} con {right}', { left: pieceText(left, item), right: again ? t('otro libro de {enchants}', { enchants: enchantNames(right.enchants) }) : pieceText(right, item) });
}

/** Los encantamientos de la derecha que la izquierda ya traía: son los que suben de nivel. */
const raised = ({ left, right }) => right.enchants.map(([id]) => id).filter((id) => left.enchants.some(([had]) => had === id));

/** Lo que conviene revisar después del paso, o null: qué trae el libro, o qué subió en el objeto. */
export function resultText(step) {
  const { enchants } = step.result;
  if (step.result.kind === 'book') return t('Queda un libro con {enchants}.', { enchants: enchantNames(enchants) });
  const level = Object.fromEntries(enchants);
  return raised(step).map((id) => t('{name} sube a nivel {level}.', { name: ENCHANTMENTS()[id].name, level: levelLabel(level[id]) })).join(' ') || null;
}

/** Lo que sale en el yunque, en un renglón. */
export const planSummary = ({ possible, steps, total }) =>
  possible ? tn(steps.length, 'En el yunque: {n} paso, {total}', 'En el yunque: {n} pasos, {total}', { total: levels(total) }) : t('Es demasiado caro para el yunque');

/** Qué hacer si sale demasiado caro. Con ":" si abajo van los botones de lo que se puede quitar. */
export function waysText({ used, made, drop }) {
  if (used && made) return drop ? t('Empieza con un objeto nuevo, usa libros que no hayas juntado o quita algo:') : t('Empieza con un objeto nuevo o usa libros que no hayas juntado.');
  if (used) return drop ? t('Empieza con un objeto nuevo o quita algo:') : t('Empieza con un objeto nuevo.');
  if (made) return drop ? t('Usa libros que no hayas juntado o quita algo:') : t('Usa libros que no hayas juntado.');
  return drop ? t('Quita algo:') : '';
}
