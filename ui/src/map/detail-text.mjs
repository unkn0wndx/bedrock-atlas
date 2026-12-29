// Dónde queda lo elegido, en palabras: lo dicen el panel del detalle, la manija del panel en una ventana chica y
// las listas. Funciones puras (detail-text.test.mjs).

import { MARKER_ICONS } from './marker-icons.mjs';
import { CATEGORY_STYLE, MARKER_COLORS, isKnownColor, markerIconId } from './marker-style.mjs';
import { MARKER_CATEGORY_LABELS, statusLabel } from './structure-types.mjs';
import { distance } from './view.mjs';
import { sizeText } from './zone-tool.mjs';
import { currentLocale, formatNumber, t, tn } from '../../../core/i18n/index.mjs';

const NBSP = '\u00a0';

/** "X 136" sin que el número quede solo en otra línea. */
export const axis = (name, v) => `${name}${NBSP}${v}`;

/** "a 1,240 bloques" sin que el número quede solo. */
export const blocksText = (n) => tn(n, 'a {n} bloque', 'a {n} bloques', { n: formatNumber(n) }).replaceAll(' ', NBSP);

/**
 * "a 1,240 bloques del spawn": el número no queda solo en otro renglón. Null si no se sabe dónde es.
 * @param {number} x
 * @param {number} z
 * @param {{ x: number, z: number, dim?: string }|null} spawn
 */
export function spawnDistanceText(x, z, spawn) {
  if (!spawn) return null;
  const blocks = distance(x, z, spawn.x, spawn.z);
  const values = { n: formatNumber(blocks) };
  const text =
    spawn.dim === 'end'
      ? tn(blocks, 'a {n} bloque del centro del End', 'a {n} bloques del centro del End', values)
      : tn(blocks, 'a {n} bloque del spawn', 'a {n} bloques del spawn', values);
  return text.replace(/ (?=\d)|(?<=\d) /g, NBSP);
}

/**
 * "Predicha en X 136 · Z -264 · a 1,240 bloques del spawn".
 * @param {{ x: number, z: number, moved?: boolean, added?: boolean }} item
 * @param {Parameters<typeof spawnDistanceText>[2]} spawn
 */
export function structurePlaceText(item, spawn) {
  const place = { x: axis('X', item.x), z: axis('Z', item.z) };
  const text = item.added ? t('Agregada por ti en {x} · {z}', place) : item.moved ? t('Está en {x} · {z}', place) : t('Predicha en {x} · {z}', place);
  return [text, spawnDistanceText(item.x, item.z, spawn)].filter(Boolean).join(' · ');
}

/** "Encontrada", o "Encontrada · Movida" si está en otro lugar. @param {{ status: string, orphan?: boolean, moved?: boolean }} item */
export const stateText = (item) => [item.orphan ? t('Huérfana') : statusLabel(item.status), item.moved && t('Movida')].filter(Boolean).join(' · ');

/** "Mi marcador", o "Mi zona · Radio 64". */
export const markerKindText = (marker) => (marker.area ? `${t('Mi zona')} · ${sizeText(marker)}` : t('Mi marcador'));

/**
 * "Mi marcador · Base · X 120 · Y 64 · Z -120 · a 160 bloques del spawn". Una zona dice lo que mide: "Mi zona ·
 * 48 × 32 · Base · …".
 * @param {{ category: string, x: number, y: number|null, z: number, area?: object|null }} marker
 * @param {Parameters<typeof spawnDistanceText>[2]} spawn
 */
export function markerPlaceText(marker, spawn) {
  return [
    markerKindText(marker),
    MARKER_CATEGORY_LABELS()[marker.category] ?? marker.category,
    axis('X', marker.x),
    marker.y == null ? null : axis('Y', marker.y),
    axis('Z', marker.z),
    spawnDistanceText(marker.x, marker.z, spawn),
  ]
    .filter(Boolean)
    .join(' · ');
}

/**
 * Lo que lleva una herramienta (summary de tool-views.mjs), debajo de su nombre: "Medir: toca el mapa para
 * empezar" queda en "Toca el mapa para empezar". Null si no dice más que el nombre.
 * @param {string} summary
 * @param {string} label  el nombre de la herramienta
 */
export function toolNoteText(summary, label) {
  if (summary === label) return null;
  const locale = currentLocale();
  // En francés va un espacio antes de los dos puntos.
  const [, name, rest] = /^(.+?)\s?: (.+)$/u.exec(summary) ?? [];
  if (!name || !label.toLocaleLowerCase(locale).includes(name.toLocaleLowerCase(locale))) return summary;
  return rest[0].toLocaleUpperCase(locale) + rest.slice(1);
}

/**
 * "Ámbar · Cofre": el color y el ícono con que se dibuja, también cuando salen de la categoría.
 * @param {{ category: string, color?: string|null, icon?: string|null }} marker
 */
export function markerLookText({ category, color, icon }) {
  const id = isKnownColor(color) ? color : (CATEGORY_STYLE[category] ?? CATEGORY_STYLE.other).color;
  const known = MARKER_COLORS().find((c) => c.id === id);
  return `${known?.label ?? id} · ${MARKER_ICONS()[markerIconId(icon, category)].label}`;
}
