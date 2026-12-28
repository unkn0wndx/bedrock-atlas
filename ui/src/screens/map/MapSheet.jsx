// El lugar del detalle cuando la ventana es chica (layout.js):
// - 'sheet': panel de abajo con una manija para subirlo y bajarlo (tocarla abre o cierra;
//   deslizarla sube o baja un estado). Al escribir en un campo sube completo, para que quepa
//   con el teclado abierto.
// - 'drawer': panel al lado del mapa. Cerrado es una barra abajo con el resumen; abierto,
//   la barra queda arriba del panel y lo cierra. 'half' y 'full' son lo mismo.
// La manija es también el título del panel (sheet-head.jsx), con la X que quita lo elegido o cierra la
// herramienta: lo de adentro empieza por lo que se usa.
// En una ventana grande ('wide') no existe: el envoltorio no ocupa lugar (display: contents)
// y el panel queda al lado del mapa.

import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../map/icons.jsx';
import { TAP_SLOP_PX, clampSheetDrag, sheetAfterDrag, sheetAfterTap } from '../../map/gestures.mjs';
import { rescueFocus } from './rescue-focus.js';

export { SHEET_HALF_SHOWN } from './layout.js';

/** Campos donde se escribe (no los de elegir, como el color de un marcador). */
const TEXT_FIELDS = 'textarea, input:not([type="radio"], [type="checkbox"])';

/**
 * @param {{
 *   layout: import('./layout.js').MapLayout,
 *   state: 'peek'|'half'|'full',
 *   onChange: (state: 'peek'|'half'|'full') => void,
 *   head: import('./sheet-head.jsx').SheetHead,
 *   children: import('react').ReactNode,
 * }} props
 */
export default function MapSheet({ layout, state, onChange, head, children }) {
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

  /** Lo que se ha deslizado va en el cuerpo del mapa: los botones y la leyenda siguen al panel (map.css). */
  const setDrag = (px) => {
    const { style } = sheetRef.current.parentElement;
    if (px === null) style.removeProperty('--sheet-drag');
    else style.setProperty('--sheet-drag', `${px}px`);
  };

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
    if (d.moved) setDrag(clampSheetDrag(state, dy));
  }

  function onPointerUp(e) {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    dragRef.current = null;
    setDrag(null);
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

  const note = closed ? head.note : head.detail ?? head.note;
  return (
    <div ref={sheetRef} className="map-sheet" data-sheet={state} data-dragging={dragging || undefined} onFocus={onFocus}>
      <div className="map-sheet-head">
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
          {head.icon && (
            <span className="map-sheet-icon" aria-hidden="true">
              {head.icon}
            </span>
          )}
          <span className="map-sheet-summary">
            <span className="map-sheet-title">{head.title}</span>
            {note && <span className="map-sheet-note">{note}</span>}
          </span>
          <span className="map-sheet-chevron" aria-hidden="true">
            <Icon name={closed ? 'up' : 'down'} size={18} />
          </span>
        </button>
        {head.onClose && (
          <button
            type="button"
            className="map-icon-btn map-sheet-close"
            aria-label={head.closeLabel}
            title={head.closeLabel}
            onClick={() => {
              head.onClose();
              requestAnimationFrame(rescueFocus); // este botón se va
            }}
          >
            <Icon name="close" size={18} />
          </button>
        )}
      </div>
      {children}
    </div>
  );
}
