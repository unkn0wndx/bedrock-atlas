// Menú chico sobre el mapa: el del punto (MapContextMenu.jsx) y el del botón "Herramientas"
// (MapToolsMenu.jsx). Va dentro del mapa (MapView lo dibuja como hijo) y se ubica junto a
// `anchor` sin salirse.
//
// Teclado: se enfoca la primera opción, flechas, Inicio y Fin para moverse, Esc o Tab lo
// cierran. Se cierra también con Atrás en el teléfono y tocando fuera de él. Un toque sobre
// el mapa mismo lo atiende MapView (el menú del punto: el primer clic solo lo cierra) o, con
// closeOnMapPress, lo cierra este menú sin que llegue al mapa (ver outside-press.js).

import { useId, useLayoutEffect, useRef, useState } from 'react';
import { useBackHandler } from '../../components/back-button.js';
import { Icon } from '../../map/icons.jsx';
import { placeMenu } from '../../map/point-menu.mjs';
import { dismissPress, pressIsOnMap } from './outside-press.js';

/**
 * @param {{
 *   anchor: { sx: number, sy: number },
 *   title: import('react').ReactNode,
 *   items: { id: string, label: string, icon: string, checked?: boolean }[],
 *   onAction: (id: string) => void,
 *   onClose: () => void,
 *   closeOnMapPress?: boolean,
 *   ignoreSelector?: string,
 *   focusBack?: () => HTMLElement|null,
 *   children?: import('react').ReactNode,
 * }} props
 *   children: algo más arriba de las opciones, dentro del menú (sus botones también son menuitem…).
 *   checked: opción elegida (las opciones son entonces menuitemradio).
 *   ignoreSelector: lo que se toca afuera sin cerrar (el botón que abre el menú).
 *   focusBack: a dónde vuelve el foco con Esc; si no, al mapa.
 */
export default function MapMenu({ anchor, title, items, onAction, onClose, closeOnMapPress = false, ignoreSelector, focusBack, children }) {
  const ref = useRef(null);
  const titleId = useId();
  const [pos, setPos] = useState(null);
  useBackHandler(true, onClose);

  // Se ubica junto al punto sin salirse del mapa, y enfoca la primera opción.
  useLayoutEffect(() => {
    const el = ref.current;
    const area = el?.offsetParent;
    if (!el || !area) return;
    setPos(placeMenu({ x: anchor.sx, y: anchor.sy }, { width: el.offsetWidth, height: el.offsetHeight }, { width: area.clientWidth, height: area.clientHeight }));
  }, [anchor.sx, anchor.sy]);
  useLayoutEffect(() => {
    if (pos) ref.current?.querySelector('[role^="menuitem"]')?.focus({ preventScroll: true });
  }, [pos]);

  useLayoutEffect(() => {
    const onDown = (e) => {
      const el = ref.current;
      if (!el || el.contains(e.target)) return;
      if (ignoreSelector && e.target instanceof Element && e.target.closest(ignoreSelector)) return;
      if (pressIsOnMap(e.target)) {
        if (!closeOnMapPress) return;
        onClose();
        dismissPress(e);
        return;
      }
      onClose();
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [onClose, closeOnMapPress, ignoreSelector]);

  function onKeyDown(e) {
    const list = [...ref.current.querySelectorAll('[role^="menuitem"]')];
    const i = list.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') list[(i + 1) % list.length]?.focus();
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') list[(i - 1 + list.length) % list.length]?.focus();
    else if (e.key === 'Home') list[0]?.focus();
    else if (e.key === 'End') list[list.length - 1]?.focus();
    else if (e.key === 'Escape' || e.key === 'Tab') {
      const back = focusBack?.() ?? ref.current.closest('.map-section')?.querySelector('canvas');
      onClose();
      back?.focus({ preventScroll: true });
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }

  const radio = items.some((it) => it.checked != null);
  return (
    <div
      ref={ref}
      className="map-point-menu"
      data-map-overlay
      style={pos ? { left: pos.left, top: pos.top } : { left: anchor.sx, top: anchor.sy, visibility: 'hidden' }}
      onKeyDown={onKeyDown}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="map-point-menu-title" id={titleId}>
        {title}
      </div>
      <div role="menu" aria-labelledby={titleId}>
        {children}
        {items.map((it) => (
          <button
            key={it.id}
            type="button"
            role={radio ? 'menuitemradio' : 'menuitem'}
            aria-checked={radio ? Boolean(it.checked) : undefined}
            data-action={it.id}
            onClick={() => onAction(it.id)}
          >
            <Icon name={it.icon} size={18} />
            {it.label}
          </button>
        ))}
      </div>
    </div>
  );
}
