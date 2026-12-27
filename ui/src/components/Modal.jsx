// Diálogo modal con <dialog>.showModal(): el resto de la app queda inerte, Escape (o "atrás"
// en el teléfono) cierra, el foco se queda dentro (Tab y Mayús+Tab dan la vuelta) y al cerrar
// vuelve a donde estaba. Con algo escrito (`dirty`), antes de cerrar pregunta si se descarta.

import { createContext, useContext, useEffect, useId, useRef, useState } from 'react';
import { useBackHandler } from './back-button.js';
import Icon from './Icon.jsx';
import { t } from '../../../core/i18n/index.mjs';

const CloseContext = createContext(/** @type {(() => void)|null} */ (null));

/** Para el botón «Cancelar» de adentro: cierra como la X, y con algo escrito pregunta antes. */
export const useRequestClose = () => useContext(CloseContext);

const FOCUSABLE = 'a[href], button:not([disabled], select *), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * @param {{
 *   open: boolean,
 *   onClose: () => void,
 *   title: string,
 *   lead?: import('react').ReactNode,
 *   showClose?: boolean,         botón X arriba a la derecha
 *   busy?: boolean,              mientras trabaja, Escape y la X no cierran
 *   dirty?: boolean,             hay algo escrito: Escape, Atrás, la X y «Cancelar» (useRequestClose) preguntan antes de cerrar
 *   wide?: boolean,              para una imagen
 *   full?: boolean,              usa toda la ventana
 *   initialFocus?: string,       selector del elemento que recibe el foco al abrir
 *   children: import('react').ReactNode,
 * }} props
 */
export default function Modal({ open, onClose, title, lead, showClose = false, busy = false, dirty = false, wide = false, full = false, initialFocus, children }) {
  const ref = useRef(null);
  const returnFocus = useRef(null);
  const [asking, setAsking] = useState(false); // «¿Descartar lo que escribiste?»
  const keepRef = useRef(null);
  const writingAt = useRef(null);
  const titleId = useId();
  const leadId = useId();

  /** Escape, Atrás, la X y «Cancelar». En la pregunta, regresan a lo que se estaba escribiendo. */
  function requestClose() {
    if (busy) return;
    if (asking) keepWriting();
    else if (dirty) {
      writingAt.current = document.activeElement;
      setAsking(true);
    } else onClose();
  }

  function keepWriting() {
    setAsking(false);
    requestAnimationFrame(() => restoreFocus(writingAt.current));
  }

  useBackHandler(open, requestClose);

  useEffect(() => {
    if (!open) setAsking(false);
  }, [open]);
  useEffect(() => {
    if (asking) keepRef.current?.focus();
  }, [asking]);

  // En todo el documento: al trabajar, el botón con el foco se desactiva y la tecla ya no llega al
  // diálogo. Y no basta con cancelar `cancel`: al segundo Escape seguido, Chromium cierra igual.
  const onEscape = useRef(requestClose);
  onEscape.current = requestClose;
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      if (!event.repeat) onEscape.current();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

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
    requestClose();
  }

  /** Si el navegador lo cerró de todos modos, se vuelve a abrir: si no, quedaría cerrado para siempre. */
  function onNativeClose() {
    const dialog = ref.current;
    if (!open || !dialog || dialog.open) return;
    if (!busy && !dirty) {
      onClose();
      return;
    }
    dialog.showModal();
    if (!busy) setAsking(true);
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
    <dialog
      ref={ref}
      className={full ? 'modal modal-full' : wide ? 'modal modal-wide' : 'modal'}
      aria-labelledby={titleId}
      aria-describedby={lead && !asking ? leadId : undefined}
      onCancel={onCancel}
      onClose={onNativeClose}
      onKeyDown={onKeyDown}
    >
      {open && (
        <>
          <div className="modal-head">
            <div className="modal-head-text">
              <h1 id={titleId} className="modal-title">
                {asking ? t('¿Descartar lo que escribiste?') : title}
              </h1>
              {lead && !asking && (
                <p id={leadId} className="modal-lead">
                  {lead}
                </p>
              )}
            </div>
            {showClose && (
              <button type="button" className="btn-icon modal-close" aria-label={t('Cerrar')} onClick={requestClose} disabled={busy} hidden={asking}>
                <Icon name="close" />
              </button>
            )}
          </div>
          {asking && (
            <div className="modal-actions">
              <button type="button" className="btn btn-outline" ref={keepRef} onClick={keepWriting} aria-describedby={titleId}>
                {t('Seguir escribiendo')}
              </button>
              <button type="button" className="btn btn-danger" onClick={onClose}>
                {t('Descartar')}
              </button>
            </div>
          )}
          {/* Escondido, no quitado: lo escrito sigue ahí. */}
          <div className="modal-content" hidden={asking}>
            <CloseContext.Provider value={requestClose}>{children}</CloseContext.Provider>
          </div>
        </>
      )}
    </dialog>
  );
}

function restoreFocus(el) {
  if (el && typeof el.focus === 'function' && el.isConnected) el.focus();
}
