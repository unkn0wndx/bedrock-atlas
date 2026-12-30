import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import { art, artOf, grayGrid, gridOf, gridRuns, gridUrl, halfGrid, over, pngBytes, scaleGrid, shadeHex, tinted } from './pixel-art.mjs';
import { PALETTE, PIXEL_ICONS } from './pixel-icons.mjs';

const A = '#FF0000';
const B = '#00FF00';

test('art: los colores van en orden o por letra', () => {
  assert.deepEqual(gridOf(art('FF0000 00FF00', ['ab', '.a'])), [[A, B], [null, A]]);
  assert.deepEqual(gridOf(art({ x: A }, ['x.'])), [[A, null]]);
  assert.deepEqual(gridOf(artOf([[A, null], [B, A]], 1)), [[A, null], [B, A]], 'una cuadrícula ya hecha también');
  assert.deepEqual(gridOf(tinted(art('FF0000 00FF00', ['ab']), { a: '#0000FF' })), [['#0000FF', B]]);
});

test('over: un dibujo encima de otro, y donde lleva punto se ve el de abajo', () => {
  const rock = art('111111 222222', ['ab', 'ba']);
  assert.deepEqual(gridOf(over(rock, { K: A }, ['K.', '.K'])), [[A, '#222222'], ['#222222', A]]);
  assert.equal(over(rock, { K: A }, ['K.', '.K']).cell, rock.cell);
});

test('las filas con letras de PALETTE salen siempre iguales, con su contorno teñido', () => {
  const rows = Array.from({ length: 16 }, (_, y) => (y === 0 || y === 15 ? 'k'.repeat(16) : `k${'r'.repeat(14)}k`));
  const grid = gridOf(rows, PALETTE);
  assert.deepEqual(gridOf([...rows], PALETTE), grid, 'el grano no cambia entre una vez y otra');
  assert.equal(gridOf(rows, PALETTE), grid, 'se guarda');
  assert.notEqual(grid[0][5], PALETTE.k, 'el contorno toma el color de junto');
  assert.ok(new Set(grid.flat()).size > 5, 'no se ve plano');
});

test('cambiar de tamaño: crece por cuadritos y se reduce a la mitad', () => {
  const grid = [[A, null], [null, B]];
  assert.deepEqual(scaleGrid(grid, 2), [[A, A, null, null], [A, A, null, null], [null, null, B, B], [null, null, B, B]]);
  assert.deepEqual(halfGrid(scaleGrid(grid, 2)), grid);
  assert.equal(scaleGrid(grid, 1), grid);
});

test('en gris no queda color, y lo transparente sigue transparente', () => {
  const [[gray, empty]] = grayGrid([[A, null]]);
  assert.match(gray, /^#(..)\1\1$/);
  assert.equal(empty, null);
  assert.equal(shadeHex('#808080', 0.5), '#404040');
});

test('las corridas cubren exactamente los pixeles pintados', () => {
  for (const [type, drawing] of Object.entries(PIXEL_ICONS)) {
    const grid = gridOf(drawing);
    const painted = grid.map((row) => row.map(() => null));
    for (const { x, y, w, color } of gridRuns(grid)) {
      for (let i = x; i < x + w; i++) {
        assert.equal(painted[y][i], null, `"${type}": el pixel ${i},${y} se pinta dos veces`);
        painted[y][i] = color;
      }
    }
    assert.deepEqual(painted, grid, type);
  }
});

/** Lee de vuelta un PNG con paleta, un byte por pixel y sin filtros. */
function readPng(bytes) {
  const buf = Buffer.from(bytes);
  assert.equal(buf.subarray(1, 4).toString(), 'PNG');
  const parts = {};
  for (let at = 8; at < buf.length; ) {
    const size = buf.readUInt32BE(at);
    parts[buf.subarray(at + 4, at + 8).toString()] = buf.subarray(at + 8, at + 8 + size);
    at += size + 12;
  }
  const width = parts.IHDR.readUInt32BE(0);
  const height = parts.IHDR.readUInt32BE(4);
  const raw = inflateSync(parts.IDAT);
  return Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => {
      const i = raw[y * (width + 1) + 1 + x];
      return i ? `#${parts.PLTE.subarray(i * 3, i * 3 + 3).toString('hex').toUpperCase()}` : null;
    }),
  );
}

test('la imagen PNG tiene los mismos pixeles que el dibujo', () => {
  const grid = gridOf(PIXEL_ICONS.village);
  assert.deepEqual(readPng(pngBytes(grid)), grid.map((row) => row.map((c) => c?.toUpperCase() ?? null)));
  const url = gridUrl(grid);
  assert.match(url, /^data:image\/png;base64,/);
  assert.equal(gridUrl(grid), url);
});

test('un dibujo con demasiados colores avisa en vez de salir mal', () => {
  const grid = [Array.from({ length: 256 }, (_, i) => `#0000${i.toString(16).padStart(2, '0').toUpperCase()}`)];
  assert.throws(() => pngBytes(grid), /caben 255/);
});
