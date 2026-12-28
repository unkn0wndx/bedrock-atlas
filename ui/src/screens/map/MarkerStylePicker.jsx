// Elegir el color y el ícono de un marcador (en el diálogo y en el panel del marcador).
// Son botones de opción nativos (escondidos): Tab entra al grupo y las flechas cambian.
// "Automático" (null) usa el color y el ícono de la categoría (marker-style.mjs).
// En el diálogo van plegados en un renglón (StyleToggle) que muestra cómo queda el pin: son 64 opciones, y casi
// siempre basta con las de la categoría.

import { Fragment, useEffect, useId, useRef } from 'react';
import { calmBehavior } from '../../components/calm-scroll.js';
import { markerLookText } from '../../map/detail-text.mjs';
import { Icon } from '../../map/icons.jsx';
import { MarkerIconArt, MarkerPinShape } from '../../map/MarkerBadge.jsx';
import { MARKER_ICONS, MARKER_ICON_GROUPS } from '../../map/marker-icons.mjs';
import { MARKER_COLORS, markerColorHex, markerIconId } from '../../map/marker-style.mjs';
import { currentLocale, t } from '../../../../core/i18n/index.mjs';

/** @typedef {{ color: string|null, icon: string|null }} MarkerChoice */

/**
 * El renglón que abre y cierra las opciones, con el pin como va a quedar.
 * @param {{ value: MarkerChoice, category: string, open: boolean, controls: string, onToggle: () => void }} props
 */
export function StyleToggle({ value, category, open, controls, onToggle }) {
  return (
    <button type="button" className="marker-style-toggle" aria-expanded={open} aria-controls={open ? controls : undefined} onClick={onToggle}>
      <MarkerPinShape marker={{ category, ...value }} />
      <span className="marker-style-text">
        <span>{t('Color e ícono')}</span>
        <small>{markerLookText({ category, ...value })}</small>
      </span>
      <Icon name={open ? 'up' : 'down'} size={18} />
    </button>
  );
}

/** Lo que abre StyleToggle. @param {{ id: string, value: MarkerChoice, category: string, onChange: (value: MarkerChoice) => void }} props */
export function StyleOptions({ id, value, category, onChange }) {
  const ref = useRef(null);
  // Su renglón es lo último del diálogo: sin deslizarlo, lo que se abre no se vería.
  useEffect(() => {
    ref.current.scrollIntoView({ block: 'nearest', behavior: calmBehavior() });
  }, []);
  return (
    <div ref={ref} id={id} className="marker-style-options">
      <ColorPicker value={value.color} category={category} onChange={(color) => onChange({ ...value, color })} />
      <IconPicker value={value.icon} category={category} onChange={(icon) => onChange({ ...value, icon })} />
    </div>
  );
}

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
