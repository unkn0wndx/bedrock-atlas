// Menú de un punto del mapa: se abre con clic derecho (o manteniendo el dedo) y ofrece
// agregar un marcador ahí, medir desde ahí y copiar las coordenadas.
// Va dentro del mapa (MapView lo dibuja como hijo); MapView pone la mira en el punto.
//
// Teclado: se enfoca la primera opción, flechas para moverse, Esc lo cierra.
// Se cierra también al tocar fuera de él, con la rueda o al mover el mapa.

import { useLayoutEffect, useRef, useState } from 'react';
import { useBackHandler } from '../../components/back-button.js';
import { Glyph, Icon } from '../../map/icons.jsx';
import { MEASURE_GLYPH } from '../../map/MeasureLayer.jsx';
import { placeMenu } from '../../map/point-menu.mjs';

/**
 * @param {{
 *   point: { x: number, z: number, sx: number, sy: number },
 *   measuring: boolean,
 *   onAddMarker: (p: {x: number, z: number}) => void,
 *   onMeasure: (p: {x: number, z: number}) => void,
 *   onCopy: (p: {x: number, z: number}) => void,
 *   onClose: () => void,
 * }} props
 */
export default function MapContextMenu({ point, measuring, onAddMarker, onMeasure, onCopy, onClose }) {
  const ref = useRef(null);
  const [pos, setPos] = useState(null);
  useBackHandler(true, onClose);

  // Se ubica junto al punto sin salirse del mapa, y enfoca la primera opción.
  useLayoutEffect(() => {
    const el = ref.current;
    const area = el?.offsetParent;
    if (!el || !area) return;
    setPos(placeMenu({ x: point.sx, y: point.sy }, { width: el.offsetWidth, height: el.offsetHeight }, { width: area.clientWidth, height: area.clientHeight }));
  }, [point.sx, point.sy]);
  useLayoutEffect(() => {
    if (pos) ref.current?.querySelector('[role="menuitem"]')?.focus({ preventScroll: true });
  }, [pos]);

  // Tocar fuera lo cierra. Lo que se toca sobre el mapa lo atiende MapView (el primer clic
  // solo cierra el menú), salvo los controles de encima.
  useLayoutEffect(() => {
    const onDown = (e) => {
      const el = ref.current;
      if (!el || el.contains(e.target)) return;
      const section = el.closest('.map-section');
      if (section?.contains(e.target) && !e.target.closest('[data-map-overlay]')) return;
      onClose();
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [onClose]);

  function onKeyDown(e) {
    const items = [...ref.current.querySelectorAll('[role="menuitem"]')];
    const i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') items[(i + 1) % items.length]?.focus();
    else if (e.key === 'ArrowUp') items[(i - 1 + items.length) % items.length]?.focus();
    else if (e.key === 'Home') items[0]?.focus();
    else if (e.key === 'End') items[items.length - 1]?.focus();
    else if (e.key === 'Escape' || e.key === 'Tab') {
      onClose();
      ref.current.closest('.map-section')?.querySelector('canvas')?.focus({ preventScroll: true });
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }

  const p = { x: point.x, z: point.z };
  const title = `X ${point.x} · Z ${point.z}`;
  return (
    <div
      ref={ref}
      className="map-point-menu"
      data-map-overlay
      style={pos ? { left: pos.left, top: pos.top } : { left: point.sx, top: point.sy, visibility: 'hidden' }}
      onKeyDown={onKeyDown}
      onContextMenu={(e) => e.preventDefault()}
    >
      <p className="map-point-menu-title" id="map-point-menu-title">
        {title}
      </p>
      <div role="menu" aria-labelledby="map-point-menu-title">
        <button type="button" role="menuitem" onClick={() => onAddMarker(p)}>
          <Icon name="pin" size={18} />
          Agregar marcador aquí
        </button>
        <button type="button" role="menuitem" onClick={() => onMeasure(p)}>
          <Glyph d={MEASURE_GLYPH} size={18} />
          {measuring ? 'Agregar a la medición' : 'Medir desde aquí'}
        </button>
        <button type="button" role="menuitem" onClick={() => onCopy(p)}>
          <Icon name="copy" size={18} />
          Copiar coordenadas
        </button>
      </div>
    </div>
  );
}
