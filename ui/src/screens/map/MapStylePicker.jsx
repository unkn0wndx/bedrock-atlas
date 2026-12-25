// "Estilo del mapa", arriba en el panel de filtros: Biomas, Relieve o Real (map-style.mjs). Con mapa
// real dice de cuándo es la copia y, donde se puede leer otra, ofrece actualizarlo.

import { useId } from 'react';
import { formatDate } from '../../components/format.js';
import { PixelIcon } from '../../map/icons.jsx';
import { LAYER_PIXEL_ICONS } from '../../map/pixel-icons.mjs';
import { perLanguage, t } from '../../../../core/i18n/index.mjs';

const STYLES = perLanguage(() => ({
  biomes: { label: t('Biomas'), hint: t('Un color por bioma') },
  terrain: { label: t('Relieve'), hint: t('Montañas y costas') },
  real: { label: t('Real'), hint: t('Como se ve en el juego') },
}));

/**
 * @param {{
 *   styles: import('../../map/map-style.mjs').MapStyle[],
 *   value: import('../../map/map-style.mjs').MapStyle,
 *   onChange: (style: import('../../map/map-style.mjs').MapStyle) => void,
 *   readAt?: string|null,
 *   onUpdate?: () => void,
 * }} props
 *   readAt: cuándo se leyó la copia del mapa real. onUpdate: leer otra; sin él no hay botón
 */
export default function MapStylePicker({ styles, value, onChange, readAt = null, onUpdate }) {
  const id = useId();
  return (
    <div className="map-filter-section">
      <h3 id={`${id}-title`} className="map-filter-title">
        {t('Estilo del mapa')}
      </h3>
      <div className="map-styles" role="radiogroup" aria-labelledby={`${id}-title`}>
        {styles.map((style) => {
          const { label, hint } = STYLES()[style];
          return (
            <label key={style} className="map-style">
              <input type="radio" className="map-sr-only" name={id} checked={value === style} onChange={() => onChange(style)} />
              <span className="map-toggle-icon" aria-hidden="true">
                <PixelIcon rows={LAYER_PIXEL_ICONS[style]} size={32} />
              </span>
              <span className="map-toggle-text">
                <span className="map-toggle-label">{label}</span>
                <span className="map-toggle-hint">{hint}</span>
              </span>
            </label>
          );
        })}
      </div>
      {readAt && (
        <div className="map-style-copy">
          <span>{t('Copia leída el {date}', { date: formatDate(readAt) })}</span>
          {onUpdate && (
            <button type="button" className="map-btn-ghost" onClick={onUpdate}>
              {t('Actualizar mapa real')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
