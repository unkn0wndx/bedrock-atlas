// Los íconos de la app por su nombre: los de las estructuras, las capas, las herramientas y los
// botones. Los dibujos están en pixel-icons.mjs, marker-icons.mjs y ui-icons.mjs.
// Siempre decorativos: el texto o el aria-label del botón dice qué hacen.

import { MARKER_ICONS } from './marker-icons.mjs';
import { markerPinGrid } from './marker-pin.mjs';
import { LAYER_PIXEL_ICONS, structureArt } from './pixel-icons.mjs';
import { GridImage, PixelGlyph, PixelImage } from './PixelImage.jsx';
import { GLYPHS, LOGO, UI_ICONS } from './ui-icons.mjs';

/** El ícono de un tipo de estructura, el mismo que en el mapa. */
export function StructureIcon({ type, size = 16, className }) {
  return <PixelImage drawing={structureArt(type)} size={size} className={`structure-icon ${className ?? ''}`.trim()} />;
}

/** Un dibujo suelto: un `Art` o 16 filas de letras de PALETTE. */
export function PixelIcon({ rows, size = 16 }) {
  return <PixelImage drawing={rows} size={size} className="structure-icon" />;
}

/** Nombres que usan el dibujo de otro. */
const SAME_AS = { base: 'home', world: 'worlds', arrowRight: 'right', chevronsUpDown: 'up_down' };

/** Los que ya están dibujados como marcador o como capa. */
const ELSEWHERE = {
  logo: () => LOGO,
  skull: () => MARKER_ICONS().skull.art,
  portal: () => MARKER_ICONS().portal.art,
  portals: () => MARKER_ICONS().portal.art,
  slime: () => LAYER_PIXEL_ICONS.slime_chunks,
  structure: () => structureArt('village'),
};

/**
 * Un ícono por su nombre: a color (UI_ICONS) o de un solo color (GLYPHS).
 * @param {{ name: string, size?: number, art?: number, color?: string, className?: string }} props
 *   size: el lugar que ocupa. art: lo que mide uno a color, si no es lo más cercano (16 o 32).
 *   color: solo para los de un solo color; sin él, el del texto.
 */
export function Icon({ name, size = 18, art, color, className }) {
  const id = SAME_AS[name] ?? name;
  const drawing = ELSEWHERE[id]?.() ?? UI_ICONS[id];
  if (drawing) return <PixelImage drawing={drawing} size={size} art={art} className={className} />;
  return GLYPHS[id] ? <PixelGlyph name={id} size={size} color={color} className={className} /> : null;
}

const LAYER_MARKER = { category: 'base' };

/** Un pin como los tuyos: la capa "Mis marcadores". */
export function MarkerShape() {
  return <GridImage grid={markerPinGrid(LAYER_MARKER, { small: true })} size={24} />;
}
