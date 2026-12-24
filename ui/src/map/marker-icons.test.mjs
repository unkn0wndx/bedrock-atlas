import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkDrawing } from './drawing.test-helper.mjs';
import { MARKER_ICONS, MARKER_ICON_IDS, isMarkerIcon } from './marker-icons.mjs';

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

test('cada ícono está bien dibujado y cabe en el marco del marcador', () => {
  for (const id of MARKER_ICON_IDS()) {
    const { art } = MARKER_ICONS()[id];
    checkDrawing(art, id, 32);
    assert.equal(art.cell % 2, 0, `"${id}": el marco va en cuadritos de 2 px`);
  }
});

test('no hay dos íconos con el mismo dibujo', () => {
  const seen = new Map();
  for (const id of MARKER_ICON_IDS()) {
    const { rows, colors } = MARKER_ICONS()[id].art;
    const key = JSON.stringify([rows, colors]);
    assert.ok(!seen.has(key), `"${id}" es igual a "${seen.get(key)}"`);
    seen.set(key, id);
  }
});

test('isMarkerIcon solo reconoce los íconos propios', () => {
  assert.equal(isMarkerIcon('chest'), true);
  assert.equal(isMarkerIcon('toString'), false);
  assert.equal(isMarkerIcon(null), false);
  assert.equal(isMarkerIcon('dragon'), false);
});
