// "Marcar varias" en el panel de herramientas (ToolPanel.jsx): junta lo elegido con lo que se ve en el
// mapa y hace lo que piden los botones y el teclado.

import { useEffect, useMemo, useRef } from 'react';
import { MAX_ROUTE_STOPS } from '../../../../core/tools/route.mjs';
import { formatNumber, tn } from '../../../../core/i18n/index.mjs';
import { NO_PICKS, addPicks, clearPicks, dropPicks, dropType, invertPicks, onlyUncheckedPicks, pickCopyText, pickOffers, pickRouteStops, pickSight, restorePicks } from '../../map/pick-tool.mjs';
import PickToolPanel from './PickToolPanel.jsx';

/** Donde se escribe, Ctrl+A elige el texto. */
const WRITING = 'dialog, input, textarea, select';

/**
 * @param {{ session: ReturnType<typeof import('./use-map-tool.js').useMapTool>, data: object }} props
 *   data, además de lo de ToolPanel.jsx:
 *     seen                     { items, rect }: las estructuras que de verdad se ven y su área (seenItems y seenRect)
 *     farTypes                 los tipos que solo se dibujan más de cerca
 *     marksReady               ya se leyeron las marcas de esta dimensión
 *     routeStops()             los lugares que ya tiene la ruta de esta dimensión
 *     onMarkPicked(items, status)  les pone el estado, con "Deshacer" (use-pick-marks.js)
 *     onAddToRoute(stops, said)    abre la ruta con esos lugares; said: lo que hay que avisar, o null
 */
export default function PickTool({ session, data }) {
  const { tool, setTool, end } = session;
  const result = session.result ?? NO_PICKS;
  const { dim, center, seen, farTypes, marksReady } = data;
  const offers = useMemo(() => pickOffers(tool, seen.items), [tool, seen]);
  const sight = useMemo(() => pickSight(result.items, seen.items, seen.rect, farTypes), [result, seen, farTypes]);
  const change = (fn, ...args) => setTool((prev) => fn(prev, ...args));
  const addAll = () => change(addPicks, seen.items, center);

  const addAllRef = useRef(addAll);
  addAllRef.current = addAll;
  useEffect(() => {
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'a' || e.target.closest?.(WRITING)) return;
      e.preventDefault();
      addAllRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  function toRoute() {
    const { stops, left } = pickRouteStops(result.items, data.routeStops());
    const said = left ? tn(left, 'En la ruta caben {max} lugares: quedó {n} fuera.', 'En la ruta caben {max} lugares: quedaron {n} fuera.', { n: formatNumber(left), max: MAX_ROUTE_STOPS }) : null;
    data.onAddToRoute(stops, said);
  }

  return (
    <PickToolPanel
      tool={tool}
      result={result}
      seen={{ count: seen.items.length, unchecked: seen.items.filter((it) => it.status === 'unchecked').length, offers }}
      sight={sight}
      touch={data.touch}
      ready={marksReady}
      onAll={addAll}
      onUnchecked={() => change(onlyUncheckedPicks, result.items, seen.items, center)}
      onInvert={() => change(invertPicks, seen.items, center)}
      onAddType={(type) => change(addPicks, seen.items.filter((it) => it.type === type), center)}
      onDropType={(type) => change(dropType, type)}
      onClear={() => change(clearPicks)}
      onRestore={() => change(restorePicks)}
      onShowUnseen={() => data.onShowPoints(dim, result.items)}
      onDropUnseen={() => change(dropPicks, sight.unseen)}
      onDim={(next) => data.onDim(next)}
      onMark={(status) => data.onMarkPicked(result.items, status)}
      onRoute={toRoute}
      onCopy={() => data.onCopy(pickCopyText(result.items), tn(result.items.length, 'Coordenadas de {n} estructura copiadas', 'Coordenadas de {n} estructuras copiadas', { n: formatNumber(result.items.length) }))}
      onClose={end}
    />
  );
}
