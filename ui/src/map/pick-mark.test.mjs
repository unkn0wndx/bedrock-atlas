import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkDrawing } from './drawing.test-helper.mjs';
import { PICK_COLOR, PICK_GLYPHS, PICK_ICON, paintPickSlot, paintPickTick } from './pick-mark.mjs';

const blank = (side) => Array.from({ length: side }, () => Array(side).fill(null));
const paint = (part, far) => {
  const grid = blank(far ? 36 : 52);
  paintPickSlot(grid, part, far);
  paintPickTick(grid, part, far);
  return grid;
};
const text = (grid) => JSON.stringify(grid);

test('el ícono de la herramienta es un dibujo parejo de 16×16', () => {
  checkDrawing(PICK_ICON, 'pick');
  assert.deepEqual([PICK_ICON.rows.length, PICK_ICON.rows[0].length], [16, 16]);
});

test('los de sus botones miden 11×11, como los demás de un color', () => {
  for (const [name, rows] of Object.entries(PICK_GLYPHS)) {
    assert.equal(rows.length, 11, name);
    for (const row of rows) assert.match(row, /^[.#]{11}$/, name);
  }
});

test('la casilla no tapa lo que ya estaba dibujado adentro', () => {
  for (const [side, far] of [[52, false], [36, true]]) {
    const grid = blank(side);
    grid[side >> 1][side >> 1] = '#ABCDEF';
    paintPickSlot(grid, 'all', far);
    assert.equal(grid[side >> 1][side >> 1], '#ABCDEF');
    assert.ok(grid[(side >> 1) + 2][side >> 1], 'el fondo se llena');
    assert.equal(grid[0][side - 1], null, 'no se sale del pin');
  }
});

test('se distingue sin ver el color: a medias, la orilla va a rayas y el signo es otro', () => {
  for (const far of [false, true]) {
    const all = paint('all', far);
    const some = paint('some', far);
    assert.notEqual(text(all), text(some));
    // Un renglón de la orilla de arriba: sin cortes si está elegida, con cortes si es a medias.
    const y = far ? 5 : 4;
    const row = (grid) => grid[y].slice(20, far ? 30 : 46);
    assert.equal(new Set(row(all)).size, 1);
    assert.equal(new Set(row(some)).size, 2);
  }
});

test('el color del mapa y el del panel son el mismo', () => {
  const css = readFileSync(new URL('../screens/map/pick.css', import.meta.url), 'utf8');
  assert.equal(css.match(/--pick: (#[0-9a-f]{6});/i)?.[1].toUpperCase(), PICK_COLOR);
});
