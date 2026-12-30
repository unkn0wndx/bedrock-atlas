import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BIOME_COLORS } from './biome-colors.mjs';
import { MAP_BG, buildPalette, paintIds, softenColor } from './palette.mjs';

function hslSaturation(r, g, b) {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const l = (max + min) / 2;
  if (max === min) return 0;
  return (max - min) / (1 - Math.abs(2 * l - 1));
}

test('un gris solo se mezcla un 20 % con el fondo', () => {
  const [r, g, b] = softenColor(128, 128, 128);
  assert.deepEqual([r, g, b], [105, 106, 106]);
});

test('desatura ×0.78 y luego mezcla 20 % hacia #0E1311', () => {
  // Rojo puro: L = 127.5 → 127.5 ± 127.5·0.78 → ·0.8 + fondo·0.2
  assert.deepEqual(softenColor(255, 0, 0), [184, 26, 26]);
  const before = hslSaturation(30, 160, 60);
  const after = hslSaturation(...softenColor(30, 160, 60));
  assert.ok(after < before, `la saturación debe bajar: ${before} → ${after}`);
});

test('el negro queda cerca del fondo y el blanco se oscurece un poco', () => {
  const black = softenColor(0, 0, 0);
  assert.deepEqual(black, MAP_BG.map((c) => Math.round(c * 0.2)));
  const white = softenColor(255, 255, 255);
  assert.ok(white.every((c) => c < 255 && c > 200));
});

test('la paleta tiene 256 colores opacos', () => {
  const colors = new Uint8Array(768);
  colors.set([255, 0, 0], 3 * 7);
  const pal = buildPalette(colors, () => null);
  assert.equal(pal.length, 1024);
  assert.deepEqual([...pal.slice(28, 32)], [...softenColor(255, 0, 0), 255]);
  for (let i = 3; i < 1024; i += 4) assert.equal(pal[i], 255);
});

test('un bioma con color propio lo lleva sin suavizar', () => {
  const colors = new Uint8Array(768).fill(200);
  const pal = buildPalette(colors, (id) => (id === 7 ? 'cherry_grove' : id === 8 ? 'plains' : null));
  const hex = (id) => `#${[...pal.slice(id * 4, id * 4 + 3)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  assert.equal(hex(7), BIOME_COLORS.cherry_grove);
  assert.equal(pal[7 * 4 + 3], 255);
  assert.equal(hex(8), hex(9), 'los demás salen del motor');
});

test('paintIds pinta con la paleta y deja el fondo para ids fuera de rango', () => {
  const pal = buildPalette(new Uint8Array(768).fill(200), () => null);
  const out = paintIds(Int32Array.from([1, -1, 300]), pal);
  assert.ok(out instanceof Uint8ClampedArray);
  assert.deepEqual([...out.slice(0, 4)], [...pal.slice(4, 8)]);
  assert.deepEqual([...out.slice(4, 8)], [...MAP_BG, 255]);
  assert.deepEqual([...out.slice(8, 12)], [...MAP_BG, 255]);
});
