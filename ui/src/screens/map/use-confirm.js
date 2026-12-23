import { useEffect, useRef, useState } from 'react';

/**
 * Preguntar antes de borrar sin perder el foco: al preguntar pasa a "Cancelar" (lo que no
 * borra nada) y al cancelar, también con Esc, vuelve al botón que preguntó.
 * @returns {{ open: boolean, ask: () => void, cancel: () => void, askRef: object, cancelRef: object }}
 */
export function useConfirm() {
  const [open, setOpen] = useState(false);
  const askRef = useRef(null);
  const cancelRef = useRef(null);
  const usedRef = useRef(false);
  useEffect(() => {
    if (!usedRef.current) return;
    (open ? cancelRef : askRef).current?.focus();
  }, [open]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault(); // Esc solo cancela esto: no cierra la herramienta ni el detalle
      setOpen(false);
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [open]);
  const set = (next) => {
    usedRef.current = true;
    setOpen(next);
  };
  return { open, ask: () => set(true), cancel: () => set(false), askRef, cancelRef };
}
