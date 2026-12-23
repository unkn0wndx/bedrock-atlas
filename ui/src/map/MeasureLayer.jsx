// Ruta de "Medir" sobre el mapa: la línea que une los puntos, lo que mide cada tramo y
// los puntos, que se pueden arrastrar para moverlos. Va dentro de .map-pins (se mueve con
// el mapa); px y pz convierten un bloque en pixeles de ese contenedor.
// Los números también están en el panel (MeasurePanel.jsx): aquí son decorativos.

import { useRef } from 'react';
import { ICONS } from './icons.jsx';
import { formatBlocks, measureRoute, segmentMidpoint } from './measure.mjs';

/** Trazo de 24×24 del botón "Medir": una regla (ICONS.measure). */
export const MEASURE_GLYPH = ICONS.measure;

/** Un tramo más corto que esto en pantalla no lleva etiqueta (no cabría). */
const MIN_LABEL_PX = 64;

/**
 * @param {{
 *   points: {x: number, z: number}[],
 *   px: (x: number) => number,
 *   pz: (z: number) => number,
 *   toBlock: (clientX: number, clientY: number) => {x: number, z: number},
 *   onMove: (i: number, p: {x: number, z: number}) => void,
 * }} props
 */
export default function MeasureLayer({ points, px, pz, toBlock, onMove }) {
  const dragRef = useRef(null);
  if (!points.length) return null;
  const { segments } = measureRoute(points);
  const line = points.map((p) => `${px(p.x)},${pz(p.z)}`).join(' ');

  function onPointerDown(e, i) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // El punto se arrastra solo; el mapa no se mueve ni recibe el clic.
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Sin captura, el arrastre se corta si el puntero sale del punto.
    }
    dragRef.current = { id: e.pointerId, i, raf: 0, last: null };
  }

  function onPointerMove(e) {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    e.stopPropagation();
    d.last = { x: e.clientX, y: e.clientY };
    if (d.raf) return;
    d.raf = requestAnimationFrame(() => {
      d.raf = 0;
      if (d.last) onMove(d.i, toBlock(d.last.x, d.last.y));
    });
  }

  function onPointerUp(e) {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    e.stopPropagation();
    cancelAnimationFrame(d.raf);
    dragRef.current = null;
    if (d.last && e.type !== 'pointercancel') onMove(d.i, toBlock(d.last.x, d.last.y));
  }

  return (
    <>
      {points.length > 1 && (
        <svg className="map-measure-line" width="1" height="1" aria-hidden="true" focusable="false">
          <polyline className="map-measure-halo" points={line} />
          <polyline points={line} />
        </svg>
      )}
      {segments.map((seg, i) => {
        const a = { x: px(seg.from.x), y: pz(seg.from.z) };
        const b = { x: px(seg.to.x), y: pz(seg.to.z) };
        if (Math.hypot(b.x - a.x, b.y - a.y) < MIN_LABEL_PX) return null;
        const mid = segmentMidpoint(seg);
        return (
          <span key={`l${i}`} className="map-measure-label" style={{ left: px(mid.x), top: pz(mid.z) }} aria-hidden="true">
            {formatBlocks(seg.blocks)}
          </span>
        );
      })}
      {points.map((p, i) => (
        <span
          key={`p${i}`}
          className="map-measure-point"
          data-first={i === 0 ? 'true' : undefined}
          style={{ left: px(p.x), top: pz(p.z) }}
          aria-hidden="true"
          onPointerDown={(e) => onPointerDown(e, i)}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <span>{i + 1}</span>
        </span>
      ))}
    </>
  );
}
