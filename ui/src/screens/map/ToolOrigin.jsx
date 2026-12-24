import { Icon } from '../../map/icons.jsx';
import ToolPointFields from './ToolPointFields.jsx';
import { t } from '../../../../core/i18n/index.mjs';

/**
 * "Desde" en el panel de una búsqueda ("Lo más cercano", "Dónde hacer mi base"): un lugar de la
 * lista, X y Z escritas, un punto del mapa o el centro.
 * @param {{
 *   tool: { origin: { x: number, z: number }|null, originId: string|null, waiting: string|null },
 *   places: { id: string, label: string }[],
 *   onPlace: (id: string) => void,
 *   onTypePoint: (point: { x: number, z: number }|null) => void,
 *   onWait: () => void,
 * }} props  onPlace: con el id de un lugar o 'center'
 */
export default function ToolOrigin({ tool, places, onPlace, onTypePoint, onWait }) {
  const waiting = Boolean(tool.waiting);
  const inList = places.some((p) => p.id === tool.originId);
  return (
    <fieldset className="tools-point">
      <legend>{t('Desde')}</legend>
      {places.length > 0 && (
        <select className="tools-select" aria-label={t('Lugar de partida')} value={inList ? tool.originId : ''} onChange={(e) => e.target.value && onPlace(e.target.value)}>
          <option value="" disabled>
            {tool.originId === 'center' ? t('El centro del mapa') : tool.origin ? t('Un punto del mapa') : t('Elige un lugar…')}
          </option>
          {places.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      )}
      <ToolPointFields point={tool.origin} onType={onTypePoint} />
      <div className="map-btn-row">
        <button type="button" className="map-btn-secondary map-tool-pick" aria-pressed={waiting} onClick={onWait}>
          <Icon name="target" size={18} />
          {waiting ? t('Toca el mapa…') : t('Elegir en el mapa')}
        </button>
        <button type="button" className="map-btn-secondary map-tool-pick" onClick={() => onPlace('center')}>
          <Icon name="spawn" size={18} />
          {t('Centro del mapa')}
        </button>
      </div>
    </fieldset>
  );
}
