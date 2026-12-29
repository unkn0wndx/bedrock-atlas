import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadEngine } from '../../../engine/index.mjs';
import { STRUCTURE_TYPES } from './structure-types.mjs';
import { checkDrawing } from './drawing.test-helper.mjs';
import { DUNGEON_PIXEL_ICONS, GENERIC_PIXEL_ICON, LAYER_PIXEL_ICONS, PALETTE, PIXEL_ICONS, structureArt } from './pixel-icons.mjs';

const engine = await loadEngine();
const allIcons = { ...PIXEL_ICONS, ...DUNGEON_PIXEL_ICONS, ...LAYER_PIXEL_ICONS, genérico: GENERIC_PIXEL_ICON };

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

test('cada ícono está bien dibujado', () => {
  for (const [type, drawing] of Object.entries(allIcons)) checkDrawing(drawing, type);
});

test('no hay dos estructuras con el mismo dibujo: así se distinguen en el mapa', () => {
  const seen = new Map();
  for (const [type, drawing] of Object.entries(allIcons)) {
    const key = JSON.stringify(drawing);
    // Un portal en ruinas es el mismo en la superficie y en el Nether, y nunca salen juntos.
    const twin = seen.get(key);
    assert.ok(!twin || [type, twin].every((name) => name.startsWith('ruined_portal')), `"${type}" es igual a "${twin}"`);
    seen.set(key, type);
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
  assert.equal(structureArt('cueva_de_hielo'), GENERIC_PIXEL_ICON);
  assert.equal(structureArt('constructor'), GENERIC_PIXEL_ICON, 'no confunde propiedades de Object');
  assert.equal(structureArt('village'), PIXEL_ICONS.village);
});
