// Íconos de la interfaz: trazos (SVG en línea, sin emoji) para los botones y
// pixel art propio para las estructuras (pixel-icons.mjs).
// Siempre decorativos: el texto o el aria-label del botón dice qué hacen.

import { FIGURE_GRID, ICON_GRID, LAYER_PIXEL_ICONS, SHADE_OPACITY, plateIcon, rowLayers } from './pixel-icons.mjs';

/**
 * Ícono de un tipo de estructura: su figura en pixel art sobre la placa de su color, igual que
 * en el mapa. Nítido en múltiplos de 16 px (16, 32); en otros tamaños los pixeles quedan
 * desparejos. Con `tight` la figura llega a la orilla, sin el margen de la placa: es la cara del
 * pin y se ve nítido en múltiplos de 14 (28).
 */
export function StructureIcon({ type, size = 16, tight = false }) {
  const { plate, shade, figure } = plateIcon(type);
  return (
    <svg
      className="structure-icon"
      width={size}
      height={size}
      viewBox={tight ? `1 1 ${FIGURE_GRID} ${FIGURE_GRID}` : `0 0 ${ICON_GRID} ${ICON_GRID}`}
      shapeRendering="crispEdges"
      style={{ borderRadius: tight ? 5 : Math.round(size * 0.22) }}
      aria-hidden="true"
      focusable="false"
    >
      <path fill={plate} d={`M0 0h${ICON_GRID}v${ICON_GRID}H0z`} />
      {rowLayers(shade).map((l) => (
        <path key="shade" fill={l.color} fillOpacity={SHADE_OPACITY} d={l.d} />
      ))}
      {rowLayers(figure).map((l) => (
        <path key={l.key} fill={l.color} d={l.d} />
      ))}
    </svg>
  );
}

/** Un dibujo de pixel-icons.mjs que no es estructura (por ejemplo, LAYER_PIXEL_ICONS.slime_chunks). */
export function PixelIcon({ rows, size = 16 }) {
  return <PixelSvg layers={rowLayers(rows)} size={size} />;
}

function PixelSvg({ layers, size }) {
  return (
    <svg
      className="structure-icon"
      width={size}
      height={size}
      viewBox={`0 0 ${ICON_GRID} ${ICON_GRID}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      {layers.map((l) => (
        <path key={l.key} fill={l.color} d={l.d} />
      ))}
    </svg>
  );
}

/** Ícono de trazo en una caja de 24×24 (los de ICONS y el trazo de cada tipo en structure-types.mjs). */
export function Glyph({ d, size = 16, strokeWidth = 2 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinejoin="round" strokeLinecap="round" aria-hidden="true" focusable="false">
      <path d={d} />
    </svg>
  );
}

export const ICONS = {
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  lock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4',
  spawn: 'M12 2v4M12 18v4M2 12h4M18 12h4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  target: 'M12 3v4M12 17v4M3 12h4M17 12h4M12 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z',
  // Los ejes X y Z con un punto: ir a unas coordenadas.
  goto: 'M5 3v16h16M5 3L3 5.5M5 3l2 2.5M21 19l-2.5-2M21 19l-2.5 2M14 8a2.2 2.2 0 1 0 0 4.4A2.2 2.2 0 0 0 14 8z',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
  close: 'M6 6l12 12M18 6L6 18',
  back: 'M15 5l-7 7 7 7',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  pin: 'M12 21s-7-6.4-7-11.7a7 7 0 0 1 14 0C19 14.6 12 21 12 21zM12 7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  warning: 'M12 3l10 18H2zM12 10v5M12 18v.5',
  world: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  filter: 'M4 5h16l-6 7.5V18l-4 2v-7.5z',
  grid: 'M4 4h16v16H4zM9.3 4v16M14.7 4v16M4 9.3h16M4 14.7h16',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  next: 'M9 5l7 7-7 7',
  help: 'M8.5 9a3.5 3.5 0 1 1 5.2 3.1c-1.2.7-1.7 1.4-1.7 2.9M12 19v.5',
  // Herramientas del mapa (map-tools.mjs): una lupa, una casa, una flecha de "tú", una regla, el marco de
  // un portal, dos portales unidos y una llave.
  search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.3 15.3L20.5 20.5',
  base: 'M3.5 11.5L12 4l8.5 7.5M6 9.5V20h12V9.5M10 20v-5.5h4V20',
  here: 'M12 3l7.5 17.5L12 16.5l-7.5 4z',
  skull: 'M12 3a8 8 0 0 0-8 8c0 2.8 1.2 4.5 3 5.6V20h10v-3.4c1.8-1.1 3-2.8 3-5.6a8 8 0 0 0-8-8zM9 10.5v2M15 10.5v2M10.5 20v-2.5M13.5 20v-2.5',
  measure: 'M3 16.5L16.5 3l4.5 4.5L7.5 21zM7 12.5l2 2M10 9.5l2 2M13 6.5l2 2',
  portal: 'M6 3h12v18H6zM9.5 6.5h5v11h-5z',
  portals: 'M3 5h6v14H3zM15 5h6v14h-6zM9 12h6',
  tools: 'M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18v3h3l6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z',
};

export function Icon({ name, size = 18, strokeWidth = 2 }) {
  return <Glyph d={ICONS[name]} size={size} strokeWidth={strokeWidth} />;
}

/**
 * Ícono de una herramienta del mapa o de una opción de sus menús (la llave `icon` de
 * map-tools.mjs): un trazo de ICONS o, para los slimes, el slime en pixel art.
 */
export function ToolIcon({ name, size = 18 }) {
  if (name === 'slime') return <PixelIcon rows={LAYER_PIXEL_ICONS.slime_chunks} size={size >= 32 ? 32 : 16} />;
  return ICONS[name] ? <Glyph d={ICONS[name]} size={size} /> : null;
}

/** Pin ámbar de "Mis marcadores" (el del diseño). */
export function MarkerShape({ width = 26, height = 30 }) {
  return (
    <svg width={width} height={height} viewBox="0 0 24 28" aria-hidden="true" focusable="false">
      <path d="M12 27s-9-8.2-9-15a9 9 0 0 1 18 0c0 6.8-9 15-9 15z" fill="var(--warn)" stroke="#3A2C10" strokeWidth="1.5" />
      <circle cx="12" cy="12" r="3.2" fill="#3A2C10" />
    </svg>
  );
}
