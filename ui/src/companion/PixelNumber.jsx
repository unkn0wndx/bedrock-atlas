// Un número en cifras de pixel art con su sombra, como los del juego. El de verdad va escondido junto al
// dibujo, para el lector de pantalla y para copiarlo.

import { digitRuns } from './digits.mjs';

/** @param {{ text: string, cell: number, className?: string }} props  cell: px de cada cuadrito (fitCell) */
export default function PixelNumber({ text, cell, className = '' }) {
  const { width, height, runs } = digitRuns(text);
  const d = runs.map(({ x, y, w }) => `M${x} ${y}h${w}v1h-${w}z`).join('');
  return (
    <span className={`co-num ${className}`.trim()}>
      <svg width={(width + 1) * cell} height={(height + 1) * cell} viewBox={`0 0 ${width + 1} ${height + 1}`} shapeRendering="crispEdges" aria-hidden="true" focusable="false">
        <path className="co-num-shadow" d={d} transform="translate(1 1)" />
        <path className="co-num-face" d={d} />
      </svg>
      <span className="co-sr">{text}</span>
    </span>
  );
}
