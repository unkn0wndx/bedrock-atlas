import Select from '../../components/Select.jsx';
import { Icon } from '../../map/icons.jsx';
import { placeOptions } from './select-options.jsx';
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
  return (
    <fieldset className="tools-point">
      <legend>{t('Desde')}</legend>
      {places.length > 0 && (
        <Select
          className="tools-select"
          aria-label={t('Lugar de partida')}
          options={placeOptions(places)}
          value={tool.originId ?? ''}
          placeholder={tool.originId === 'center' ? t('El centro del mapa') : tool.origin ? t('Un punto del mapa') : t('Elige un lugar…')}
          onChange={onPlace}
        />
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
