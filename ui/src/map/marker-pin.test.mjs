import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MARKER_ICON_IDS } from './marker-icons.mjs';
import { FRAME_GRID, PIN_ROWS, markerPinGrid } from './marker-pin.mjs';
import { MARKER_COLORS, PIN_BOX } from './marker-style.mjs';
import { pngBytes } from './pixel-art.mjs';

test('cada ícono con cada color cabe en su marco y se puede hacer imagen', () => {
  for (const icon of MARKER_ICON_IDS()) {
    for (const { id, hex } of MARKER_COLORS()) {
      const grid = markerPinGrid({ category: 'other', color: id, icon });
      assert.equal(grid.length, PIN_ROWS);
      assert.ok(grid.every((row) => row.length === FRAME_GRID));
      assert.ok(grid.flat().includes(hex), `${icon}: la punta es de su color (${id})`);
      assert.doesNotThrow(() => pngBytes(grid));
    }
  }
});

test('las medidas del dibujo y las del pin en el mapa son las mismas', () => {
  assert.equal(FRAME_GRID * 2, PIN_BOX.width);
  assert.equal(PIN_ROWS * 2, PIN_BOX.height);
  const last = markerPinGrid({}).at(-1);
  assert.deepEqual(last.flatMap((c, x) => (c ? [x] : [])), [PIN_BOX.tipX / 2 - 1, PIN_BOX.tipX / 2], 'la punta queda en su bloque');
});

test('sin punta queda solo el marco, y lo desconocido usa el de su categoría', () => {
  assert.equal(markerPinGrid({ category: 'base' }, { tip: false }).length, FRAME_GRID);
  assert.deepEqual(markerPinGrid({ category: 'base', color: 'nuevo', icon: 'dragon' }), markerPinGrid({ category: 'base' }));
  assert.doesNotThrow(() => markerPinGrid(null));
});
