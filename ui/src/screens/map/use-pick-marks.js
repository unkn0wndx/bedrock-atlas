// Ponerles un estado a las de "Marcar varias": todas juntas, con un aviso que dice cuántas cambiaron y
// las puede regresar. Si algo falla, "Reintentar" sigue con las que faltan, sin repetir las que ya
// quedaron. Ese aviso vive fuera de la pantalla: si falla cuando ya saliste del mapa, al volver ahí está.

import { useSyncExternalStore } from 'react';
import { dropMarked, pickAgain, pickDoneText, pickUndoneText, planStatus } from '../../map/pick-tool.mjs';
import { t } from '../../../../core/i18n/index.mjs';

const ALERT = 'pick';

/**
 * Lo que no se pudo guardar, por mundo. `again` recibe las funciones de la pantalla que se ve ahora: la que
 * lo pidió pudo cerrarse.
 * @type {Map<string, { text: string, again: (now: { mark: Function, undo: Function }) => void }>}
 */
const failed = new Map();
const listeners = new Set();
function setFailed(worldId, value) {
  if (value) failed.set(worldId, value);
  else if (!failed.delete(worldId)) return;
  for (const fn of [...listeners]) fn();
}
function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

const without = (items, done) => items.filter((it) => !done.includes(it));

/**
 * @param {{
 *   worldId: string,
 *   saveMarks: (items: object[], patch: object) => Promise<import('../../map/mark-saver.mjs').ManyResult>,
 *   restoreMarks: (items: object[]) => Promise<import('../../map/mark-saver.mjs').ManyResult>,
 *   setTool: (change: (tool: object|null) => object|null) => void,
 *   setNotice: (text: string|null, undo?: (() => unknown)|null) => void,
 *   hiddenOff: boolean,
 * }} opts  hiddenOff: "Oculto" está apagado en Filtros, así que las que se oculten dejan de verse
 * @returns {{ mark: (items: import('../../map/pick-tool.mjs').DimItem[], status: string) => Promise<void>, alert: import('./use-notices.js').MapAlert|null }}
 */
export function usePickMarks({ worldId, saveMarks, restoreMarks, setTool, setNotice, hiddenOff }) {
  const failure = useSyncExternalStore(subscribe, () => failed.get(worldId) ?? null);
  const fail = (what, error, again) => setFailed(worldId, { text: `${what}: ${error?.message ?? error}`, again });

  /** En un reintento, `before` son las que ya habían cambiado y `picked`, todas las que se eligieron. */
  async function mark(items, status, before = [], picked = items) {
    const { change } = planStatus(items, status);
    if (!change.length) return;
    const { done, error } = await saveMarks(change, { status });
    const all = [...before, ...done];
    if (error) {
      setTool((tool) => dropMarked(tool, done));
      const what = done.length ? t('Solo se pudo marcar una parte de las estructuras') : t('No se pudieron marcar las estructuras');
      fail(what, error, (now) => now.mark(without(change, done), status, all, picked));
      return;
    }
    setFailed(worldId, null);
    setTool((tool) => dropMarked(tool, picked));
    setNotice(pickDoneText(status, all.length, hiddenOff), () => undo(all, picked));
  }

  async function undo(items, picked, before = []) {
    const { done, error } = await restoreMarks(items);
    const all = [...before, ...done];
    if (error) {
      fail(t('No se pudieron regresar las estructuras a como estaban'), error, (now) => now.undo(without(items, done), picked, all));
      return;
    }
    setFailed(worldId, null);
    setTool((tool) => pickAgain(tool, picked));
    setNotice(pickUndoneText(all.length));
  }

  return {
    mark: (items, status) => mark(items, status),
    alert: failure && {
      id: ALERT,
      text: failure.text,
      onRetry: () => failure.again({ mark, undo }),
      onClose: () => setFailed(worldId, null),
    },
  };
}
