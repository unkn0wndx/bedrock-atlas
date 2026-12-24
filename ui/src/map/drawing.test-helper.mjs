// Lo que revisan las pruebas de cualquier dibujo de la app (solo para pruebas).
import assert from 'node:assert/strict';
import { PALETTE } from './pixel-icons.mjs';
import { gridOf, pngBytes } from './pixel-art.mjs';

/** ¿Es un dibujo? Un Art (art() en pixel-art.mjs) o solo sus filas, con letras de PALETTE. */
export const isDrawing = (v) => Boolean(v) && (Array.isArray(v) ? v.length > 0 && v.every((r) => typeof r === 'string') : Array.isArray(v.rows) && typeof v.colors === 'object');

/**
 * Filas parejas, letras con color, cabe en `side` pixeles y se puede hacer imagen.
 * @param {object|string[]} drawing
 * @param {string} where  para el mensaje de error
 * @param {number} [side]  lado del cuadro donde cabe a su tamaño normal (las caras miden 24×33)
 */
export function checkDrawing(drawing, where, side = 36) {
  assert.ok(isDrawing(drawing), `${where}: no es un dibujo`);
  const plain = Array.isArray(drawing);
  const { rows, colors, cell } = plain ? { rows: drawing, colors: PALETTE, cell: 2 } : drawing;
  assert.ok(Number.isInteger(cell) && cell > 0, `${where}: cuadritos de ${cell} px`);
  const width = rows[0].length;
  for (const [y, row] of rows.entries()) {
    assert.equal(row.length, width, `${where}, fila ${y}: “${row}”`);
    for (const c of row) assert.ok(c === '.' || /^#[0-9A-F]{6}$/i.test(Object.hasOwn(colors, c) ? colors[c] : ''), `${where}, fila ${y}: “${c}” no tiene color`);
  }
  assert.ok(width * cell <= side && rows.length * cell <= side, `${where}: ${width * cell}×${rows.length * cell} no cabe en ${side}`);
  if (plain) assert.ok(width === 16 && rows.length === 16, `${where}: las filas sueltas son de 16×16`);
  const painted = rows.join('').replaceAll('.', '').length;
  assert.ok(painted > 8, `${where} casi no tiene pixeles`);
  assert.doesNotThrow(() => pngBytes(gridOf(drawing, PALETTE)), where);
}
