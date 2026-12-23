// Textos cortos de la guía de encantamientos.

import { enchantLabel, joinNames, pieceName } from '../../../../../core/guides/enchanting/plan.mjs';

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

/** "Une la espada con el libro de Filo V". */
export function stepText({ left, right }, item) {
  const same = !left.from && !right.from && left.kind === 'book' && enchantNames(left.enchants) === enchantNames(right.enchants);
  if (same) return `Une dos libros de ${enchantNames(left.enchants)}`;
  return `Une ${pieceText(left, item)} con ${pieceText(right, item)}`;
}
