// Avisos del mapa: los que salen un momento ("Coordenadas copiadas") y los de algo que falló,
// que se quedan hasta que se cierran o se reintenta (MapAlerts.jsx).

import { useCallback, useEffect, useState } from 'react';
import { rescueFocus } from './rescue-focus.js';

const NOTICE_MS = 4000;
/** Con "Deshacer" dura más: hay que leerlo y alcanzar el botón. */
const UNDO_MS = 10_000;

/** true si el foco está en "Deshacer": al irse el aviso hay que darle otro lugar. */
const focusInToast = () => Boolean(document.activeElement?.closest('.map-toast'));
const rescueSoon = () => requestAnimationFrame(rescueFocus);

/**
 * @typedef {{ id: string, text: string, onRetry?: () => void, onClose?: () => void }} MapAlert
 */

export function useNotices() {
  const [notice, show] = useState(/** @type {{ text: string, undo: (() => unknown)|null }|null} */ (null));
  const [alerts, setAlerts] = useState([]);

  useEffect(() => {
    if (!notice) return undefined;
    const t = setTimeout(() => {
      if (focusInToast()) rescueSoon();
      show(null);
    }, notice.undo ? UNDO_MS : NOTICE_MS);
    return () => clearTimeout(t);
  }, [notice]);

  /** Un aviso que se quita solo. Con `undo` lleva el botón "Deshacer". */
  const setNotice = useCallback((text, undo = null) => show(text ? { text, undo } : null), []);
  const undoNotice = useCallback(() => {
    const rescue = focusInToast();
    show(null);
    const done = Promise.resolve(notice?.undo?.());
    if (!rescue) return;
    rescueSoon();
    done.finally(rescueSoon); // lo que se deshizo pudo cambiar el panel
  }, [notice]);

  const closeAlert = useCallback((id) => setAlerts((list) => (list.some((a) => a.id === id) ? list.filter((a) => a.id !== id) : list)), []);

  /**
   * Deja un aviso de algo que falló.
   * @param {string} id     uno por cosa: un fallo nuevo reemplaza al anterior
   * @param {string} what   qué falló: "No se pudo borrar el marcador"
   * @param {any} err
   * @param {() => void} [onRetry]
   */
  const fail = useCallback((id, what, err, onRetry) => {
    setAlerts((list) => [...list.filter((a) => a.id !== id), { id, text: `${what}: ${err?.message ?? err}`, onRetry }]);
  }, []);

  /**
   * Hace algo que puede fallar. Si falla, deja un aviso con "Reintentar"; si sale bien,
   * quita el que hubiera.
   * @param {string} id
   * @param {string} what
   * @param {() => Promise<unknown>} job
   * @returns {Promise<boolean>}
   */
  const attempt = useCallback(
    async (id, what, job) => {
      try {
        await job();
        closeAlert(id);
        return true;
      } catch (err) {
        fail(id, what, err, () => attempt(id, what, job));
        return false;
      }
    },
    [closeAlert, fail],
  );

  return { notice, setNotice, undoNotice, alerts, closeAlert, fail, attempt };
}
