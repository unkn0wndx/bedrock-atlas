// Dibuja el ícono de la app: el cubo verde de la marca (barra lateral, docs/design/canvas/)
// sobre un cuadro redondeado del color de fondo de la app (#0E1311).
//
// Uso: npm run icon
// Escribe build/icon.png (256 px) y build/icon.ico (16 a 256 px), que usa electron-builder
// para el .exe, el instalador y los accesos directos, y los de la versión web en
// app/web/public/icons/ (cuadrados completos: cada sistema les recorta las esquinas).
//
// No usa dependencias: cada tamaño se dibuja aparte con funciones de distancia (así los
// tamaños chicos salen nítidos y con el trazo más grueso, en vez de achicar el de 256).

import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const OUT_DIR = fileURLToPath(new URL('.', import.meta.url));
const ICO_SIZES = [16, 20, 24, 32, 40, 48, 64, 128, 256];

// Colores de ui/src/styles/tokens.css
const BG_TOP = [0x13, 0x1a, 0x17]; // un poco más claro arriba; el promedio queda en --bg (#0E1311)
const BG_BOTTOM = [0x0b, 0x10, 0x0e];
const BORDER = [0x2e, 0x3a, 0x34]; // --line-strong
const ACCENT = [0x57, 0xd3, 0x8c]; // --accent

// El logo en su cuadro de 24 × 24 (Icon.jsx: 'M12 2l9 5v10l-9 5-9-5V7z', 'M3 7l9 5 9-5M12 12v10').
const TOP = [12, 2];
const RIGHT_TOP = [21, 7];
const RIGHT_BOTTOM = [21, 17];
const BOTTOM = [12, 22];
const LEFT_BOTTOM = [3, 17];
const LEFT_TOP = [3, 7];
const CENTER = [12, 12];
const OUTLINE = [TOP, RIGHT_TOP, RIGHT_BOTTOM, BOTTOM, LEFT_BOTTOM, LEFT_TOP];
const SEGMENTS = [
  ...OUTLINE.map((p, i) => [p, OUTLINE[(i + 1) % OUTLINE.length]]),
  [LEFT_TOP, CENTER],
  [CENTER, RIGHT_TOP],
  [CENTER, BOTTOM],
];
// Caras con un tinte verde muy suave, para que se lea como cubo también en tamaños chicos.
const FACES = [
  { points: [TOP, RIGHT_TOP, CENTER, LEFT_TOP], alpha: 0.2 },
  { points: [LEFT_TOP, CENTER, BOTTOM, LEFT_BOTTOM], alpha: 0.08 },
];

const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
/** Cobertura de un píxel a partir de la distancia con signo al borde (negativa = adentro). */
const coverage = (d) => clamp01(0.5 - d);

function distanceToSegment(px, py, [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = clamp01(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function roundedRectDistance(px, py, cx, cy, half, radius) {
  const qx = Math.abs(px - cx) - half + radius;
  const qy = Math.abs(py - cy) - half + radius;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
}

/** Distancia con signo a un polígono convexo (negativa adentro). */
function convexPolygonDistance(px, py, points) {
  let min = Infinity;
  let inside = true;
  let sign = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    min = Math.min(min, distanceToSegment(px, py, a, b));
    const cross = (b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0]);
    if (cross !== 0) {
      const s = Math.sign(cross);
      if (sign === 0) sign = s;
      else if (s !== sign) inside = false;
    }
  }
  return inside ? -min : min;
}

/**
 * Dibuja el ícono a `size` píxeles. Devuelve RGBA sin premultiplicar.
 * full: el fondo llega hasta los bordes, sin esquinas redondas ni transparencia, y el cubo mide `cube`
 * veces el ícono.
 */
export function renderIcon(size, { full = false, cube = 0.62 } = {}) {
  // 0 en 16 px, 1 en 256 px: los tamaños chicos llevan menos margen y trazo más grueso.
  const t = clamp01((Math.log2(size) - 4) / 4);
  const margin = full ? 0 : size * lerp(0, 0.04, t);
  const half = size / 2 - margin;
  const radius = full ? 0 : size * lerp(0.19, 0.22, t);
  const border = !full && size >= 32 ? Math.max(1, size / 128) : 0;
  const strokeUnits = lerp(2.2, 1.8, t);
  const cubeHeight = size * lerp(0.8, cube, t);
  let scale = cubeHeight / (20 + strokeUnits); // píxeles por unidad del logo
  let strokePx = strokeUnits * scale;
  let cx = size / 2;
  if (size <= 48) {
    // En tamaños chicos, las tres líneas verticales caen justo sobre la cuadrícula de píxeles:
    // medio cubo (9 unidades) mide un número entero de píxeles y el trazo también.
    scale = Math.max(1, Math.round(9 * scale)) / 9;
    strokePx = Math.max(1, Math.round(strokePx));
    cx = strokePx % 2 ? Math.floor(size / 2) + 0.5 : Math.round(size / 2);
  }
  const strokeHalf = strokePx / 2;
  const cy = size / 2;
  const toPx = ([x, y]) => [cx + (x - 12) * scale, cy + (y - 12) * scale];
  const segments = SEGMENTS.map(([a, b]) => [toPx(a), toPx(b)]);
  const faces = FACES.map((f) => ({ points: f.points.map(toPx), alpha: f.alpha * lerp(0.6, 1, t) }));
  const c = size / 2;

  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      // Color premultiplicado
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      const over = (color, alpha) => {
        if (alpha <= 0) return;
        r = color[0] * alpha + r * (1 - alpha);
        g = color[1] * alpha + g * (1 - alpha);
        b = color[2] * alpha + b * (1 - alpha);
        a = alpha + a * (1 - alpha);
      };

      const tileDist = roundedRectDistance(px, py, c, c, half, radius);
      const tile = full ? 1 : coverage(tileDist);
      if (tile > 0) {
        const v = clamp01((py - margin) / (2 * half));
        over(BG_TOP.map((ch, i) => lerp(ch, BG_BOTTOM[i], v)), tile);
        if (border > 0) over(BORDER, tile - coverage(tileDist + border));
        for (const face of faces) over(ACCENT, face.alpha * coverage(convexPolygonDistance(px, py, face.points)) * tile);
        let d = Infinity;
        for (const [p0, p1] of segments) d = Math.min(d, distanceToSegment(px, py, p0, p1));
        over(ACCENT, coverage(d - strokeHalf) * tile);
      }

      const i = (y * size + x) * 4;
      out[i] = a > 0 ? Math.round(r / a) : 0;
      out[i + 1] = a > 0 ? Math.round(g / a) : 0;
      out[i + 2] = a > 0 ? Math.round(b / a) : 0;
      out[i + 3] = Math.round(a * 255);
    }
  }
  return out;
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
  const images = ICO_SIZES.map((size) => {
    const rgba = renderIcon(size);
    // 256 va como PNG (así lo pide Windows); los demás como BMP.
    return { size, rgba, data: size >= 256 ? encodePng(size, rgba) : encodeIcoBitmap(size, rgba) };
  });
  const big = images.find((x) => x.size === 256);
  writeFileSync(new URL('icon.png', import.meta.url), encodePng(256, big.rgba));
  writeFileSync(new URL('icon.ico', import.meta.url), encodeIco(images));
  const web = new URL('../app/web/public/icons/', import.meta.url);
  mkdirSync(web, { recursive: true });
  // En el "maskable", Android puede recortar un círculo del 80 %: el cubo va más chico para que quepa.
  for (const [name, size, options] of [
    ['apple-touch-icon', 180, { full: true }],
    ['icon-192', 192, {}],
    ['icon-512', 512, {}],
    ['maskable-512', 512, { full: true, cube: 0.5 }],
  ]) {
    writeFileSync(new URL(`${name}.png`, web), encodePng(size, renderIcon(size, options)));
  }
  console.log(`Listo: ${OUT_DIR}icon.png y icon.ico (${ICO_SIZES.join(', ')} px)`);
}
