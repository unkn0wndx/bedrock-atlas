// Botón "atrás" del teléfono. app/mobile/main.mjs lo convierte en el evento `atlas:back`
// (cancelable) sobre window. Lo atiende lo último que se abrió: un diálogo se cierra, el
// panel del mapa baja, otra pantalla vuelve al mapa. Si nadie lo atiende, la app se minimiza.
// En el escritorio el evento nunca llega y esto no hace nada.

import { useEffect, useRef } from 'react';

export const BACK_EVENT = 'atlas:back';

/** Pila de quienes atienden "atrás": el último en entrar es el primero en responder. */
export function createBackStack() {
  const entries = [];
  return {
    /**
     * @param {() => boolean|void} handler  devuelve false si esta vez no lo atendió
     * @returns {() => void} quita el handler
     */
    push(handler) {
      const entry = { handler };
      entries.push(entry);
      return () => {
        const i = entries.indexOf(entry);
        if (i >= 0) entries.splice(i, 1);
      };
    },
    /** Llama a los handlers del último al primero; true si alguno lo atendió. */
    handle() {
      for (let i = entries.length - 1; i >= 0; i--) {
        if (entries[i].handler() !== false) return true;
      }
      return false;
    },
    get size() {
      return entries.length;
    },
  };
}

const stack = createBackStack();

if (typeof window !== 'undefined') {
  window.addEventListener(BACK_EVENT, (event) => {
    if (stack.handle()) event.preventDefault();
  });
}

/**
 * Mientras `active` sea true, "atrás" llama a `onBack`.
 * @param {boolean} active
 * @param {() => boolean|void} onBack
 */
export function useBackHandler(active, onBack) {
  const ref = useRef(onBack);
  ref.current = onBack;
  useEffect(() => (active ? stack.push(() => ref.current()) : undefined), [active]);
}
