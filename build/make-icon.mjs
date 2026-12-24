// Dibuja el ícono de la app: el bloque con el mapa encima (LOGO en ui/src/map/ui-icons.mjs, el mismo
// de la barra lateral) sobre un cuadro del color de fondo de la app (#0E1311), con las esquinas en
// escalones de pixeles.
//
// Uso: npm run icon
// Escribe:
// - build/icon.png (256 px) y build/icon.ico (16 a 256 px), que usa electron-builder para el .exe, el
//   instalador y los accesos directos.
// - Los de la versión web en app/web/public/icons/ (cuadrados completos: cada sistema les recorta las
//   esquinas).
// - Los de Android en app/android/app/src/main/res/drawable/: el dibujo del ícono y de la pantalla de
//   inicio, y el de un solo color para los íconos temáticos.
//
// No usa dependencias. En casi todos los tamaños cada cuadrito del dibujo mide un número entero de
// pixeles; en los demás se promedia.

import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { gridOf, gridRuns } from '../ui/src/map/pixel-art.mjs';
import { LOGO } from '../ui/src/map/ui-icons.mjs';

const OUT_DIR = fileURLToPath(new URL('.', import.meta.url));

// Fondo y borde: los de ui/src/styles/tokens.css, un poco más claro arriba.
const BG_TOP = [0x16, 0x20, 0x1b];
const BG_BOTTOM = [0x10, 0x16, 0x13];
const BORDER = [0x2e, 0x3a, 0x34]; // --line-strong

const LOGO_GRID = gridOf(LOGO);
/** El dibujo deja libres dos cuadritos por lado: el bloque mide 28. */
const MARGIN = 2;
const BLOCK = LOGO_GRID.length - MARGIN * 2;

/** Cuánto mide el bloque en cada tamaño del .ico. En los chicos llena casi todo el cuadro. */
const ICO_SIZES = new Map([[16, 14], [20, 18], [24, 22], [32, 28], [40, 35], [48, 42], [64, 56], [128, 84], [256, 168]]);

/** Lo que falta en cada fila de una esquina, en escalones. */
const CORNER = [5, 3, 2, 1, 1];

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const LOGO_RGB = LOGO_GRID.map((row) => row.map((c) => c && rgb(c)));

/** Color y opacidad promedio del dibujo en un cuadro, en cuadritos (con decimales). */
function sampleLogo(x0, y0, x1, y1) {
  let r = 0;
  let g = 0;
  let b = 0;
  let covered = 0;
  for (let y = Math.floor(y0); y < y1; y++) {
    for (let x = Math.floor(x0); x < x1; x++) {
      const c = LOGO_RGB[y]?.[x];
      if (!c) continue;
      const area = (Math.min(x + 1, x1) - Math.max(x, x0)) * (Math.min(y + 1, y1) - Math.max(y, y0));
      r += c[0] * area;
      g += c[1] * area;
      b += c[2] * area;
      covered += area;
    }
  }
  return covered > 0 ? { color: [r / covered, g / covered, b / covered], alpha: covered / ((x1 - x0) * (y1 - y0)) } : null;
}

/**
 * Dibuja el ícono a `size` píxeles. Devuelve RGBA sin premultiplicar.
 * full: el fondo llega hasta los bordes, sin esquinas ni transparencia.
 * @param {number} size
 * @param {{ block: number, full?: boolean }} opts  block: lo que mide el bloque, en pixeles
 */
export function renderIcon(size, { block, full = false }) {
  const step = Math.max(1, Math.round(size / 44)); // lo que mide un escalón de la esquina
  const inside = (x, y, inset) => {
    const dx = Math.floor(Math.min(x, size - 1 - x) / step) - inset;
    const dy = Math.floor(Math.min(y, size - 1 - y) / step) - inset;
    return dy >= 0 && dx >= (size < 32 ? 1 - Math.min(1, dy) : (CORNER[dy] ?? 0));
  };
  const cell = block / BLOCK;
  const from = Math.round((size - block) / 2);
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!full && !inside(x, y, 0)) continue;
      let color = !full && size >= 32 && !inside(x, y, 1) ? BORDER : y < size / 2 ? BG_TOP : BG_BOTTOM;
      const u = (x - from) / cell + MARGIN;
      const v = (y - from) / cell + MARGIN;
      const logo = sampleLogo(u, v, u + 1 / cell, v + 1 / cell);
      if (logo) color = color.map((c, i) => c + (logo.color[i] - c) * logo.alpha);
      out.set([...color.map(Math.round), 255], (y * size + x) * 4);
    }
  }
  return out;
}

// ---------- Android ----------

/** Lado del dibujo de un ícono adaptable y lo que mide cada cuadrito: el bloque cabe en el círculo de 66. */
const ANDROID_SIDE = 108;
const ANDROID_CELL = 2;

/** Un vector de Android con un trazo por color. */
function androidVector(comment, paths) {
  const shift = (ANDROID_SIDE - LOGO_GRID.length * ANDROID_CELL) / 2;
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- ${comment} Lo escribe build/make-icon.mjs (npm run icon). -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="${ANDROID_SIDE}dp"
    android:height="${ANDROID_SIDE}dp"
    android:viewportWidth="${ANDROID_SIDE}"
    android:viewportHeight="${ANDROID_SIDE}">
    <group
        android:scaleX="${ANDROID_CELL}"
        android:scaleY="${ANDROID_CELL}"
        android:translateX="${shift}"
        android:translateY="${shift}">
${paths
  .map(
    ({ color, alpha, d }) => `        <path
            android:fillColor="${color}"${alpha === undefined ? '' : `
            android:fillAlpha="${alpha}"`}
            android:pathData="${d}" />`,
  )
  .join('\n')}
    </group>
</vector>
`;
}

const runPath = (runs) => runs.map(({ x, y, w }) => `M${x},${y}h${w}v1h-${w}z`).join('');

/** El bloque a color. Abajo va su silueta: sin ella se verían rayas entre los cuadritos. */
export function androidForeground() {
  const runs = gridRuns(LOGO_GRID);
  const colors = [...new Set(runs.map((r) => r.color))];
  const silhouette = gridRuns(LOGO_GRID.map((row) => row.map((c) => c && LOGO.colors.g)));
  return androidVector('El bloque de la marca (LOGO en ui/src/map/ui-icons.mjs).', [
    { color: LOGO.colors.g, d: runPath(silhouette) },
    ...colors.filter((c) => c !== LOGO.colors.g).map((color) => ({ color, d: runPath(runs.filter((r) => r.color === color)) })),
  ]);
}

/** El de un solo color: el sistema solo usa la opacidad, así que lo claro va más lleno. */
export function androidMonochrome() {
  const shade = ([r, g, b]) => (r * 0.3 + g * 0.59 + b * 0.11 > 125 ? 1 : r > b * 2 ? 0.45 : 0.7);
  const levels = LOGO_GRID.map((row) => row.map((c) => c && String(shade(rgb(c)))));
  const runs = gridRuns(levels);
  return androidVector(
    'El bloque de la marca en un solo color, para los íconos temáticos.',
    ['1', '0.7', '0.45'].map((alpha) => ({ color: '#FFFFFF', alpha, d: runPath(runs.filter((r) => r.color === alpha)) })),
  );
}

// ---------- PNG ----------

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}

export function encodePng(size, rgba) {
  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (stride + 1)] = 0; // sin filtro
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bits por canal
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------- ICO ----------

/** Imagen BMP de 32 bits para dentro del .ico (la forma que entiende cualquier versión de Windows). */
function encodeIcoBitmap(size, rgba) {
  const maskStride = Math.ceil(size / 32) * 4;
  const header = Buffer.alloc(40);
  header.writeUInt32LE(40, 0);
  header.writeInt32LE(size, 4);
  header.writeInt32LE(size * 2, 8); // alto doble: imagen + máscara
  header.writeUInt16LE(1, 12);
  header.writeUInt16LE(32, 14);
  header.writeUInt32LE(size * size * 4 + maskStride * size, 20);
  const pixels = Buffer.alloc(size * size * 4);
  const mask = Buffer.alloc(maskStride * size);
  for (let y = 0; y < size; y++) {
    const row = size - 1 - y; // de abajo hacia arriba
    for (let x = 0; x < size; x++) {
      const src = (y * size + x) * 4;
      const dst = (row * size + x) * 4;
      pixels[dst] = rgba[src + 2];
      pixels[dst + 1] = rgba[src + 1];
      pixels[dst + 2] = rgba[src];
      pixels[dst + 3] = rgba[src + 3];
      if (rgba[src + 3] === 0) mask[row * maskStride + (x >> 3)] |= 0x80 >> (x & 7);
    }
  }
  return Buffer.concat([header, pixels, mask]);
}

export function encodeIco(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2); // ícono
  header.writeUInt16LE(images.length, 4);
  const entries = [];
  const blobs = [];
  let offset = 6 + 16 * images.length;
  for (const { size, data } of images) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry.writeUInt16LE(1, 4); // planos
    entry.writeUInt16LE(32, 6); // bits por píxel
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += data.length;
    entries.push(entry);
    blobs.push(data);
  }
  return Buffer.concat([header, ...entries, ...blobs]);
}

// ---------- salida ----------

const runDirectly = !!process.argv[1] && resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();
if (runDirectly) {
  const images = [...ICO_SIZES].map(([size, block]) => {
    const rgba = renderIcon(size, { block });
    // 256 va como PNG (así lo pide Windows); los demás como BMP.
    return { size, rgba, data: size >= 256 ? encodePng(size, rgba) : encodeIcoBitmap(size, rgba) };
  });
  const big = images.find((x) => x.size === 256);
  writeFileSync(new URL('icon.png', import.meta.url), encodePng(256, big.rgba));
  writeFileSync(new URL('icon.ico', import.meta.url), encodeIco(images));
  const web = new URL('../app/web/public/icons/', import.meta.url);
  mkdirSync(web, { recursive: true });
  // En el "maskable", Android puede recortar un círculo del 80 %: el bloque va más chico para que quepa.
  for (const [name, size, options] of [
    ['apple-touch-icon', 180, { block: 112, full: true }],
    ['icon-192', 192, { block: 140 }],
    ['icon-512', 512, { block: 336 }],
    ['maskable-512', 512, { block: 280, full: true }],
  ]) {
    writeFileSync(new URL(`${name}.png`, web), encodePng(size, renderIcon(size, options)));
  }
  const android = new URL('../app/android/app/src/main/res/drawable/', import.meta.url);
  writeFileSync(new URL('ic_launcher_foreground_atlas.xml', android), androidForeground());
  writeFileSync(new URL('ic_launcher_monochrome_atlas.xml', android), androidMonochrome());
  console.log(`Listo: ${OUT_DIR}icon.png y icon.ico (${[...ICO_SIZES.keys()].join(', ')} px), app/web/public/icons/ y los de Android`);
}
