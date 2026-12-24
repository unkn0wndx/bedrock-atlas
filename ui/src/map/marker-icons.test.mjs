import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MARKER_ICONS, MARKER_ICON_IDS, isMarkerIcon } from './marker-icons.mjs';
import { ICON_GRID, PALETTE, rowLayers } from './pixel-icons.mjs';
import { PIN_BOX } from './marker-style.mjs';

test('hay entre 16 y 24 íconos, con llaves cortas y nombre en español', () => {
  assert.ok(MARKER_ICON_IDS().length >= 16 && MARKER_ICON_IDS().length <= 24);
  for (const id of MARKER_ICON_IDS()) {
    assert.match(id, /^[a-z]+$/, `llave "${id}"`);
    assert.ok(id.length <= 32, 'cabe en la columna icon (32 letras)');
    assert.ok(MARKER_ICONS()[id].label, `"${id}" sin nombre`);
  }
  const labels = MARKER_ICON_IDS().map((id) => MARKER_ICONS()[id].label);
  assert.equal(new Set(labels).size, labels.length, 'nombres repetidos');
});

test('cada ícono es de 16×16 y solo usa letras de la paleta', () => {
  for (const id of MARKER_ICON_IDS()) {
    const rows = MARKER_ICONS()[id].rows;
    assert.equal(rows.length, ICON_GRID, `"${id}" debe tener ${ICON_GRID} filas`);
    rows.forEach((row, y) => {
      assert.equal(row.length, ICON_GRID, `"${id}", fila ${y}`);
      for (const ch of row) assert.ok(ch === '.' || ch in PALETTE, `"${id}", fila ${y}: "${ch}" no está en la paleta`);
    });
  }
});

test('las esquinas quedan vacías: el dibujo cabe en la cara redonda del pin', () => {
  for (const id of MARKER_ICON_IDS()) {
    MARKER_ICONS()[id].rows.forEach((row, y) => {
      [...row].forEach((ch, x) => {
        if (ch === '.') return;
        // La esquina del pixel más lejos del centro.
        const d = Math.hypot(Math.abs(x + 0.5 - 8) + 0.5, Math.abs(y + 0.5 - 8) + 0.5);
        assert.ok(d <= PIN_BOX.faceR, `"${id}": el pixel ${x},${y} se sale de la cara del pin`);
      });
    });
  }
});

test('ningún ícono está casi vacío ni lleno', () => {
  for (const id of MARKER_ICON_IDS()) {
    const painted = MARKER_ICONS()[id].rows.join('').replaceAll('.', '').length;
    assert.ok(painted > 30, `"${id}" casi no tiene pixeles`);
    assert.ok(painted < 200, `"${id}" casi no deja ver el fondo`);
  }
});

test('isMarkerIcon solo reconoce los íconos propios', () => {
  assert.equal(isMarkerIcon('chest'), true);
  assert.equal(isMarkerIcon('toString'), false);
  assert.equal(isMarkerIcon(null), false);
  assert.equal(isMarkerIcon('dragon'), false);
});

test('rowLayers sirve para los íconos de marcadores', () => {
  const layers = rowLayers(MARKER_ICONS().heart.rows);
  assert.ok(layers.length >= 3);
  for (const l of layers) assert.equal(l.color, PALETTE[l.key]);
});
