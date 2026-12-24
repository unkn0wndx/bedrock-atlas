// Los dibujos de pixel-art.mjs en la pantalla. Siempre decorativos: el texto de al lado o el
// aria-label del botón dice qué son.
//
// Cada cuadrito mide un número entero de pixeles; si no, unos saldrían más anchos que otros. Por eso
// un dibujo puede medir un poco más o menos que el lugar que se le pide (`size`): queda centrado ahí
// y lo de alrededor no se mueve.

import { GLYPHS, GLYPH_GRID } from './ui-icons.mjs';
import { gridOf, gridUrl, halfGrid } from './pixel-art.mjs';
import { PALETTE } from './pixel-icons.mjs';
import './pixel-image.css';

/** Márgenes que centran algo de `w`×`h` en un cuadro de `size`, aunque sea más grande. */
function centered(w, h, size) {
  if (w === size && h === size) return { width: w, height: h };
  const left = Math.floor((size - w) / 2);
  const top = Math.floor((size - h) / 2);
  return { width: w, height: h, margin: `${top}px ${size - w - left}px ${size - h - top}px ${left}px` };
}

/** Una cuadrícula de colores como imagen, con cuadritos de `cell` pixeles, en un lugar de `size`. */
export function GridImage({ grid, cell = 1, size, opacity, className = '' }) {
  const style = { ...centered(grid[0].length * cell, grid.length * cell, size), opacity };
  return <img className={`pixel-image ${className}`.trim()} src={gridUrl(grid)} alt="" aria-hidden="true" draggable={false} style={style} />;
}

const halves = new WeakMap();
function halfOf(grid) {
  if (!halves.has(grid)) halves.set(grid, halfGrid(grid));
  return halves.get(grid);
}

/**
 * Un dibujo a color.
 * @param {{ drawing: import('./pixel-art.mjs').Art|string[], size?: number, art?: number, className?: string }} props
 *   size: el lugar que ocupa. art: lo que mide el dibujo, si no es lo más cercano (16, 32 o 48).
 */
export function PixelImage({ drawing, size = 16, art = size, className }) {
  const grid = gridOf(drawing, PALETTE);
  const cell = drawing.cell ?? 2;
  const times = Math.max(1, Math.round(art / 16));
  // Las caras tienen menos cuadritos y más grandes (8×11 de 3 px).
  if (cell === 3) return <GridImage grid={grid} cell={times + 1} size={size} className={className} />;
  // Los que ya vienen en pixeles de pantalla se ven a su tamaño, o a la mitad en los lugares chicos.
  if (cell === 1) return <GridImage grid={times === 1 ? halfOf(grid) : grid} size={size} className={className} />;
  return <GridImage grid={grid} cell={(cell / 2) * times} size={size} className={className} />;
}

const glyphPaths = new Map();
function glyphPath(name) {
  if (!glyphPaths.has(name)) {
    const d = GLYPHS[name].flatMap((row, y) => [...row.matchAll(/#+/g)].map((run) => `M${run.index} ${y}h${run[0].length}v1h-${run[0].length}z`));
    glyphPaths.set(name, d.join(''));
  }
  return glyphPaths.get(name);
}

/** Un dibujo de un solo color, el del texto (o `color`). */
export function PixelGlyph({ name, size = 18, color = 'currentColor', className = '' }) {
  const cell = Math.max(1, Math.round(size / GLYPH_GRID + 0.05));
  // Centrado en su cuadro; si es más grande, se sale (overflow en pixel-image.css) sin mover lo de junto.
  const from = -Math.floor((size - GLYPH_GRID * cell) / 2) / cell;
  return (
    <svg
      className={`pixel-glyph ${className}`.trim()}
      width={size}
      height={size}
      viewBox={`${from} ${from} ${size / cell} ${size / cell}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      <path d={glyphPath(name)} fill={color} />
    </svg>
  );
}
