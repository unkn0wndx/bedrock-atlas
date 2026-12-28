// Panel de "Zonas". Arriba se elige entre dibujarla (ZoneByHand.jsx) y poner una medida del juego (ZoneByGame.jsx);
// abajo, lo que abarca y con qué nombre y color se guarda. Lo que pasa con cada cambio está en
// ui/src/map/zone-tool.mjs.

import { useEffect, useId, useRef, useState } from 'react';
import Select from '../../components/Select.jsx';
import { Icon } from '../../map/icons.jsx';
import { MARKER_COLORS, markerColorHex } from '../../map/marker-style.mjs';
import { MARKER_CATEGORY_LABELS } from '../../map/structure-types.mjs';
import { NAME_MAX } from '../../map/text-limits.mjs';
import { canUndo, clearZone, isChanged, setSource, setZoneInfo, undoStep } from '../../map/zone-tool.mjs';
import { perLanguage, t } from '../../../../core/i18n/index.mjs';
import { ColorPicker } from './MarkerStylePicker.jsx';
import { categoryOptions } from './select-options.jsx';
import ToolPanelHead from './ToolPanelHead.jsx';
import ZoneByGame from './ZoneByGame.jsx';
import ZoneByHand from './ZoneByHand.jsx';
import { ZoneBrief } from './ZoneFacts.jsx';

const WAYS = perLanguage(() => [
  { id: 'hand', label: t('Dibujar la mía') },
  { id: 'game', label: t('Medida del juego') },
]);

/** Lo que quedó sin guardar en otra dimensión. */
const ELSEWHERE = perLanguage(() => ({
  overworld: t('Dejaste una zona sin guardar en la superficie.'),
  nether: t('Dejaste una zona sin guardar en el Nether.'),
  end: t('Dejaste una zona sin guardar en el End.'),
}));

/** El color y la categoría, plegados: casi siempre basta con los que ya trae. */
function Look({ tool, onChange }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const color = MARKER_COLORS().find((one) => one.id === tool.color)?.label ?? t('Automático');
  return (
    <div className="zone-block">
      <button type="button" className="marker-style-toggle zone-look" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>
        <span className="marker-swatch" style={{ '--swatch': markerColorHex(tool.color, tool.category) }} aria-hidden="true" />
        <span className="marker-style-text">
          <span>{t('Color y categoría')}</span>
          <small>{[color, MARKER_CATEGORY_LABELS()[tool.category]].join(' · ')}</small>
        </span>
        <Icon name={open ? 'up' : 'down'} size={18} />
      </button>
      {open && (
        <div id={id} className="zone-form">
          <ColorPicker value={tool.color} category={tool.category} onChange={(next) => onChange((prev) => setZoneInfo(prev, { color: next }))} />
          <div className="zone-size-field">
            <span>{t('Categoría')}</span>
            <Select aria-label={t('Categoría')} options={categoryOptions()} value={tool.category} onChange={(category) => onChange((prev) => setZoneInfo(prev, { category }))} />
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * @param {{
 *   tool: import('../../map/zone-tool.mjs').ZoneTool,
 *   touch: boolean,
 *   me: { x: number, z: number }|null,
 *   inside: ReturnType<typeof import('./use-zone-contents.js').useZoneContents>,
 *   suggested: string,
 *   saving: boolean,
 *   centerOfView: () => { x: number, z: number },
 *   onChange: (fn: (tool: import('../../map/zone-tool.mjs').ZoneTool) => import('../../map/zone-tool.mjs').ZoneTool) => void,
 *   onDim: (dim: string) => void,
 *   onSave: () => void,
 *   onClose: () => void,
 * }} props
 *   suggested: el nombre que se propone (suggestedName). me: dónde estás, si es en esta dimensión
 */
export default function ZoneToolPanel({ tool, touch, inside, me, suggested, saving, centerOfView, onChange, onDim, onSave, onClose }) {
  const { zone, source, editing } = tool;
  const ready = isChanged(tool) && !saving;

  // Con el foco en el mapa o en el panel: Enter guarda, Retroceso quita lo último. Esc lo atiende
  // use-map-tool.js. En un campo o un botón, cada tecla hace lo suyo; en una esquina, Enter también guarda.
  const keysRef = useRef(null);
  keysRef.current = { ready, onSave, onChange };
  useEffect(() => {
    const onKey = (e) => {
      const { ready: can, onSave: save, onChange: put } = keysRef.current;
      if (e.defaultPrevented || e.altKey || e.target.closest?.('dialog, input, textarea, select, [role="listbox"], [role="menu"]')) return;
      const undo = e.key === 'Backspace' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z');
      if (undo) put(undoStep);
      else if (e.key === 'Enter' && can && !e.target.closest?.('button:not(.zone-handle), summary, a')) save(); // i18n: no se ve
      else return;
      e.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return (
    <aside className="map-panel map-tool-panel" aria-label={t('Zonas')}>
      <ToolPanelHead tool="zone" onClose={onClose}>
        {editing ? t('Cambia la forma de “{name}”.', { name: editing.name }) : t('Tu granja, tu territorio o hasta dónde llega algo del juego.')}
      </ToolPanelHead>

      {Object.keys(tool.away).map((dim) => (
        <p key={dim} className="pick-note">
          <span>{ELSEWHERE()[dim]}</span>
          <button type="button" className="map-btn-ghost" onClick={() => onDim(dim)}>
            {t('Ir ahí')}
          </button>
        </p>
      ))}

      <div className="zone-ways" role="group" aria-label={t('Cómo hacerla')}>
        {WAYS().map((way) => (
          <button key={way.id} type="button" aria-pressed={source === way.id} onClick={() => onChange((prev) => setSource(prev, way.id))}>
            {way.label}
          </button>
        ))}
      </div>

      {source === 'hand' ? (
        <ZoneByHand tool={tool} touch={touch} centerOfView={centerOfView} onChange={onChange} />
      ) : (
        <ZoneByGame tool={tool} touch={touch} me={me} centerOfView={centerOfView} onChange={onChange} />
      )}

      {zone && <ZoneBrief zone={zone} inside={inside} />}

      {!editing && zone && (
        <form
          className="zone-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (ready) onSave();
          }}
        >
          <label className="zone-size-field">
            <span>{t('Nombre')}</span>
            <input type="text" value={tool.name ?? ''} maxLength={NAME_MAX} placeholder={suggested} autoComplete="off" onChange={(e) => onChange((prev) => setZoneInfo(prev, { name: e.target.value || null }))} />
          </label>
          <Look tool={tool} onChange={onChange} />
        </form>
      )}

      {(zone || canUndo(tool)) && (
        <div className="zone-actions">
          <button type="button" className="map-btn-secondary zone-undo" disabled={!canUndo(tool)} aria-label={t('Deshacer')} title={t('Deshacer')} onClick={() => onChange(undoStep)}>
            <Icon name="undo" size={18} />
          </button>
          {!editing && zone && (
            <button type="button" className="map-btn-secondary zone-undo" aria-label={t('Quitar lo dibujado')} title={t('Quitar lo dibujado')} onClick={() => onChange(clearZone)}>
              <Icon name="trash" size={18} />
            </button>
          )}
          <button type="button" className="map-btn-primary" disabled={!ready} onClick={onSave}>
            {saving ? t('Guardando…') : editing ? t('Guardar la forma') : t('Guardar zona')}
          </button>
        </div>
      )}
    </aside>
  );
}
