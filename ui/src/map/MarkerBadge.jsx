// Cómo se ve un marcador: el pin del mapa (un marco cuadrado del color elegido, con el ícono adentro
// y la punta en su bloque) y la ficha de las listas, la búsqueda y el panel.
// Siempre decorativos: el texto de al lado o el aria-label dice qué marcador es.

import { MARKER_ICONS } from './marker-icons.mjs';
import { markerPinGrid } from './marker-pin.mjs';
import { PIN_BOX, PIN_OUTLINE, markerStyle, pinCenter } from './marker-style.mjs';
import { gridUrl } from './pixel-art.mjs';
import { PhotoBadge } from './PinImage.jsx';
import { PixelImage } from './PixelImage.jsx';
import './marker-badge.css';

/** Ícono de marcador en pixel art (nítido en múltiplos de 16 px). Las caras de las estructuras se salen un poco. */
export function MarkerIconArt({ icon, size = 16 }) {
  return <PixelImage drawing={(MARKER_ICONS()[icon] ?? MARKER_ICONS().flag).art} size={size} className="marker-icon" />;
}

/**
 * Pin del mapa.
 * @param {{ marker: { category?: string, color?: string|null, icon?: string|null, photos?: object[] }, tilt?: number }} props
 *   tilt: grados que se inclina sobre su punta (markerTilts); el marco sigue derecho y más chico.
 */
export function MarkerPinShape({ marker, tilt }) {
  const b = PIN_BOX;
  if (tilt === undefined) {
    return <img className="marker-pin-shape" src={gridUrl(markerPinGrid(marker))} width={b.width} height={b.height} alt="" aria-hidden="true" draggable={false} />;
  }
  const { x, y } = pinCenter(tilt);
  const half = b.fanSide / 2;
  return (
    <svg className="marker-pin-shape" width={b.width} height={b.height} viewBox={`${-b.tipX} ${-b.tipY} ${b.width} ${b.height}`} aria-hidden="true" focusable="false">
      <line x2={x} y2={y} stroke={PIN_OUTLINE} strokeWidth="5" strokeLinecap="round" />
      <line x2={x} y2={y} stroke={markerStyle(marker).color} strokeWidth="2.5" strokeLinecap="round" />
      <image href={gridUrl(markerPinGrid(marker, { tip: false, small: true }))} x={x - half} y={y - half} width={b.fanSide} height={b.fanSide} />
    </svg>
  );
}

/**
 * Ficha: el mismo marco del color elegido, sin la punta. size 24 (listas) o 44 (panel).
 * @param {{ marker: { category?: string, color?: string|null, icon?: string|null, photos?: object[] }, size?: number }} props
 */
export function MarkerChip({ marker, size = 24 }) {
  const s = markerStyle(marker);
  return (
    <span className="marker-chip" style={{ width: size, height: size, '--marker-color': s.color, '--marker-face': s.face }} aria-hidden="true">
      <MarkerIconArt icon={s.icon} size={size >= 40 ? 32 : 16} />
      {marker?.photos?.length > 0 && <PhotoBadge small={size < 40} className="marker-chip-photo" />}
    </span>
  );
}
