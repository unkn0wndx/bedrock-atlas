// La herramienta abierta en el mapa: cómo cambia con cada clic, lo que calcula y lo que se
// mueve el mapa. No sabe de ninguna en particular: qué hay y cómo cambian sus puntos está en
// map-tools.mjs; lo que calculan, dibujan y resumen, en tool-views.mjs; sus paneles, en
// ToolPanel.jsx.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useBackHandler } from '../../components/back-button.js';
import { pickPoint, startTool, toolAfterDimChange, toolAfterMenu, typePoint } from '../../map/map-tools.mjs';
import { TOOL_VIEWS } from '../../map/tool-views.mjs';
import { movePoint } from '../../map/measure.mjs';
import { inRect } from '../../map/view.mjs';

/**
 * @param {{
 *   dim: 'overworld'|'nether'|'end',
 *   portals: import('../../../../core/tools/nether.mjs').KnownPortal[],
 *   camera: ReturnType<typeof import('./use-map-camera.js').useMapCamera>,
 *   viewRect: import('../../map/view.mjs').Rect|null,
 *   covered: boolean,
 *   placeInfo: (p: { x: number, z: number }) => import('../../map/map-tools.mjs').PlaceInfo,
 *   detailOpen: boolean,
 *   onCloseDetail: () => void,
 *   onBegin: () => void,
 * }} opts
 *   covered: el panel puede tapar parte del mapa. placeInfo: qué hay en un punto tocado.
 *   detailOpen: encima de la herramienta se ve el detalle de un pin. onBegin: al abrir una
 *   (o darle un punto desde el menú) se quita la selección y se cierran los menús.
 */
export function useMapTool({ dim, portals, camera, viewRect, covered, placeInfo, detailOpen, onCloseDetail, onBegin }) {
  const [tool, setTool] = useState(null);
  const view = tool ? TOOL_VIEWS[tool.id] : null;
  const result = useMemo(() => (tool ? TOOL_VIEWS[tool.id].result?.(tool, { portals }) ?? null : null), [tool, portals]);
  const shapes = useMemo(() => (tool ? TOOL_VIEWS[tool.id].shapes?.(tool, result, dim) ?? null : null), [tool, result, dim]);

  const begin = useCallback(
    (id) => {
      onBegin();
      setTool(startTool(id));
    },
    [onBegin],
  );
  const end = useCallback(() => setTool(null), []);

  // Esc, Atrás y cerrar: si encima de la herramienta se ve el detalle de un pin, se vuelve a
  // ella; si no, se cierra.
  const cancel = useCallback(() => {
    if (detailOpen) onCloseDetail();
    else end();
  }, [detailOpen, onCloseDetail, end]);
  useBackHandler(Boolean(tool), cancel);
  // Si el foco está en el mapa, MapView ya atendió Esc.
  useEffect(() => {
    if (!tool) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.target.closest?.('dialog, input, textarea, select')) return;
      cancel();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [tool, cancel]);

  // Un clic o toque en el mapa mientras la herramienta espera un punto.
  const waiting = tool?.waiting ?? null;
  const pick = useMemo(
    () => (waiting ? { onPick: (p, info) => setTool((t) => pickPoint(t, p, dim, info?.markerId ? info : placeInfo(p))) } : null),
    [waiting, dim, placeInfo],
  );
  const measure = useMemo(
    () =>
      tool?.id === 'measure'
        ? { points: tool.points, onMove: (i, p) => setTool((t) => (t?.id === 'measure' ? { ...t, points: movePoint(t.points, i, p) } : t)) }
        : null,
    [tool],
  );

  /** Una opción del menú del punto (map-tools.mjs). */
  const fromMenu = (itemId, p) => {
    onBegin();
    setTool((t) => toolAfterMenu(t, itemId, p, dim, p.markerId ? { markerId: p.markerId } : placeInfo(p)));
  };

  // Lo que la herramienta quiere mostrar en cuanto tiene resultado (el chunk de slimes).
  const focus = view?.focus?.(tool, result) ?? null;
  const showFocus = () => {
    if (focus) camera.fit(focus.points, { minBpp: focus.minBpp, maxBpp: focus.maxBpp });
  };
  useEffect(() => {
    if (focus) showFocus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.key]);

  /** X y Z escritas en el panel. Si lo escrito no se ve, el mapa se mueve hasta ahí. */
  const type = (key, p) => {
    setTool((t) => typePoint(t, key, p));
    const points = p ? view?.viewPoints?.(typePoint(tool, key, p), dim) ?? [] : [];
    if (!points.length || (!covered && viewRect && points.every((q) => inRect(viewRect, q.x, q.z)))) return;
    if (points.length > 1) camera.fit(points);
    else camera.centerOn(points[0].x, points[0].z);
  };

  return {
    tool,
    setTool,
    result,
    shapes,
    summary: view ? view.summary(tool, result, dim) : null,
    /** 'wait' si espera un punto, 'ready' si no, null sin herramienta. */
    stage: tool ? (tool.waiting ? 'wait' : 'ready') : null,
    begin,
    end,
    cancel,
    pick,
    measure,
    fromMenu,
    type,
    showFocus,
    changeDim: useCallback((next) => setTool((t) => toolAfterDimChange(t, next)), []),
  };
}
