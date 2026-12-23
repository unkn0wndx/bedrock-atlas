// El lugar del detalle cuando la ventana es chica (layout.js):
// - 'sheet': panel de abajo con una manija para subirlo y bajarlo (tocarla abre o cierra;
//   deslizarla sube o baja un estado). Al escribir en un campo sube completo, para que quepa
//   con el teclado abierto.
// - 'drawer': panel al lado del mapa. Cerrado es una barra abajo con el resumen; abierto,
//   la barra queda arriba del panel y lo cierra. 'half' y 'full' son lo mismo.
// En una ventana grande ('wide') no existe: el envoltorio no ocupa lugar (display: contents)
// y el panel queda al lado del mapa.

import { useEffect, useRef, useState } from 'react';
import { Glyph } from '../../map/icons.jsx';
import { TAP_SLOP_PX, clampSheetDrag, sheetAfterDrag, sheetAfterTap } from '../../map/gestures.mjs';

/**
 * Parte del alto del mapa que tapa el panel de abajo a media pantalla. Va con
 * `.map-sheet[data-sheet='half']` en map.css (translateY del resto).
 */
export const SHEET_HALF_SHOWN = 0.45;

/** Campos donde se escribe (no los de elegir, como el color de un marcador). */
const TEXT_FIELDS = 'textarea, input:not([type="radio"], [type="checkbox"])';

/**
 * @param {{
 *   layout: import('./layout.js').MapLayout,
 *   state: 'peek'|'half'|'full',
 *   onChange: (state: 'peek'|'half'|'full') => void,
 *   summary: string,
 *   children: import('react').ReactNode,
 * }} props
 */
export default function MapSheet({ layout, state, onChange, summary, children }) {
  const sheetRef = useRef(null);
  const handleRef = useRef(null);
  const dragRef = useRef(null);
  const draggedRef = useRef(false);
  const [dragging, setDragging] = useState(false);
  const canDrag = layout === 'sheet';
  const closed = layout !== 'wide' && state === 'peek';

  // Al cerrarse, lo de adentro ya no se puede enfocar: el foco pasa a la manija.
  useEffect(() => {
    const active = document.activeElement;
    if (closed && active !== handleRef.current && sheetRef.current?.contains(active)) handleRef.current?.focus({ preventScroll: true });
  }, [closed]);

  function onPointerDown(e) {
    if (!canDrag || (e.pointerType === 'mouse' && e.button !== 0)) return;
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
    if (canDrag && state === 'half' && e.target.matches(TEXT_FIELDS)) onChange('full');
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
        ref={handleRef}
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
        <span className="map-sheet-chevron" aria-hidden="true">
          <Glyph d={closed ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'} size={18} />
        </span>
      </button>
      {children}
    </div>
  );
}
