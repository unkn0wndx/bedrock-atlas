// La línea que se mueve por el dibujo del mundo con el dedo, el ratón o las flechas. La comparten la
// columna de un mineral (HeightColumn.jsx) y el dibujo de todos (AllOres.jsx).
//
// El de todos ocupa casi toda la pantalla de un teléfono: si el dedo moviera la línea, no se podría
// deslizar la página. Ahí (`tap`) se toca la altura, y arrastrar es solo con el ratón. Su CSS lleva
// touch-action: pan-y; el de la columna, none.

import { useRef } from 'react';
import { t } from '../../../../../core/i18n/index.mjs';

const KEYS = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 };

/**
 * Lo que lleva el elemento donde se dibuja; falta su `aria-valuetext`.
 * @param {import('../../../../../core/guides/mining/distribution.mjs').WorldShape} shape
 * @param {number} y
 * @param {(y: number) => void} onChange
 * @param {{ tap?: boolean }} [options]  tap: con el dedo, tocar en lugar de arrastrar
 */
export function useHeightSlider({ top, bottom, rockFrom, rockTo }, y, onChange, { tap = false } = {}) {
  const plot = useRef(null);
  const move = (next) => onChange(Math.min(rockTo, Math.max(rockFrom, next)));

  function follow(e) {
    const box = plot.current.getBoundingClientRect();
    move(top - Math.floor(((e.clientY - box.top) / box.height) * (top - bottom + 1)));
  }

  return {
    ref: plot,
    role: 'slider',
    tabIndex: 0,
    'aria-label': t('Altura'),
    'aria-orientation': 'vertical',
    'aria-valuemin': rockFrom,
    'aria-valuemax': rockTo,
    'aria-valuenow': y,
    onKeyDown(e) {
      if (KEYS[e.key]) move(y + KEYS[e.key]);
      else if (e.key === 'Home') move(rockFrom);
      else if (e.key === 'End') move(rockTo);
      else return;
      e.preventDefault();
    },
    onPointerDown(e) {
      if (e.button || (tap && e.pointerType === 'touch')) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      follow(e);
    },
    onPointerMove: (e) => e.currentTarget.hasPointerCapture(e.pointerId) && follow(e),
    // Un toque termina en clic; deslizar la página, no.
    onClick: tap ? follow : undefined,
  };
}
