// Panel de abajo del teléfono: el detalle del mapa con una manija para subirlo y bajarlo
// (tocarla abre o cierra; deslizarla sube o baja un estado). Al escribir en un campo sube
// completo, para que quepa con el teclado abierto. En el escritorio no existe:
// el envoltorio no ocupa lugar (display: contents) y el panel queda al lado del mapa.

import { useRef, useState } from 'react';
import { TAP_SLOP_PX, clampSheetDrag, sheetAfterDrag, sheetAfterTap } from '../../map/gestures.mjs';

/**
 * Parte del alto del mapa que tapa el panel a media pantalla. Va con
 * `.map-sheet[data-sheet='half']` en map.css (translateY del resto).
 */
export const SHEET_HALF_SHOWN = 0.45;

/** Campos donde se escribe (no los de elegir, como el color de un marcador). */
const TEXT_FIELDS = 'textarea, input:not([type="radio"], [type="checkbox"])';

/**
 * @param {{
 *   state: 'peek'|'half'|'full',
 *   onChange: (state: 'peek'|'half'|'full') => void,
 *   summary: string,
 *   children: import('react').ReactNode,
 * }} props
 */
export default function MapSheet({ state, onChange, summary, children }) {
  const sheetRef = useRef(null);
  const dragRef = useRef(null);
  const draggedRef = useRef(false);
  const [dragging, setDragging] = useState(false);

  function onPointerDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    draggedRef.current = false;
    dragRef.current = { id: e.pointerId, y: e.clientY, moved: false };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Sin captura, el arrastre se corta si el dedo sale de la manija.
    }
  }

  function onPointerMove(e) {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.abs(dy) > TAP_SLOP_PX) {
      d.moved = true;
      setDragging(true);
    }
    if (d.moved) sheetRef.current?.style.setProperty('--sheet-drag', `${clampSheetDrag(state, dy)}px`);
  }

  function onPointerUp(e) {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    dragRef.current = null;
    sheetRef.current?.style.removeProperty('--sheet-drag');
    setDragging(false);
    if (!d.moved) return;
    draggedRef.current = true; // el clic que llega después de arrastrar no cuenta como toque
    if (e.type !== 'pointercancel') onChange(sheetAfterDrag(state, e.clientY - d.y));
  }

  function onFocus(e) {
    if (state === 'half' && e.target.matches(TEXT_FIELDS)) onChange('full');
  }

  function onClick() {
    if (draggedRef.current) {
      draggedRef.current = false;
      return;
    }
    onChange(sheetAfterTap(state));
  }

  return (
    <div ref={sheetRef} className="map-sheet" data-sheet={state} data-dragging={dragging || undefined} onFocus={onFocus}>
      <button
        type="button"
        className="map-sheet-handle"
        aria-expanded={state !== 'peek'}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClick={onClick}
      >
        <span className="map-sheet-grip" aria-hidden="true" />
        <span className="map-sheet-summary">{summary}</span>
      </button>
      {children}
    </div>
  );
}
