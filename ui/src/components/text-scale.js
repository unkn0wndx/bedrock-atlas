// i18n: archivo sin textos
// Cuánto agranda el sistema la letra. En Android el WebView la multiplica (MainActivity.java,
// setTextZoom, de 85 % a 200 %) y el CSS no tiene cómo saberlo: se mide un texto.

import { useLayoutEffect, useState } from 'react';

const PROBE_PX = 100;

/** 1 si la letra mide lo que dice el CSS, 2 si sale al doble. Cambia sola si se cambia con la app abierta. */
export function useTextScale() {
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const probe = document.createElement('div');
    probe.textContent = 'M';
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = `position:fixed;top:0;left:0;visibility:hidden;pointer-events:none;font-size:${PROBE_PX}px;line-height:1`;
    document.body.append(probe);
    const measure = () => setScale(probe.offsetHeight / PROBE_PX || 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(probe);
    return () => {
      observer.disconnect();
      probe.remove();
    };
  }, []);
  return scale;
}
