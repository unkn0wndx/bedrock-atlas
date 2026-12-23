// Diálogo modal con <dialog>.showModal(): el resto de la app queda inerte, Escape (o "atrás"
// en el teléfono) cierra, el foco se queda dentro (Tab y Mayús+Tab dan la vuelta) y al cerrar
// vuelve a donde estaba.

import { useEffect, useId, useRef } from 'react';
import { useBackHandler } from './back-button.js';
import Icon from './Icon.jsx';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * @param {{
 *   open: boolean,
 *   onClose: () => void,
 *   title: string,
 *   lead?: import('react').ReactNode,
 *   showClose?: boolean,         botón X arriba a la derecha
 *   busy?: boolean,              mientras trabaja, Escape y la X no cierran
 *   initialFocus?: string,       selector del elemento que recibe el foco al abrir
 *   children: import('react').ReactNode,
 * }} props
 */
export default function Modal({ open, onClose, title, lead, showClose = false, busy = false, initialFocus, children }) {
  const ref = useRef(null);
  const returnFocus = useRef(null);
  const titleId = useId();
  const leadId = useId();
  useBackHandler(open, () => {
    if (!busy) onClose();
  });

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      returnFocus.current = document.activeElement;
      dialog.showModal();
      const target = (initialFocus && dialog.querySelector(initialFocus)) || dialog.querySelector('[autofocus]') || dialog.querySelector(FOCUSABLE);
      target?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
      restoreFocus(returnFocus.current);
    }
  }, [open, initialFocus]);

  // Si el diálogo desaparece abierto (cambio de pantalla), se cierra bien.
  useEffect(
    () => () => {
      if (ref.current?.open) ref.current.close();
    },
    [],
  );

  function onCancel(event) {
    event.preventDefault(); // React decide cuándo se cierra
    if (!busy) onClose();
  }

  function onKeyDown(event) {
    if (event.key !== 'Tab') return;
    const items = [...ref.current.querySelectorAll(FOCUSABLE)].filter((el) => el.getClientRects().length > 0);
    if (!items.length) {
      event.preventDefault();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && (document.activeElement === first || !ref.current.contains(document.activeElement))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <dialog ref={ref} className="modal" aria-labelledby={titleId} aria-describedby={lead ? leadId : undefined} onCancel={onCancel} onKeyDown={onKeyDown}>
      {open && (
        <>
          <div className="modal-head">
            <div className="modal-head-text">
              <h1 id={titleId} className="modal-title">
                {title}
              </h1>
              {lead && (
                <p id={leadId} className="modal-lead">
                  {lead}
                </p>
              )}
            </div>
            {showClose && (
              <button type="button" className="btn-icon modal-close" aria-label="Cerrar" onClick={onClose} disabled={busy}>
                <Icon name="close" strokeWidth={2} />
              </button>
            )}
          </div>
          {children}
        </>
      )}
    </dialog>
  );
}

function restoreFocus(el) {
  if (el && typeof el.focus === 'function' && el.isConnected) el.focus();
}
