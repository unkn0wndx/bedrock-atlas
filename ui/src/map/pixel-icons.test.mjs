import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadEngine } from '../../../engine/index.mjs';
import { STRUCTURE_TYPES } from './structure-types.mjs';
import { GENERIC_PIXEL_ICON, ICON_GRID, LAYER_PIXEL_ICONS, PALETTE, PIXEL_ICONS, iconLayers, iconRuns, pixelIconFor, rowLayers } from './pixel-icons.mjs';

const engine = await loadEngine();
const allIcons = { ...PIXEL_ICONS, ...LAYER_PIXEL_ICONS, genérico: GENERIC_PIXEL_ICON };

test('cada tipo de estructura tiene su propio ícono en pixel art', () => {
  for (const type of Object.keys(STRUCTURE_TYPES())) {
    assert.ok(PIXEL_ICONS[type], `falta el ícono de "${type}"`);
  }
  for (const { name } of engine.structureTypes) {
    assert.ok(PIXEL_ICONS[name], `falta el ícono de "${name}" (tipo del motor)`);
  }
  assert.ok(PIXEL_ICONS.stronghold, 'falta el ícono de la fortaleza');
});

test('no sobran íconos de tipos que no existen', () => {
  for (const type of Object.keys(LAYER_PIXEL_ICONS)) assert.ok(!STRUCTURE_TYPES()[type], `"${type}" es una capa, no una estructura`);
  for (const type of Object.keys(PIXEL_ICONS)) {
    assert.ok(STRUCTURE_TYPES()[type], `"${type}" tiene ícono pero no está en STRUCTURE_TYPES`);
  }
});

test('cada ícono es de 16×16 y solo usa letras de la paleta', () => {
  for (const [type, rows] of Object.entries(allIcons)) {
    assert.equal(rows.length, ICON_GRID, `"${type}" debe tener ${ICON_GRID} filas`);
    rows.forEach((row, y) => {
      assert.equal(row.length, ICON_GRID, `"${type}", fila ${y}: debe tener ${ICON_GRID} pixeles`);
      for (const ch of row) {
        assert.ok(ch === '.' || ch in PALETTE, `"${type}", fila ${y}: la letra "${ch}" no está en la paleta`);
      }
    });
  }
});

test('ningún ícono está vacío ni es un cuadro lleno', () => {
  for (const [type, rows] of Object.entries(allIcons)) {
    const painted = rows.join('').replaceAll('.', '').length;
    assert.ok(painted > 40, `"${type}" casi no tiene pixeles`);
    assert.ok(painted < ICON_GRID * ICON_GRID, `"${type}" no deja ver el fondo en ningún lado`);
  }
});

test('la paleta son colores hexadecimales de 6 dígitos y no se repiten', () => {
  const seen = new Set();
  for (const [key, color] of Object.entries(PALETTE)) {
    assert.match(color, /^#[0-9A-F]{6}$/i, `color de "${key}"`);
    assert.ok(!seen.has(color.toUpperCase()), `el color ${color} está repetido`);
    seen.add(color.toUpperCase());
  }
  assert.ok(!('.' in PALETTE), 'el punto es transparente, no un color');
});

test('un tipo nuevo del motor usa el ícono genérico', () => {
  assert.equal(pixelIconFor('cueva_de_hielo'), GENERIC_PIXEL_ICON);
  assert.equal(pixelIconFor('village'), PIXEL_ICONS.village);
});

test('las corridas cubren exactamente los pixeles pintados', () => {
  for (const [type, rows] of Object.entries(allIcons)) {
    const grid = rows.map((r) => [...r].map(() => '.'));
    for (const { x, y, w, key } of iconRuns(rows)) {
      for (let i = x; i < x + w; i++) {
        assert.equal(grid[y][i], '.', `"${type}": el pixel ${i},${y} se pinta dos veces`);
        grid[y][i] = key;
      }
    }
    assert.deepEqual(grid.map((r) => r.join('')), rows, `"${type}": las corridas no reproducen el dibujo`);
  }
});

test('iconLayers da un trazo por color y lo guarda para la siguiente vez', () => {
  const layers = iconLayers('village');
  const colors = new Set(PIXEL_ICONS.village.join('').replaceAll('.', ''));
  assert.equal(layers.length, colors.size);
  for (const l of layers) {
    assert.equal(l.color, PALETTE[l.key]);
    assert.match(l.d, /^(M\d+ \d+h\d+v1h-\d+z)+$/);
  }
  assert.equal(iconLayers('village'), layers);
  assert.equal(rowLayers(PIXEL_ICONS.village), layers);
  assert.equal(rowLayers(LAYER_PIXEL_ICONS.slime_chunks).length, new Set(LAYER_PIXEL_ICONS.slime_chunks.join('').replaceAll('.', '')).size);
});
