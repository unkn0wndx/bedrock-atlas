// Cómo se ve un marcador: el pin del mapa (gota con el color elegido y el ícono en una
// cara oscura) y la ficha redonda de las listas, la búsqueda y el panel.
// Siempre decorativos: el texto de al lado o el aria-label dice qué marcador es.

import { MARKER_ICONS } from './marker-icons.mjs';
import { ICON_GRID, rowLayers } from './pixel-icons.mjs';
import { PIN_BOX, PIN_OUTLINE, PIN_PATH, markerStyle, tiltedIcon } from './marker-style.mjs';
import './marker-badge.css';

/** Ícono de marcador en pixel art (nítido en múltiplos de 16 px). */
export function MarkerIconArt({ icon, size = 16, x, y }) {
  const art = MARKER_ICONS()[icon] ?? MARKER_ICONS().flag;
  return (
    <svg
      className="marker-icon"
      x={x}
      y={y}
      width={size}
      height={size}
      viewBox={`0 0 ${ICON_GRID} ${ICON_GRID}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      {rowLayers(art.rows).map((l) => (
        <path key={l.key} fill={l.color} d={l.d} />
      ))}
    </svg>
  );
}

/**
 * Pin del mapa.
 * @param {{ marker: { category?: string, color?: string|null, icon?: string|null }, tilt?: number }} props
 *   tilt: grados que se inclina sobre su punta (markerTilts); el ícono sigue derecho.
 */
export function MarkerPinShape({ marker, tilt = 0 }) {
  const s = markerStyle(marker);
  const b = PIN_BOX;
  const icon = tiltedIcon(tilt);
  return (
    <svg className="marker-pin-shape" width={b.width} height={b.height} viewBox={`0 0 ${b.width} ${b.height}`} aria-hidden="true" focusable="false">
      <g transform={tilt ? `rotate(${tilt} ${b.tipX} ${b.tipY})` : undefined}>
        <path d={PIN_PATH} fill={s.color} stroke={PIN_OUTLINE} strokeWidth="1.75" strokeLinejoin="round" />
        <circle cx={b.faceX} cy={b.faceY} r={b.faceR} fill={s.face} />
      </g>
      <MarkerIconArt icon={s.icon} size={16} x={icon.x} y={icon.y} />
    </svg>
  );
}

/**
 * Ficha redonda: aro del color elegido y el ícono adentro. size 24 (listas) o 44 (panel).
 * @param {{ marker: { category?: string, color?: string|null, icon?: string|null }, size?: number }} props
 */
export function MarkerChip({ marker, size = 24 }) {
  const s = markerStyle(marker);
  return (
    <span className="marker-chip" style={{ width: size, height: size, '--marker-color': s.color, '--marker-face': s.face }} aria-hidden="true">
      <MarkerIconArt icon={s.icon} size={size >= 40 ? 32 : 16} />
    </span>
  );
}
