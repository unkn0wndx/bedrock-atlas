import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadEngine } from '../../../engine/index.mjs';
import { STRUCTURE_TYPES } from './structure-types.mjs';
import {
  FIGURES,
  FIGURE_GRID,
  GENERIC_FIGURE,
  GENERIC_PIXEL_ICON,
  ICON_GRID,
  LAYER_PIXEL_ICONS,
  PALETTE,
  PIXEL_ICONS,
  figureFor,
  iconRuns,
  plateIcon,
  rowLayers,
} from './pixel-icons.mjs';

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
  assert.equal(figureFor('cueva_de_hielo'), GENERIC_FIGURE);
  assert.equal(figureFor('village'), FIGURES.village);
});

test('cada figura es de 14×14 y su placa es de un color que no repite ninguna otra', () => {
  const plates = new Map();
  for (const [type, { plate, rows }] of Object.entries({ ...FIGURES, genérico: GENERIC_FIGURE })) {
    assert.equal(rows.length, FIGURE_GRID, `"${type}" debe tener ${FIGURE_GRID} filas`);
    for (const row of rows) assert.equal(row.length, FIGURE_GRID, `"${type}": "${row}"`);
    assert.match(plate, /^#[0-9A-F]{6}$/i, `placa de "${type}"`);
    assert.ok(!plates.has(plate), `"${type}" y "${plates.get(plate)}" tienen la misma placa`);
    plates.set(plate, type);
  }
});

test('el contorno rodea la figura sin taparla y no se sale de la cuadrícula', () => {
  for (const [type, { rows }] of Object.entries(FIGURES)) {
    const icon = PIXEL_ICONS[type];
    rows.forEach((row, y) => {
      [...row].forEach((ch, x) => {
        if (ch === '.') return;
        assert.equal(icon[y + 1][x + 1], ch, `"${type}": el contorno tapa ${x},${y}`);
        for (const [i, j] of [[0, 1], [2, 1], [1, 0], [1, 2]]) assert.notEqual(icon[y + j][x + i], '.', `"${type}": falta contorno junto a ${x},${y}`);
      });
    });
  }
});

test('la placa lleva el mismo dibujo que el ícono suelto y se guarda para la siguiente vez', () => {
  for (const type of Object.keys(FIGURES)) {
    const { plate, shade, figure } = plateIcon(type);
    assert.equal(plate, FIGURES[type].plate);
    const both = figure.map((row, y) => [...row].map((ch, x) => (ch === '.' ? shade[y][x] : ch)).join(''));
    assert.deepEqual(both, PIXEL_ICONS[type], type);
    assert.equal(rowLayers(shade).length, 1, `"${type}": el contorno es de un solo color`);
  }
  assert.equal(plateIcon('village'), plateIcon('village'));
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

test('rowLayers da un trazo por color y lo guarda para la siguiente vez', () => {
  const layers = rowLayers(PIXEL_ICONS.village);
  const colors = new Set(PIXEL_ICONS.village.join('').replaceAll('.', ''));
  assert.equal(layers.length, colors.size);
  for (const l of layers) {
    assert.equal(l.color, PALETTE[l.key]);
    assert.match(l.d, /^(M\d+ \d+h\d+v1h-\d+z)+$/);
  }
  assert.equal(rowLayers(PIXEL_ICONS.village), layers);
  assert.equal(rowLayers(LAYER_PIXEL_ICONS.slime_chunks).length, new Set(LAYER_PIXEL_ICONS.slime_chunks.join('').replaceAll('.', '')).size);
});
