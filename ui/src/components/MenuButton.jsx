// Botón que abre un menú corto de acciones (por ejemplo "Más" en la tarjeta de un mundo).
//
// El menú va en <body> con posición fija, para que ninguna tarjeta lo recorte: debajo del botón
// o, si no cabe, arriba. Teclado: Enter, Espacio o flecha abajo lo abren en la primera opción;
// flechas, Inicio y Fin para moverse; Esc o Tab lo cierran y el foco vuelve al botón. También
// se cierra con Atrás en el teléfono, tocando afuera o si algo se desplaza.

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useBackHandler } from './back-button.js';
import Icon from './Icon.jsx';

const MARGIN = 8;
const GAP = 4;

/**
 * @param {{
 *   label: string,          nombre para lector de pantalla; empieza con el texto que se ve
 *   text: string,
 *   icon: string,
 *   className?: string,
 *   disabled?: boolean,
 *   spot?: string,          para señalarlo desde la Guía (spotlight.js)
 *   items: { id: string, label: string, icon?: import('react').ReactNode, danger?: boolean, onSelect: () => void }[],
 * }} props
 */
export default function MenuButton({ label, text, icon, className = '', disabled = false, spot, items }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const menuId = useId();

  function close({ focus = true } = {}) {
    setOpen(false);
    setPos(null);
    if (focus) buttonRef.current?.focus({ preventScroll: true });
  }
  useBackHandler(open, () => close());

  useLayoutEffect(() => {
    if (!open) return;
    const button = buttonRef.current.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = menuRef.current;
    const below = button.bottom + GAP;
    const top = below + height > window.innerHeight - MARGIN ? Math.max(MARGIN, button.top - GAP - height) : below;
    const left = Math.max(MARGIN, Math.min(button.right - width, window.innerWidth - MARGIN - width));
    setPos({ top: Math.round(top), left: Math.round(left) });
  }, [open]);

  useLayoutEffect(() => {
    if (pos) menuRef.current?.querySelector('[role="menuitem"]')?.focus({ preventScroll: true });
  }, [pos]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (menuRef.current?.contains(e.target) || buttonRef.current?.contains(e.target)) return;
      close({ focus: false });
    };
    const onMove = () => close({ focus: false });
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('scroll', onMove, true);
    window.addEventListener('resize', onMove);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('scroll', onMove, true);
      window.removeEventListener('resize', onMove);
    };
  }, [open]);

  function onMenuKeyDown(e) {
    const list = [...menuRef.current.querySelectorAll('[role="menuitem"]')];
    const i = list.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') list[(i + 1) % list.length].focus();
    else if (e.key === 'ArrowUp') list[(i - 1 + list.length) % list.length].focus();
    else if (e.key === 'Home') list[0].focus();
    else if (e.key === 'End') list[list.length - 1].focus();
    else if (e.key === 'Escape' || e.key === 'Tab') close();
    else return;
    e.preventDefault();
    e.stopPropagation();
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        data-spot={spot}
        className={`btn ${className}`}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        disabled={disabled}
        onClick={() => (open ? close() : setOpen(true))}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowDown' || open) return;
          e.preventDefault();
          setOpen(true);
        }}
      >
        <Icon name={icon} size={16} strokeWidth={2.4} />
        {text}
      </button>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            aria-label={label}
            className="menu"
            style={pos ?? { top: 0, left: 0, visibility: 'hidden' }}
            onKeyDown={onMenuKeyDown}
          >
            {items.map((it) => (
              <button
                key={it.id}
                type="button"
                role="menuitem"
                tabIndex={-1}
                data-danger={it.danger || undefined}
                onClick={() => {
                  close(); // el foco vuelve al botón: si la opción abre un diálogo, al cerrarlo regresa ahí
                  it.onSelect();
                }}
              >
                {it.icon}
                {it.label}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
