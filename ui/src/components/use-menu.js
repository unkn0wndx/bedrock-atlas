// i18n: archivo sin textos
// Un menú que sale de un botón (MenuButton, WorldSwitch). Va en <body> con posición fija, para que
// nada lo recorte: debajo del botón o, si no cabe, arriba. Teclado: Enter, Espacio o flecha abajo lo
// abren; flechas, Inicio y Fin para moverse; Esc o Tab lo cierran y el foco vuelve al botón. También
// se cierra con Atrás en el teléfono, tocando afuera o si algo de atrás se desplaza.

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useBackHandler } from './back-button.js';

const MARGIN = 8;
const GAP = 4;
const HIDDEN = { top: 0, left: 0, visibility: 'hidden' };
const itemsOf = (menu) => [...(menu?.querySelectorAll('[role^="menuitem"]') ?? [])];

/**
 * @param {{ align?: 'start'|'end' }} [opts]  qué orilla del botón sigue el menú
 * @returns {{ open: boolean, close: (opts?: { focus?: boolean }) => void, buttonProps: object, menuProps: object }}
 *   buttonProps y menuProps van en el <button> y en el <div> del menú. El foco empieza en la opción
 *   marcada (aria-checked) o en la primera.
 */
export function useMenu({ align = 'end' } = {}) {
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
    const start = align === 'start' ? button.left : button.right - width;
    const left = Math.max(MARGIN, Math.min(start, window.innerWidth - MARGIN - width));
    setPos({ top: Math.round(top), left: Math.round(left) });
  }, [open, align]);

  useLayoutEffect(() => {
    if (!pos) return;
    const list = itemsOf(menuRef.current);
    const first = list.find((el) => el.getAttribute('aria-checked') === 'true') ?? list[0];
    first?.focus({ preventScroll: true });
    first?.scrollIntoView({ block: 'nearest' });
  }, [pos]);

  useEffect(() => {
    if (!open) return undefined;
    const inside = (e) => menuRef.current?.contains(e.target);
    const onDown = (e) => {
      if (!inside(e) && !buttonRef.current?.contains(e.target)) close({ focus: false });
    };
    const onScroll = (e) => {
      if (!inside(e)) close({ focus: false });
    };
    const onResize = () => close({ focus: false });
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [open]);

  function onMenuKeyDown(e) {
    const list = itemsOf(menuRef.current);
    const i = list.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') list[(i + 1) % list.length]?.focus();
    else if (e.key === 'ArrowUp') list[(i - 1 + list.length) % list.length]?.focus();
    else if (e.key === 'Home') list[0]?.focus();
    else if (e.key === 'End') list.at(-1)?.focus();
    else if (e.key === 'Escape' || e.key === 'Tab') close();
    else return;
    e.preventDefault();
    e.stopPropagation();
  }

  return {
    open,
    close,
    buttonProps: {
      ref: buttonRef,
      'aria-haspopup': 'menu',
      'aria-expanded': open,
      'aria-controls': open ? menuId : undefined,
      onClick: () => (open ? close() : setOpen(true)),
      onKeyDown: (e) => {
        if (e.key !== 'ArrowDown' || open) return;
        e.preventDefault();
        setOpen(true);
      },
    },
    menuProps: { ref: menuRef, id: menuId, role: 'menu', style: pos ?? HIDDEN, onKeyDown: onMenuKeyDown },
  };
}
