import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkDrawing } from './drawing.test-helper.mjs';
import { MARKER_ICONS, MARKER_ICON_GROUPS, MARKER_ICON_IDS, isMarkerIcon } from './marker-icons.mjs';
import { PIXEL_ICONS } from './pixel-icons.mjs';
import { STRUCTURE_TYPES } from './structure-types.mjs';

const own = () => MARKER_ICON_GROUPS()[0].icons;

test('hay entre 16 y 24 íconos propios, y todos llevan llave corta y nombre en español', () => {
  assert.ok(own().length >= 16 && own().length <= 24);
  for (const id of own()) assert.match(id, /^[a-z]+$/, `llave "${id}"`);
  for (const id of MARKER_ICON_IDS()) {
    assert.match(id, /^([a-z]+|(structure|layer):[a-z_]+)$/, `llave "${id}"`);
    assert.ok(id.length <= 32, 'cabe en la columna icon (32 letras)');
    assert.ok(MARKER_ICONS()[id].label, `"${id}" sin nombre`);
  }
  const labels = MARKER_ICON_IDS().map((id) => MARKER_ICONS()[id].label);
  assert.equal(new Set(labels).size, labels.length, 'nombres repetidos');
});

test('todas las estructuras se pueden elegir, con el mismo dibujo que en el mapa', () => {
  for (const type of Object.keys(STRUCTURE_TYPES())) {
    assert.ok(isMarkerIcon(`structure:${type}`), `falta "${type}"`);
    assert.equal(MARKER_ICONS()[`structure:${type}`].art, PIXEL_ICONS[type], type);
  }
});

test('los grupos para elegir tienen todos los íconos, sin repetir', () => {
  assert.deepEqual(MARKER_ICON_GROUPS().flatMap((g) => g.icons), MARKER_ICON_IDS());
  const [first, ...rest] = MARKER_ICON_GROUPS();
  assert.equal(first.label, null, 'los propios van sin título');
  for (const g of rest) assert.ok(g.label && g.icons.length, `grupo "${g.id}"`);
});

test('cada ícono está bien dibujado; los propios caben enteros en el marco del marcador', () => {
  for (const id of MARKER_ICON_IDS()) checkDrawing(MARKER_ICONS()[id].art, id, own().includes(id) ? 32 : 36);
});

test('no hay dos íconos propios con el mismo dibujo', () => {
  const seen = new Map();
  for (const id of own()) {
    const { rows, colors } = MARKER_ICONS()[id].art;
    const key = JSON.stringify([rows, colors]);
    assert.ok(!seen.has(key), `"${id}" es igual a "${seen.get(key)}"`);
    seen.set(key, id);
  }
});

test('isMarkerIcon solo reconoce los íconos propios', () => {
  assert.equal(isMarkerIcon('chest'), true);
  assert.equal(isMarkerIcon('structure:village'), true);
  assert.equal(isMarkerIcon('village'), false, 'la llave de una estructura lleva su prefijo');
  assert.equal(isMarkerIcon('structure:nueva'), false);
  assert.equal(isMarkerIcon('toString'), false);
  assert.equal(isMarkerIcon(null), false);
  assert.equal(isMarkerIcon('dragon'), false);
});
