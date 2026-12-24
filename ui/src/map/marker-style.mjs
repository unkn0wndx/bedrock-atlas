// Color e ícono de cada marcador. Funciones puras (marker-style.test.mjs).
//
// Qué se guarda (columnas `color` e `icon` del marcador, texto de hasta 32 letras):
// - color: la llave de un color de MARKER_COLORS ("blue"). También se acepta un color
//   hexadecimal ("#57D38C") por si llega de otro lado.
// - icon: la llave de un ícono de marker-icons.mjs ("chest").
// - null en cualquiera de los dos es "Automático": lo que toca por la categoría.
//
// Una llave que esta versión no conoce (la guardó una versión más nueva, o llegó al
// sincronizar) se dibuja como "Automático", pero no se borra: el valor se conserva tal
// cual en la base, al exportar y al sincronizar. Solo cambia si el usuario elige otro.

import { isMarkerIcon } from './marker-icons.mjs';
import { perLanguage, t } from '../../../core/i18n/index.mjs';

/**
 * Colores para elegir. Medios y saturados: se leen sobre los biomas, sobre el tema
 * oscuro y el claro, y siempre con el contorno oscuro del pin. La llave no cambia nunca.
 */
export const MARKER_COLORS = perLanguage(() => Object.freeze([
  { id: 'amber', label: t('Ámbar'), hex: '#F4B740' },
  { id: 'orange', label: t('Naranja'), hex: '#F28C38' },
  { id: 'red', label: t('Rojo'), hex: '#EF5350' },
  { id: 'pink', label: t('Rosa'), hex: '#F06EAA' },
  { id: 'purple', label: t('Morado'), hex: '#B27CF0' },
  { id: 'indigo', label: t('Índigo'), hex: '#7D8CF5' },
  { id: 'blue', label: t('Azul'), hex: '#4A9FF5' },
  { id: 'cyan', label: t('Cian'), hex: '#2FC7CF' },
  { id: 'green', label: t('Verde'), hex: '#4CC77F' },
  { id: 'lime', label: t('Lima'), hex: '#A5D43F' },
  { id: 'brown', label: t('Café'), hex: '#B9875A' },
  { id: 'white', label: t('Blanco'), hex: '#EEF1EF' },
]));

const COLOR_BY_ID = perLanguage(() => new Map(MARKER_COLORS().map((c) => [c.id, c])));
const HEX_RE = /^#[0-9a-f]{6}$/i;

/** Lo que usa un marcador en "Automático", por categoría (MARKER_CATEGORIES del contrato). */
export const CATEGORY_STYLE = Object.freeze({
  base: { color: 'amber', icon: 'house' },
  storage: { color: 'amber', icon: 'chest' },
  portal: { color: 'amber', icon: 'portal' },
  farm: { color: 'amber', icon: 'wheat' },
  other: { color: 'amber', icon: 'flag' },
});

function categoryStyle(category) {
  return CATEGORY_STYLE[category] ?? CATEGORY_STYLE.other;
}

/** true si es un color que esta versión sabe dibujar (llave de la paleta o hexadecimal). */
export function isKnownColor(value) {
  return typeof value === 'string' && (COLOR_BY_ID().has(value) || HEX_RE.test(value));
}

export function isKnownIcon(value) {
  return isMarkerIcon(value);
}

/**
 * Hexadecimal del color. Lo desconocido o vacío cae en el de la categoría.
 * @param {string|null|undefined} color
 * @param {string} [category]
 */
export function markerColorHex(color, category) {
  if (typeof color === 'string') {
    const known = COLOR_BY_ID().get(color);
    if (known) return known.hex;
    if (HEX_RE.test(color)) return color.toUpperCase();
  }
  return COLOR_BY_ID().get(categoryStyle(category).color).hex;
}

/** Llave del ícono. Lo desconocido o vacío cae en el de la categoría. */
export function markerIconId(icon, category) {
  return isMarkerIcon(icon) ? icon : categoryStyle(category).icon;
}

/** Luminancia relativa (0 negro, 1 blanco) de un "#RRGGBB". */
export function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  const lin = (v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}

/** Mezcla `hex` con `base` (0..1 de `hex`), como color-mix() de CSS. */
export function mixHex(hex, base, amount) {
  const a = parseInt(hex.slice(1), 16);
  const b = parseInt(base.slice(1), 16);
  const ch = (shift) => Math.round(((a >> shift) & 255) * amount + ((b >> shift) & 255) * (1 - amount));
  return `#${[ch(16), ch(8), ch(0)].map((v) => v.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

/** Fondo oscuro de la cara del pin, donde va el ícono. */
const FACE_BASE = '#0B0F0D';

/**
 * Cómo se dibuja un marcador.
 * @param {{ category?: string, color?: string|null, icon?: string|null }} marker
 * @returns {{ color: string, face: string, icon: string, autoColor: boolean, autoIcon: boolean }}
 *   color: hexadecimal del cuerpo del pin; face: fondo del ícono; icon: llave del ícono;
 *   autoColor/autoIcon: true si se usa el de la categoría.
 */
export function markerStyle(marker) {
  const color = markerColorHex(marker?.color, marker?.category);
  return {
    color,
    face: mixHex(color, FACE_BASE, 0.22),
    icon: markerIconId(marker?.icon, marker?.category),
    autoColor: !isKnownColor(marker?.color),
    autoIcon: !isKnownIcon(marker?.icon),
  };
}

/**
 * Lo que se manda al guardar desde el diálogo: solo lo que el usuario cambió. Así un
 * color o ícono de una versión más nueva no se pierde al editar otra cosa.
 * @param {{ color?: string|null, icon?: string|null }} initial  lo que tenía el marcador
 * @param {{ color: string|null, icon: string|null }} chosen     lo elegido (null = Automático)
 * @param {boolean} creating  al crear se manda todo
 * @returns {{ color?: string|null, icon?: string|null }}
 */
export function stylePatch(initial, chosen, creating) {
  const shown = initialChoice(initial);
  const out = {};
  for (const key of ['color', 'icon']) {
    if (creating || chosen[key] !== shown[key]) out[key] = chosen[key];
  }
  return out;
}

/**
 * Lo que el diálogo muestra elegido al abrirse: lo desconocido se ve como Automático.
 * @param {{ color?: string|null, icon?: string|null }} marker
 * @returns {{ color: string|null, icon: string|null }}
 */
export function initialChoice(marker) {
  return {
    color: isKnownColor(marker?.color) ? marker.color : null,
    icon: isKnownIcon(marker?.icon) ? marker.icon : null,
  };
}

/** Nombre del color para leer en voz alta o en un título. */
export function colorLabel(color) {
  return COLOR_BY_ID().get(color)?.label ?? (HEX_RE.test(color ?? '') ? t('Personalizado') : t('Automático'));
}


/** Pin del mapa en una caja de 30×38: gota con la punta (15, 37) en el bloque y la cara del ícono. */
export const PIN_BOX = Object.freeze({ width: 30, height: 38, tipX: 15, tipY: 37, faceX: 15, faceY: 14, faceR: 10.25, iconX: 7, iconY: 6 });
export const PIN_PATH = 'M15 37C15 37 2 24.6 2 14A13 13 0 0 1 28 14C28 24.6 15 37 15 37Z';
/** Contorno oscuro de todos los pines: separa cualquier color de los biomas claros y oscuros. */
export const PIN_OUTLINE = '#0B0F0D';

/** Esquina del ícono en un pin inclinado `tilt` grados sobre su punta: la cara gira, el ícono no. */
export function tiltedIcon(tilt = 0) {
  const b = PIN_BOX;
  const a = (tilt * Math.PI) / 180;
  const r = b.tipY - b.faceY;
  return {
    x: b.iconX + Math.round(Math.sin(a) * r),
    y: b.iconY + Math.round(r - Math.cos(a) * r),
  };
}
