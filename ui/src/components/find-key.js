// i18n: archivo sin textos
// Ctrl+F (⌘F) lleva al buscador de la pantalla, en Inicio y en el mapa. Con un diálogo abierto no
// hace nada: lo de atrás no se puede usar.

import { useEffect, useRef } from 'react';

/** @param {{ key: string, ctrlKey: boolean, metaKey: boolean, altKey: boolean, shiftKey: boolean }} e */
export const isFindKey = (e) => (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'f';

/** @param {() => void} onFind  pone el foco en el buscador */
export function useFindKey(onFind) {
  const ref = useRef(onFind);
  ref.current = onFind;
  useEffect(() => {
    const onKey = (e) => {
      if (!isFindKey(e) || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      ref.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
