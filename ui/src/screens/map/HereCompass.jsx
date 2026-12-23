// La brújula de "Estoy aquí": una rosa de los vientos con el norte arriba, como el mapa, y la
// aguja hacia el destino. Decorativa: el rumbo va escrito a su lado.

import { useRef } from 'react';
import { bearing } from '../../../../core/tools/index.mjs';
import { needleTurn } from '../../map/here-tool.mjs';
import './HereCompass.css';

const LETTERS = [
  ['N', 48, 12],
  ['E', 88.5, 52],
  ['S', 48, 92],
  ['O', 7.5, 52],
];

/** Una punta de la rosa, partida a lo largo: una mitad clara y una oscura. */
function Point({ turn, reach, half }) {
  return (
    <g transform={`rotate(${turn} 48 48)`}>
      <path className="map-compass-dark" d={`M48 48L48 ${48 - reach}L${48 - half} ${48 - half}Z`} />
      <path className="map-compass-light" d={`M48 48L48 ${48 - reach}L${48 + half} ${48 - half}Z`} />
    </g>
  );
}

/**
 * @param {{ from: { x: number, z: number }, to: { x: number, z: number } }} props
 *   los dos en la misma dimensión y en puntos distintos
 */
export default function HereCompass({ from, to }) {
  // Se guarda el giro completo para que la aguja siempre vaya por el lado corto.
  const turn = useRef(null);
  const angle = bearing(from, to) ?? 0;
  turn.current = turn.current === null ? angle : needleTurn(turn.current, angle);
  return (
    <svg className="map-compass" viewBox="0 0 96 96" width="88" height="88" aria-hidden="true" focusable="false">
      <circle className="map-compass-ring" cx="48" cy="48" r="32" />
      {[45, 135, 225, 315].map((t) => (
        <Point key={t} turn={t} reach={20} half={5} />
      ))}
      {[0, 90, 180, 270].map((t) => (
        <Point key={t} turn={t} reach={29} half={6} />
      ))}
      {LETTERS.map(([letter, x, y]) => (
        <text key={letter} x={x} y={y} textAnchor="middle" className={letter === 'N' ? 'map-compass-north' : undefined}>
          {letter}
        </text>
      ))}
      <g className="map-compass-needle" style={{ transform: `rotate(${turn.current}deg)` }}>
        <path className="map-compass-tail" d="M48 66L43.5 48H52.5Z" />
        <path className="map-compass-tip" d="M48 17L55.5 48H40.5Z" />
        <circle className="map-compass-pin" cx="48" cy="48" r="4" />
      </g>
    </svg>
  );
}
