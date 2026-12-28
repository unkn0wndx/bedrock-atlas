// La herramienta abierta en el mapa: cómo cambia con cada clic, lo que calcula y lo que se
// mueve el mapa. No sabe de ninguna en particular: qué hay y cómo cambian sus puntos está en
// map-tools.mjs; lo que calculan, dibujan y resumen, en tool-views.mjs; sus paneles, en
// ToolPanel.jsx.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useBackHandler } from '../../components/back-button.js';
import { pickPoint, startTool, toolAfterDimChange, toolAfterMenu, typePoint } from '../../map/map-tools.mjs';
import { TOOL_VIEWS } from '../../map/tool-views.mjs';
import { movePoint } from '../../map/measure.mjs';
import { inRect } from '../../map/view.mjs';
import { SHEET_HALF_SHOWN } from './layout.js';
import { useToolSearch } from './use-tool-search.js';

/**
 * @param {{
 *   dim: 'overworld'|'nether'|'end',
 *   client: import('../../map/engine-client.mjs').EngineClient|null,
 *   world: { world: { seed: string, genVersion: string }, portals: object[], worldMarkers: object[], marks: Map<string, object>, orphanKeys: Set<string> },
 *   saved: () => Record<string, object>,
 *   camera: ReturnType<typeof import('./use-map-camera.js').useMapCamera>,
 *   viewRect: import('../../map/view.mjs').Rect|null,
 *   covered: boolean,
 *   placeInfo: (p: { x: number, z: number }) => import('../../map/map-tools.mjs').PlaceInfo,
 *   detailOpen: boolean,
 *   onCloseDetail: () => void,
 *   onBegin: () => void,
 * }} opts
 *   world: lo que hay en el mundo, para los cálculos (ctx en tool-views.mjs); que no cambie en
 *   cada render. saved: con lo que abre cada herramienta (startTool).
 *   covered: el panel puede tapar parte del mapa. placeInfo: qué hay en un punto tocado.
 *   detailOpen: encima de la herramienta se ve el detalle de un pin. onBegin: al abrir una
 *   (o darle un punto desde el menú) se quita la selección y se cierran los menús.
 */
export function useMapTool({ dim, client, world, saved, camera, viewRect, covered, placeInfo, detailOpen, onCloseDetail, onBegin }) {
  const [tool, setTool] = useState(null);
  const view = tool ? TOOL_VIEWS[tool.id] : null;
  const base = useMemo(() => ({ ...world, dim, search: null }), [world, dim]);
  const request = view?.search?.request(tool, base) ?? null;
  const finder = useToolSearch(client, view?.search?.run ?? null, request, (search) => view.search.more(tool, { ...base, search }));
  const ctx = useMemo(() => ({ ...base, search: finder.search }), [base, finder.search]);
  const result = useMemo(() => (tool ? TOOL_VIEWS[tool.id].result?.(tool, ctx) ?? null : null), [tool, ctx]);
  const shapes = useMemo(() => {
    const { shapes: draw, step } = tool ? TOOL_VIEWS[tool.id] : {};
    const list = draw?.(tool, result, dim) ?? null;
    return step && list ? list.map((s) => (s.step === undefined ? s : { ...s, onTap: () => setTool((prev) => step(prev, s.step)) })) : list;
  }, [tool, result, dim]);

  const savedRef = useRef(saved);
  savedRef.current = saved;
  /** Abre una herramienta. `change` la ajusta al abrir (map-intent.mjs). */
  const begin = useCallback(
    (id, change) => {
      onBegin();
      const open = startTool(id, savedRef.current()[id]);
      setTool(open && change ? change(open) : open);
    },
    [onBegin],
  );
  const end = useCallback(() => setTool(null), []);

  // Esc, Atrás y cerrar: si encima de la herramienta se ve el detalle de un pin, se vuelve a
  // ella; si no, se cierra. "Zonas" primero cancela lo que se está dibujando.
  const cancel = useCallback(() => {
    if (detailOpen) onCloseDetail();
    else setTool((t) => (t && TOOL_VIEWS[t.id].cancel?.(t)) ?? null);
  }, [detailOpen, onCloseDetail]);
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
    () => (waiting ? { onPick: (p, info) => setTool((t) => pickPoint(t, p, dim, info?.markerId ? info : { ...info, ...placeInfo(p) })) } : null),
    [waiting, dim, placeInfo],
  );
  const measure = useMemo(
    () =>
      tool?.id === 'measure'
        ? { points: tool.points, onMove: (i, p) => setTool((t) => (t?.id === 'measure' ? { ...t, points: movePoint(t.points, i, p) } : t)) }
        : null,
    [tool],
  );

  /** La zona que se dibuja, para el mapa (MapView.jsx). */
  const draw = useMemo(() => (tool?.id === 'zone' ? { tool, onChange: (fn) => setTool((t) => (t?.id === 'zone' ? fn(t) : t)) } : null), [tool]);

  /** Una opción del menú del punto (map-tools.mjs). */
  const fromMenu = (itemId, p) => {
    onBegin();
    const info = p.markerId ? { markerId: p.markerId } : placeInfo(p);
    const open = savedRef.current();
    setTool((t) => toolAfterMenu(t, itemId, p, dim, info, open));
  };

  // Lo que la herramienta quiere mostrar en cuanto tiene resultado (el chunk de slimes, lo más
  // cercano). Un solo punto se centra sin cambiar el acercamiento.
  const focus = view?.focus?.(tool, result, dim) ?? null;
  const showFocus = () => {
    if (!focus) return;
    const [first, ...others] = focus.points;
    if (others.length) camera.fit(focus.points, { minBpp: focus.minBpp, maxBpp: focus.maxBpp });
    else {
      camera.centerOn(first.x, first.z);
      camera.reveal(first.x, first.z);
    }
  };
  useEffect(() => {
    if (!focus) return;
    if (focus.fits && viewRect) {
      const { z0, z1 } = viewRect;
      if (focus.fits(covered ? { ...viewRect, z1: z0 + (z1 - z0) * (1 - SHEET_HALF_SHOWN) } : viewRect)) return;
    }
    if (focus.onlyIfHidden && !covered && viewRect && focus.points.every((p) => inRect(viewRect, p.x, p.z))) return;
    showFocus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.key]);

  /** X y Z escritas en el panel. Si lo escrito no se ve, el mapa se mueve hasta ahí. */
  const type = (key, p) => {
    setTool((t) => typePoint(t, key, p, dim));
    const points = p ? view?.viewPoints?.(typePoint(tool, key, p, dim), dim) ?? [] : [];
    if (!points.length || (!covered && viewRect && points.every((q) => inRect(viewRect, q.x, q.z)))) return;
    if (points.length > 1) camera.fit(points);
    else camera.centerOn(points[0].x, points[0].z);
  };

  return {
    tool,
    setTool,
    result,
    /** La búsqueda por partes (use-tool-search.js), si la herramienta tiene una. */
    finder,
    shapes,
    summary: view ? view.summary(tool, result, dim) : null,
    /** 'wait' si lo que sigue es en el mapa, 'ready' si es en el panel, null sin herramienta. */
    stage: tool ? ((view.needsMap ? view.needsMap(tool) : tool.waiting) ? 'wait' : 'ready') : null,
    begin,
    end,
    cancel,
    pick,
    measure,
    draw,
    fromMenu,
    type,
    showFocus,
    changeDim: useCallback((next) => setTool((t) => toolAfterDimChange(t, next)), []),
  };
}
