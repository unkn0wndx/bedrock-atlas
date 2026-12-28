// "Medida del juego", en el panel de "Zonas": hasta dónde llega un Faro, la simulación, una aldea… Se elige una,
// se contesta una pregunta y se dice dónde va. Las medidas están en ui/src/map/zone-templates.mjs; los estilos,
// en zones.css.

import { useEffect, useId, useRef, useState } from 'react';
import { calmBehavior } from '../../components/calm-scroll.js';
import { Icon } from '../../map/icons.jsx';
import { templateSize, templatesFor } from '../../map/zone-templates.mjs';
import { applyTemplate, placeTemplate, toHand } from '../../map/zone-tool.mjs';
import { t } from '../../../../core/i18n/index.mjs';
import '../tools/tools.css';
import ToolPointFields from './ToolPointFields.jsx';

function Cards({ tool, onPick }) {
  const current = tool.template ? templateSize(tool.template).template.id : null;
  return (
    <div className="zone-block">
      <p className="map-zone-hint">{tool.zone ? t('Elige qué quieres ver. Se pone en el mismo lugar.') : t('Elige qué quieres ver. Se pone en medio del mapa y después la mueves.')}</p>
      <div className="zone-cards" role="group" aria-label={t('Medidas del juego')}>
        {templatesFor(tool.dim).map((template) => (
          <button key={template.id} type="button" className="zone-card" aria-pressed={template.id === current} onClick={() => onPick(template)}>
            <Icon name={template.icon} size={32} art={32} />
            {template.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * @param {Pick<Parameters<typeof import('./ZoneToolPanel.jsx').default>[0], 'tool'|'touch'|'me'|'centerOfView'|'onChange'>} props
 */
export default function ZoneByGame({ tool, touch, me, centerOfView, onChange }) {
  const id = useId();
  const [choosing, setChoosing] = useState(false);
  const rootRef = useRef(null);
  const focusRef = useRef(false);
  const chosen = tool.template ? templateSize(tool.template) : null;
  const cards = !chosen || choosing;

  // El botón que se tocó ya no está: el foco pasa a lo que quedó en su lugar. En el teléfono el panel además se
  // desliza, para que la pregunta no quede tapada por "Guardar zona".
  useEffect(() => {
    if (!focusRef.current) return;
    focusRef.current = false;
    (rootRef.current?.querySelector('[aria-pressed="true"]') ?? rootRef.current?.querySelector('button'))?.focus({ preventScroll: true });
    rootRef.current?.scrollIntoView({ block: 'nearest', behavior: calmBehavior() });
  }, [cards]);

  function pick(template) {
    focusRef.current = true;
    setChoosing(false);
    if (chosen?.template.id !== template.id) onChange((prev) => applyTemplate(prev, template.sizes[0].id, centerOfView()));
  }

  if (cards) {
    return (
      <div ref={rootRef} className="zone-game">
        <Cards tool={tool} onPick={pick} />
      </div>
    );
  }
  const { template } = chosen;
  return (
    <div ref={rootRef} className="zone-game">
      <div className="zone-game-head">
        <Icon name={template.icon} size={32} art={32} />
        <strong>{template.label}</strong>
        <button
          type="button"
          className="map-btn-ghost"
          onClick={() => {
            focusRef.current = true;
            setChoosing(true);
          }}
        >
          {t('Cambiar||medida')}
        </button>
      </div>

      {template.ask && (
        <div className="zone-block" role="group" aria-labelledby={`${id}-ask`}>
          <span id={`${id}-ask`} className="zone-ask">
            {template.ask}
          </span>
          <div className="zone-chips">
            {template.sizes.map((size) => (
              <button key={size.id} type="button" className="zone-chip" aria-pressed={tool.template === size.id} onClick={() => onChange((prev) => applyTemplate(prev, size.id, centerOfView()))}>
                {size.label}
              </button>
            ))}
          </div>
        </div>
      )}
      <p className="zone-says" aria-live="polite">
        {chosen.hint}
      </p>

      <div className="zone-block" role="group" aria-labelledby={`${id}-place`}>
        <span id={`${id}-place`} className="map-label">
          {t('Dónde va')}
        </span>
        <p id={`${id}-how`} className="map-zone-hint">
          {chosen.place ?? template.place} {touch ? t('Toca el mapa, o escribe sus coordenadas.') : t('Haz clic en el mapa, o escribe sus coordenadas.')}
        </p>
        <ToolPointFields point={tool.center} describedBy={`${id}-how`} onType={(p) => p && onChange((prev) => placeTemplate(prev, p, true))} />
        {me && (
          <button type="button" className="map-btn-secondary" onClick={() => onChange((prev) => placeTemplate(prev, me, true))}>
            <Icon name="here" size={24} art={16} />
            {t('Ponerla donde estoy')}
          </button>
        )}
      </div>

      <button type="button" className="zone-link" onClick={() => onChange(toHand)}>
        {t('Cambiarle la forma a mano')}
      </button>
    </div>
  );
}
