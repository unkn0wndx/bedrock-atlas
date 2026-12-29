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
      assert.equal(grid.length, PIN_BOX.height);
      assert.ok(grid.every((row) => row.length === PIN_BOX.width));
      assert.ok(grid.flat().includes(hex), `${icon}: la punta es de su color (${id})`);
      assert.doesNotThrow(() => pngBytes(grid));
    }
  }
});

test('las medidas del dibujo y las del pin en el mapa son las mismas', () => {
  assert.equal(FRAME_GRID * 2, PIN_BOX.width);
  assert.equal(PIN_ROWS * 2, PIN_BOX.height);
  const painted = (row) => row.flatMap((c, x) => (c ? [x] : []));
  const { tipX } = PIN_BOX;
  assert.deepEqual(painted(markerPinGrid({}).at(-1)), [tipX - 2, tipX - 1, tipX, tipX + 1], 'la punta queda en su bloque');
  assert.deepEqual(painted(markerPinGrid({}, { small: true }).at(-1)), [tipX / 2 - 1, tipX / 2], 'también en el chico');
});

test('ningún ícono tapa el marco, aunque su dibujo sea más grande', () => {
  for (const small of [false, true]) {
    const cell = small ? 1 : 2;
    const side = FRAME_GRID * cell;
    const rim = (grid) => grid.flatMap((row, y) => row.filter((_, x) => y >= side || Math.min(x, y, side - 1 - x, side - 1 - y) < 2 * cell));
    const plain = rim(markerPinGrid({ icon: 'house' }, { small }));
    for (const icon of MARKER_ICON_IDS()) assert.deepEqual(rim(markerPinGrid({ icon }, { small })), plain, `${icon}${small ? ', chico' : ''}`);
  }
});

test('uno con fotos lleva una cámara en la esquina de abajo, sin tapar la punta', () => {
  for (const look of [{}, { small: true }, { tip: false }, { tip: false, small: true }]) {
    const [plain, camera] = [markerPinGrid({ category: 'base' }, look), markerPinGrid({ category: 'base', photos: [{ id: 'a' }] }, look)];
    const side = FRAME_GRID * (look.small ? 1 : 2);
    const changed = plain.flatMap((row, y) => row.flatMap((c, x) => (c === camera[y][x] ? [] : [[x, y]])));
    assert.ok(changed.length > 20 && changed.every(([, y]) => y < side), JSON.stringify(look));
  }
  assert.deepEqual(markerPinGrid({ category: 'base', photos: [] }), markerPinGrid({ category: 'base' }));
});

test('sin punta queda solo el marco, y lo desconocido usa el de su categoría', () => {
  assert.equal(markerPinGrid({ category: 'base' }, { tip: false }).length, PIN_BOX.width);
  assert.equal(markerPinGrid({ category: 'base' }, { tip: false, small: true }).length, PIN_BOX.fanSide);
  assert.deepEqual(markerPinGrid({ category: 'base', color: 'nuevo', icon: 'dragon' }), markerPinGrid({ category: 'base' }));
  assert.doesNotThrow(() => markerPinGrid(null));
});
