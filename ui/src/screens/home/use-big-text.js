// ¿Está la letra del sistema muy grande? En Android el WebView la multiplica
// (MainActivity.java, setTextZoom) y el CSS no tiene cómo saberlo: se mide un texto.

import { useLayoutEffect, useState } from 'react';

const PROBE_PX = 100;
/** Desde aquí, las palabras de la barra rápida ya no caben en cuatro columnas. Android va de 85 % a 200 %. */
const BIG = 1.4;

/** @param {number} height  lo que mide un renglón que debería medir PROBE_PX */
export const isBigText = (height) => height >= PROBE_PX * BIG;

/** true con la letra muy grande. Cambia sola si se cambia con la app abierta. */
export function useBigText() {
  const [big, setBig] = useState(false);
  useLayoutEffect(() => {
    const probe = document.createElement('div');
    probe.textContent = 'M';
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = `position:fixed;top:0;left:0;visibility:hidden;pointer-events:none;font-size:${PROBE_PX}px;line-height:1`;
    document.body.append(probe);
    const measure = () => setBig(isBigText(probe.offsetHeight));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(probe);
    return () => {
      observer.disconnect();
      probe.remove();
    };
  }, []);
  return big;
}
