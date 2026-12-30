// Colores de los biomas para el mapa.
//
// Los colores del motor son muy saturados y brillan demasiado sobre la interfaz
// oscura. Se suavizan en un solo lugar (softenColor) como en el diseño:
// primero se baja la saturación a ×0.78 y luego se mezcla un 20 % hacia el fondo.
// Los que no se parecen a lo que se ve en el juego llevan el suyo (biome-colors.mjs).

import { BIOME_COLORS } from './biome-colors.mjs';

/** Fondo de la ventana (--bg en tokens.css). */
export const MAP_BG = Object.freeze([0x0e, 0x13, 0x11]);
export const DESATURATE = 0.78;
export const MIX_TO_BG = 0.2;

const clamp8 = (v) => Math.max(0, Math.min(255, Math.round(v)));

/**
 * Suaviza un color de bioma para el fondo oscuro.
 * 1. Saturación ×0.78 (en HSL: cada canal se acerca a la luminosidad (máx+mín)/2).
 * 2. Mezcla del 20 % hacia #0E1311.
 * @returns {[number, number, number]}
 */
export function softenColor(r, g, b) {
  const l = (Math.max(r, g, b) + Math.min(r, g, b)) / 2;
  const d = (c) => l + (c - l) * DESATURATE;
  const m = (c, bg) => c * (1 - MIX_TO_BG) + bg * MIX_TO_BG;
  return [clamp8(m(d(r), MAP_BG[0])), clamp8(m(d(g), MAP_BG[1])), clamp8(m(d(b), MAP_BG[2]))];
}

const channels = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));

/**
 * Paleta RGBA de 256 entradas a partir de engine.biomeColors (768 bytes RGB).
 * @param {Uint8Array} biomeColors
 * @param {(id: number) => string|null} nameOf  nombre de un bioma por su id, para darle su color de BIOME_COLORS
 * @returns {Uint8Array} 1024 bytes
 */
export function buildPalette(biomeColors, nameOf) {
  const pal = new Uint8Array(256 * 4);
  for (let id = 0; id < 256; id++) {
    const name = nameOf(id);
    const own = name && Object.hasOwn(BIOME_COLORS, name) ? BIOME_COLORS[name] : null;
    pal.set(own ? channels(own) : softenColor(biomeColors[id * 3], biomeColors[id * 3 + 1], biomeColors[id * 3 + 2]), id * 4);
    pal[id * 4 + 3] = 255;
  }
  return pal;
}

/**
 * Pinta ids de bioma con la paleta. Los ids fuera de rango quedan del color del fondo.
 * @param {Int32Array} ids
 * @param {Uint8Array} palette
 * @returns {Uint8ClampedArray} RGBA, lista para ImageData
 */
export function paintIds(ids, palette) {
  const out = new Uint8ClampedArray(ids.length * 4);
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i];
    const o = i * 4;
    if (id >= 0 && id < 256) {
      const p = id * 4;
      out[o] = palette[p];
      out[o + 1] = palette[p + 1];
      out[o + 2] = palette[p + 2];
    } else {
      out[o] = MAP_BG[0];
      out[o + 1] = MAP_BG[1];
      out[o + 2] = MAP_BG[2];
    }
    out[o + 3] = 255;
  }
  return out;
}
