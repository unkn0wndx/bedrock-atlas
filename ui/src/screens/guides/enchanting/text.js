// Textos cortos de la guía de encantamientos.

import { ENCHANTMENTS } from '../../../../../core/guides/enchanting/data.mjs';
import { enchantLabel, joinNames, levelLabel, pieceName } from '../../../../../core/guides/enchanting/plan.mjs';

/** "1 nivel", "12 niveles". */
export const levels = (n) => (n === 1 ? '1 nivel' : `${n} niveles`);

/** "Filo V, Saqueo III y Reparación". */
export const enchantNames = (enchants) => joinNames(enchants.map(([id, level]) => enchantLabel(id, level)));

/**
 * Cómo se nombra en un paso: "la espada", "el libro de Filo V" o "el libro del paso 2".
 * @param {import('../../../../../core/guides/enchanting/plan.mjs').Piece} piece
 */
export function pieceText(piece, item) {
  if (piece.kind === 'item') return pieceName(item);
  return piece.from ? `el libro del paso ${piece.from}` : `el libro de ${enchantNames(piece.enchants)}`;
}

/** "Une la espada con el libro de Filo V"; "otro libro" si es igual a uno que ya se le puso. */
export function stepText({ left, right }, item) {
  const same = !left.from && !right.from && left.kind === 'book' && enchantNames(left.enchants) === enchantNames(right.enchants);
  if (same) return `Une dos libros de ${enchantNames(left.enchants)}`;
  const again = !right.from && raised({ left, right }).length > 0;
  return `Une ${pieceText(left, item)} con ${again ? `otro libro de ${enchantNames(right.enchants)}` : pieceText(right, item)}`;
}

/** Los encantamientos de la derecha que la izquierda ya traía: son los que suben de nivel. */
const raised = ({ left, right }) => right.enchants.map(([id]) => id).filter((id) => left.enchants.some(([had]) => had === id));

/** Lo que conviene revisar después del paso, o null: qué trae el libro, o qué subió en el objeto. */
export function resultText(step) {
  const { enchants } = step.result;
  if (step.result.kind === 'book') return `Queda un libro con ${enchantNames(enchants)}.`;
  const up = raised(step);
  return up.length ? `${joinNames(up.map((id) => `${ENCHANTMENTS[id].name} sube a nivel ${levelLabel(Object.fromEntries(enchants)[id])}`))}.` : null;
}

/** "a, b o c". */
export const joinOr = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} o ${names.at(-1)}`);
