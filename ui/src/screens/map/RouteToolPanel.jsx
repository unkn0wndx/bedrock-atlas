// Panel de "Ruta de exploración": los lugares en el orden de caminar menos, cuánto falta para cada uno y
// los que ya visitaste. Cálculos y textos en ui/src/map/route-tool.mjs.

import { useId } from 'react';
import { MAX_ROUTE_STOPS } from '../../../../core/tools/index.mjs';
import Switch from '../../components/Switch.jsx';
import { MarkerChip } from '../../map/MarkerBadge.jsx';
import { PinImage } from '../../map/PinImage.jsx';
import { Icon } from '../../map/icons.jsx';
import { routeTotalText } from '../../map/route-tool.mjs';
import { toward } from '../../map/tool-text.js';
import { axis, blocksText } from './ItemButton.jsx';
import { rescueFocus } from './rescue-focus.js';
import ToolOrigin from './ToolOrigin.jsx';
import ToolPanelHead from './ToolPanelHead.jsx';
import { formatNumber, t, tn } from '../../../../core/i18n/index.mjs';

function PlaceIcon({ place }) {
  if (place.item) return <PinImage look={place.item} />;
  if (place.marker) return <MarkerChip marker={place.marker} />;
  return (
    <span className="map-zone-marker">
      <Icon name="target" size={18} />
    </span>
  );
}

/** El botón que se tocó desaparece con su renglón: el foco va al título del panel. */
const andRescue = (fn) => () => {
  fn();
  setTimeout(rescueFocus, 0);
};

function Step({ place, number, onShow, onGo, onVisited, onRemove }) {
  const coords = `${axis('X', place.x)} · ${axis('Z', place.z)}`;
  const { travel } = place;
  // Hacia dónde, solo en el siguiente: en los demás no cabe, y todavía no hace falta.
  const far = travel?.distance ? blocksText(travel.distance) : t('Ya estás ahí');
  const away = travel && (number === 1 && travel.distance ? `${far} ${toward(travel.direction)}` : far);
  const visited = {
    'aria-label': t('Ya fui a {name}, {coords}', { name: place.name, coords }),
    onClick: andRescue(() => onVisited(place, true)),
  };
  return (
    <li className="map-route-step" data-next={number === 1 || undefined}>
      <button type="button" className="map-zone-item" onClick={() => onShow(place)}>
        <span className="map-route-number">{number}</span>
        <PlaceIcon place={place} />
        <span className="map-zone-text">
          <span className="map-zone-name">{place.name}</span>
          <span className="map-zone-meta">{away ?? coords}</span>
          {away && <span className="map-zone-meta">{coords}</span>}
        </span>
      </button>
      {number > 1 && (
        <button type="button" className="map-icon-btn" title={t('Ya fui')} {...visited}>
          <Icon name="check" size={18} />
        </button>
      )}
      <button type="button" className="map-icon-btn" aria-label={t('Quitar de la ruta: {name}, {coords}', { name: place.name, coords })} title={t('Quitar de la ruta')} onClick={andRescue(() => onRemove(place))}>
        <Icon name="close" size={18} />
      </button>
      {number === 1 && (
        <span className="map-btn-row">
          <button type="button" className="map-btn-secondary" onClick={() => onGo(place)}>
            <Icon name="here" size={18} />
            {t('Cómo llegar')}
          </button>
          <button type="button" className="map-btn-secondary" {...visited}>
            <Icon name="check" size={18} />
            {t('Ya fui')}
          </button>
        </span>
      )}
    </li>
  );
}

/**
 * @param {{
 *   tool: import('../../map/map-tools.mjs').RouteTool,
 *   result: import('../../map/route-tool.mjs').RouteResult|null,
 *   pending: number,
 *   places: { id: string, label: string }[],
 *   doubt: string|null,
 *   onAddPending: () => void,
 *   onWait: (key: 'stop'|'origin') => void,
 *   onPlace: (id: string) => void,
 *   onTypePoint: (point: { x: number, z: number }|null) => void,
 *   onBack: (back: boolean) => void,
 *   onShow: (place: import('../../map/route-tool.mjs').RoutePlace) => void,
 *   onGo: (place: import('../../map/route-tool.mjs').RoutePlace) => void,
 *   onVisited: (place: import('../../map/route-tool.mjs').RoutePlace, done: boolean) => void,
 *   onRemove: (place: import('../../map/route-tool.mjs').RoutePlace) => void,
 *   onClear: () => void,
 *   onClose: () => void,
 * }} props
 *   pending: lo que falta revisar de lo que se ve y no está en la ruta.
 */
export default function RouteToolPanel({ tool, result, pending, places, doubt, onAddPending, onWait, onPlace, onTypePoint, onBack, onShow, onGo, onVisited, onRemove, onClear, onClose }) {
  const backId = useId();
  const picking = tool.waiting === 'stop';
  const room = MAX_ROUTE_STOPS - tool.stops.length;
  const adding = Math.min(pending, room);
  return (
    <aside className="map-panel map-tool-panel" aria-label={t('Ruta de exploración')}>
      <ToolPanelHead tool="route" onClose={onClose}>
        {t('Elige qué quieres visitar y te digo en qué orden caminas menos.')}
      </ToolPanelHead>
      {doubt && <p className="map-tool-note">{doubt}</p>}

      <div className="map-btn-row">
        <button type="button" className="map-btn-secondary map-tool-pick" aria-pressed={picking} disabled={!room && !picking} onClick={() => onWait('stop')}>
          <Icon name={picking ? 'check' : 'target'} size={18} />
          {picking ? t('Listo') : t('Elegir en el mapa')}
        </button>
        <button type="button" className="map-btn-secondary" disabled={!adding} onClick={onAddPending}>
          <Icon name="plus" size={18} />
          {adding ? tn(adding, 'Agregar {n} sin revisar', 'Agregar {n} sin revisar', { n: formatNumber(adding) }) : t('Agregar lo que falta revisar')}
        </button>
      </div>
      <p className="map-zone-hint" aria-live="polite">
        {picking
          ? t('Toca estructuras, marcadores o cualquier punto. Si tocas otra vez una estructura o un marcador, se quita.')
          : !room
            ? t('Una ruta lleva hasta {max} lugares. Quita alguno para agregar otro.', { max: MAX_ROUTE_STOPS })
            : adding
              ? t('Lo que falta revisar es lo que se ve ahora en el mapa, con tus filtros.')
              : t('No falta revisar nada de lo que se ve. Mueve el mapa o cambia los filtros.')}
      </p>

      {result && (
        <>
          {result.steps.length > 0 ? (
            <div className="map-measure-total map-tool-box" aria-live="polite">
              <span className="map-label">{tn(result.steps.length, 'Falta {n} lugar', 'Faltan {n} lugares', { n: formatNumber(result.steps.length) })}</span>
              <span className="map-tool-walk">{routeTotalText(result)}</span>
              {result.back !== null && <span className="map-measure-other">{t('Con {distance} de regreso al inicio.', { distance: tn(result.back, '{n} bloque', '{n} bloques', { n: formatNumber(result.back) }) })}</span>}
            </div>
          ) : (
            <p className="map-tool-note" role="status">
              {t('¡Listo! Ya fuiste a todos los lugares de esta ruta.')}
            </p>
          )}
          <ol className="map-zone-list map-route-list">
            {result.steps.map((place, i) => (
              <Step key={`${place.stop.x}|${place.stop.z}`} place={place} number={i + 1} onShow={onShow} onGo={onGo} onVisited={onVisited} onRemove={onRemove} />
            ))}
          </ol>
          {result.visited.length > 0 && (
            <details className="map-route-visited">
              <summary>{tn(result.visited.length, 'Ya fuiste a {n} lugar', 'Ya fuiste a {n} lugares', { n: formatNumber(result.visited.length) })}</summary>
              <ul className="map-zone-list">
                {result.visited.map((place) => (
                  <li key={`${place.stop.x}|${place.stop.z}`} className="map-route-done">
                    <button type="button" className="map-zone-item" onClick={() => onShow(place)}>
                      <PlaceIcon place={place} />
                      <span className="map-zone-text">
                        <span className="map-zone-name">{place.name}</span>
                        <span className="map-zone-meta">{`${axis('X', place.x)} · ${axis('Z', place.z)}`}</span>
                      </span>
                    </button>
                    <button type="button" className="map-btn-ghost" onClick={andRescue(() => onVisited(place, false))}>
                      {t('Regresar a la ruta')}
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          )}
          <div className="map-route-back">
            <span id={backId}>{t('Terminar donde empecé')}</span>
            <Switch checked={tool.back} onChange={onBack} labelledBy={backId} disabled={!tool.origin} />
          </div>
        </>
      )}

      <ToolOrigin tool={{ ...tool, waiting: tool.waiting === 'origin' ? 'origin' : null }} places={places} onPlace={onPlace} onTypePoint={onTypePoint} onWait={() => onWait('origin')} />

      <p className="map-tool-note">{t('Las distancias son en línea recta: no cuentan montañas, mar ni cuevas.')}</p>
      <div className="map-btn-row">
        {tool.stops.length > 0 && (
          <button type="button" className="map-btn-ghost" onClick={andRescue(onClear)}>
            {t('Vaciar la ruta')}
          </button>
        )}
        <button type="button" className="map-btn-secondary" onClick={onClose}>
          {t('Terminar')}
        </button>
      </div>
    </aside>
  );
}
