// Recuerda dónde estabas en cada mundo:
// - la dimensión, el centro y el acercamiento, en este equipo (localStorage; view-memory.mjs);
// - lo que tenías elegido, solo mientras la app está abierta (al ir a otra pantalla y volver).

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { VIEWS_KEY, cleanView, parseViews, rememberViews } from '../../map/view-memory.mjs';
import { readStorage, writeStorage } from './storage.js';

/** Mover el mapa no escribe a cada rato: se guarda al quedarse quieto. */
const SAVE_DELAY_MS = 800;

/** Lo elegido en cada mundo: { dim, selection }. */
const lastSelection = new Map();

/**
 * @param {string} worldId
 * @param {string} worldKey  mundo, generación y seed: si cambian, lo elegido ya no aplica
 * @returns {{
 *   dim: string, view: { cx: number, cz: number, bpp: number }|null, selection: object|null,
 *   viewOf: (dim: string) => { cx: number, cz: number, bpp: number }|null,
 *   lastRef: { current: (() => { dim: string, view: object }|null)|null },
 *   remember: (dim: string, view: object) => void,
 *   rememberSelection: (dim: string, selection: object|null) => void,
 *   seeReal: () => boolean,
 * }} dim, view y selection: lo que había al abrir (view es null la primera vez). lastRef: se
 *   llama al salir del mapa para guardar la última vista (null si todavía no hay que guardarla).
 *   seeReal: el mapa real ya se ve; dice si es la primera vez en este equipo
 */
export function useViewMemory(worldId, worldKey) {
  const [start] = useState(() => {
    const place = parseViews(readStorage(VIEWS_KEY))[worldId] ?? { dim: 'overworld', views: {} };
    const last = lastSelection.get(worldKey);
    return { place, selection: last?.dim === place.dim ? last.selection : null };
  });
  const placeRef = useRef(start.place);
  const timerRef = useRef(null);

  const flush = useCallback(() => {
    if (timerRef.current === null) return;
    clearTimeout(timerRef.current);
    timerRef.current = null;
    writeStorage(VIEWS_KEY, JSON.stringify(rememberViews(parseViews(readStorage(VIEWS_KEY)), worldId, placeRef.current, Date.now())));
  }, [worldId]);

  const saveSoon = useCallback(
    (changes) => {
      placeRef.current = { ...placeRef.current, ...changes };
      clearTimeout(timerRef.current);
      timerRef.current = setTimeout(flush, SAVE_DELAY_MS);
    },
    [flush],
  );
  const remember = useCallback(
    (dim, view) => {
      const v = cleanView(view);
      if (v) saveSoon({ dim, views: { ...placeRef.current.views, [dim]: v } });
    },
    [saveSoon],
  );
  const seeReal = useCallback(() => {
    if (placeRef.current.sawReal) return false;
    saveSoon({ sawReal: true });
    return true;
  }, [saveSoon]);

  const viewOf = useCallback((dim) => placeRef.current.views[dim] ?? null, []);
  const rememberSelection = useCallback(
    (dim, selection) => {
      lastSelection.set(worldKey, { dim, selection });
    },
    [worldKey],
  );

  // Al salir del mapa o cerrar la app se guarda lo que falte.
  const lastRef = useRef(null);
  const leave = useCallback(() => {
    const last = lastRef.current?.();
    if (last) remember(last.dim, last.view);
    flush();
  }, [remember, flush]);
  useLayoutEffect(() => leave, [leave]);
  useEffect(() => {
    window.addEventListener('pagehide', leave);
    return () => window.removeEventListener('pagehide', leave);
  }, [leave]);

  const { dim, views } = start.place;
  return { dim, view: views[dim] ?? null, selection: start.selection, viewOf, lastRef, remember, rememberSelection, seeReal };
}
