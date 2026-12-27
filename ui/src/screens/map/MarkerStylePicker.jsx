// Elegir el color y el ícono de un marcador (en el diálogo y en el panel del marcador).
// Son botones de opción nativos (escondidos): Tab entra al grupo y las flechas cambian.
// "Automático" (null) usa el color y el ícono de la categoría (marker-style.mjs).

import { Fragment, useId } from 'react';
import { MarkerIconArt } from '../../map/MarkerBadge.jsx';
import { MARKER_ICONS, MARKER_ICON_GROUPS } from '../../map/marker-icons.mjs';
import { MARKER_COLORS, markerColorHex, markerIconId } from '../../map/marker-style.mjs';
import { currentLocale, t } from '../../../../core/i18n/index.mjs';

/**
 * @param {{ value: string|null, category: string, onChange: (color: string|null) => void, legend?: string }} props
 */
export function ColorPicker({ value, category, onChange, legend = t('Color') }) {
  const name = useId();
  const auto = markerColorHex(null, category);
  return (
    <fieldset className="marker-picker">
      <legend>{legend}</legend>
      <div className="marker-swatches">
        <label className="marker-opt marker-opt-auto" title={t('Automático: el de la categoría')}>
          <input type="radio" className="map-sr-only" name={name} checked={value === null} onChange={() => onChange(null)} />
          <span className="marker-opt-face">
            <span className="marker-swatch" style={{ '--swatch': auto }} aria-hidden="true" />
            {t('Automático')}
          </span>
        </label>
        {MARKER_COLORS().map((c) => (
          <label key={c.id} className="marker-opt" title={c.label}>
            <input type="radio" className="map-sr-only" name={name} checked={value === c.id} onChange={() => onChange(c.id)} />
            <span className="marker-opt-face">
              <span className="marker-swatch" style={{ '--swatch': c.hex }} aria-hidden="true" />
              <span className="map-sr-only">{c.label}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * Los propios primero y después los de las estructuras y capas del mapa, con su título. Es un solo
 * grupo de opciones: las flechas pasan de unos a otros.
 * @param {{ value: string|null, category: string, onChange: (icon: string|null) => void }} props
 */
export function IconPicker({ value, category, onChange }) {
  const name = useId();
  const auto = markerIconId(null, category);
  return (
    <fieldset className="marker-picker">
      <legend>{t('Ícono')}</legend>
      <div className="marker-icons-grid">
        <label className="marker-opt marker-opt-auto" title={t('Automático: {label}, el de la categoría', { label: MARKER_ICONS()[auto].label.toLocaleLowerCase(currentLocale()) })}>
          <input type="radio" className="map-sr-only" name={name} checked={value === null} onChange={() => onChange(null)} />
          <span className="marker-opt-face">
            <MarkerIconArt icon={auto} size={16} />
            {t('Automático')}
          </span>
        </label>
        {MARKER_ICON_GROUPS().map((group) => (
          <Fragment key={group.id}>
            {group.label && <p className="marker-icons-title">{group.label}</p>}
            {group.icons.map((id) => (
              <label key={id} className="marker-opt marker-opt-icon" title={MARKER_ICONS()[id].label}>
                <input type="radio" className="map-sr-only" name={name} checked={value === id} onChange={() => onChange(id)} />
                <span className="marker-opt-face">
                  <MarkerIconArt icon={id} size={32} />
                  <span className="map-sr-only">{MARKER_ICONS()[id].label}</span>
                </span>
              </label>
            ))}
          </Fragment>
        ))}
      </div>
    </fieldset>
  );
}
