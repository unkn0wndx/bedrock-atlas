// Panel de "Estoy aquí" en el mapa: la X y la Z que ves en el juego (dos campos y Enter), a
// dónde vas y cuánto falta, y guardar el lugar ("Morí aquí" deja una calavera roja). Va en
// lugar del detalle (al lado del mapa o en el panel de abajo). Cálculos y textos en
// ui/src/map/here-tool.mjs. En la PC, de aquí se abre la ventana compañera (ADR 0039).

import { useEffect, useId, useRef, useState } from 'react';
import { atlas } from '../../api/atlas.js';
import { useCapabilities } from '../../api/capabilities.js';
import Select from '../../components/Select.jsx';
import { Icon, StructureIcon } from '../../map/icons.jsx';
import { MarkerChip } from '../../map/MarkerBadge.jsx';
import { DEATH_NOTE, DEATH_STYLE, destName, hereConvertedText, hereDistanceText, hereFromText, hereStepsText, hereTimeText } from '../../map/here-tool.mjs';
import { textFromPoint } from '../../map/map-tools.mjs';
import { DIM_LABELS } from '../../map/structure-types.mjs';
import CoordFields from '../tools/CoordFields.jsx';
import { markerName } from '../../map/tool-text.js';
import '../tools/tools.css';
import { axis } from './ItemButton.jsx';
import HereCompass from './HereCompass.jsx';
import HereFromGame from './HereFromGame.jsx';
import { isTouch } from './is-touch.js';
import { focusToType } from './rescue-focus.js';
import { dimOptions, placeOptions } from './select-options.jsx';
import ToolPanelHead from './ToolPanelHead.jsx';
import { t } from '../../../../core/i18n/index.mjs';

/** Dónde quedó "Tú" cuando se ve otra dimensión. */
function lastPlaceText(me) {
  const coords = `${axis('X', me.x)} · ${axis('Z', me.z)}`;
  if (me.dim === 'nether') return t('Tu última posición es {coords} en el Nether.', { coords });
  if (me.dim === 'end') return t('Tu última posición es {coords} en el End.', { coords });
  return t('Tu última posición es {coords} en la superficie.', { coords });
}

/** Lo mismo que dice este panel, en una ventana chica que se queda encima del juego. */
function CompanionButton() {
  const [error, setError] = useState(null);
  return (
    <div className="map-here-companion">
      <button
        type="button"
        className="map-btn-secondary"
        data-spot="companion"
        onClick={() => {
          setError(null);
          atlas.companion.open().catch((err) => setError(err.message));
        }}
      >
        <Icon name="monitor" size={18} />
        {t('Ventana compañera')}
      </button>
      <p className="map-tool-note" role={error ? 'alert' : undefined}>
        {error ?? t('Chica y siempre encima, para verla junto al juego.')}
      </p>
    </div>
  );
}

/** X y Z de donde estás. Se mandan juntas, con Enter o el botón: así el mapa no salta a medio escribir. */
function HereForm({ me, dim, onHere }) {
  const errorId = useId();
  const formRef = useRef(null);
  // Los campos son de la dimensión que se ve: muestran tu posición solo si estás ahí.
  const shown = me?.dim === dim ? me : null;
  const [text, setText] = useState(() => textFromPoint(shown));
  const [where, setWhere] = useState(dim);
  const [failed, setFailed] = useState(false);

  // "Tú" también cambia por otro lado (el menú del punto).
  const shownKey = `${dim}|${shown?.x}|${shown?.z}`;
  useEffect(() => {
    setText(textFromPoint(shown));
    setWhere(dim);
    setFailed(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownKey]);

  useEffect(() => focusToType(() => formRef.current?.querySelector('input')), []);

  function submit(e) {
    e.preventDefault();
    const point = hereFromText(text);
    setFailed(!point);
    if (!point) return;
    setText(textFromPoint(point));
    onHere(point, where);
    // Con teclado se queda listo para la siguiente posición; con el dedo se quita el teclado
    // para ver el mapa.
    const first = formRef.current.querySelector('input');
    if (isTouch()) document.activeElement?.blur?.();
    else {
      first.focus();
      requestAnimationFrame(() => first.select());
    }
  }

  return (
    <form className="tools-point map-here-form" onSubmit={submit} ref={formRef} noValidate aria-label={t('Dónde estás')}>
      <CoordFields
        x={text.x}
        z={text.z}
        onChange={(field, value) => {
          setText((prev) => ({ ...prev, [field]: value }));
          setFailed(false);
        }}
        describedBy={failed ? errorId : undefined}
      />
      <div className="map-tool-place">
        <Select className="tools-select" aria-label={t('Dimensión donde estás')} options={dimOptions()} value={where} onChange={setWhere} />
        <button type="submit" className="map-btn-primary">
          {me ? t('Actualizar') : t('Ponerme aquí')}
        </button>
      </div>
      {me && me.dim !== dim && (
        <p className="map-tool-note">{lastPlaceText(me)}</p>
      )}
      {failed && (
        <p id={errorId} className="map-field-error" role="alert">
          {t('Escribe X y Z con números enteros, como 120 y -340.')}
        </p>
      )}
    </form>
  );
}

/**
 * @param {{
 *   tool: import('../../map/map-tools.mjs').HereTool,
 *   result: import('../../map/here-tool.mjs').HereResult|null,
 *   dim: 'overworld'|'nether'|'end',
 *   markers: import('../../../../core/api/contract.mjs').Marker[],
 *   saving: boolean,
 *   onHere: (point: { x: number, z: number }, dim: string) => void,
 *   onClear: () => void,
 *   onDest: (marker: import('../../../../core/api/contract.mjs').Marker|null) => void,
 *   onWait: () => void,
 *   onFocus: () => void,
 *   onNether?: () => void,
 *   game?: { read: () => Promise<object|null>, onFound: Function, onBed: Function, onSaveBed: Function }|null,
 *   onSaveMarker: () => void,
 *   onDied: () => void,
 *   onClose: () => void,
 * }} props
 *   markers: los de todas las dimensiones, para elegir a dónde vas. onNether: el atajo por el Nether con
 *   el mismo camino; sin él, ahí no sirve. game: leer dónde te quedaste (HereFromGame.jsx), si el mundo es de esta PC.
 */
export default function HereToolPanel({ tool, result, dim, markers, saving, onHere, onClear, onDest, onWait, onFocus, onNether, game = null, onSaveMarker, onDied, onClose }) {
  const { me, dest } = tool;
  const waiting = tool.waiting === 'dest';
  const marker = dest?.markerId ? markers.find((m) => m.id === dest.markerId) ?? null : null;
  const converted = result ? hereConvertedText(result, me) : null;
  const { companion } = useCapabilities();
  return (
    <aside className="map-panel map-tool-panel" aria-label={t('Estoy aquí')}>
      <ToolPanelHead tool="here" onClose={onClose}>
        {game ? t('Se lee del juego, o la escribes tú.') : t('Escribe la X y la Z que ves en el juego.')}
      </ToolPanelHead>

      <HereForm me={me} dim={dim} onHere={onHere} />
      {game && <HereFromGame {...game} me={me} dest={dest} markers={markers} onHere={onHere} />}

      {result && (
        <div className="map-measure-total map-tool-box" aria-live="polite">
          <span className="map-label">{t('Hasta {name}', { name: result.name })}</span>
          {result.travel && (
            <div className="map-here-way">
              {result.travel.distance > 0 && <HereCompass from={me} to={result.goal} />}
              <span className="map-tool-range">{hereDistanceText(result)}</span>
              {result.travel.distance > 0 && (
                <>
                  <span className="map-tool-walk">{hereStepsText(result)}</span>
                  <span className="map-measure-other">{hereTimeText(result)}</span>
                </>
              )}
            </div>
          )}
          {converted && <span className="map-measure-note">{converted}</span>}
          {onNether && (
            <button type="button" className="map-btn-secondary" onClick={onNether}>
              <Icon name="portal" size={18} />
              {t('Ir por el Nether')}
            </button>
          )}
        </div>
      )}
      {dest?.death && <p className="map-tool-note">{DEATH_NOTE()}</p>}

      <fieldset className="tools-point">
        <legend>{t('Voy a')}</legend>
        <div className="map-tool-place">
          {dest?.type && <StructureIcon type={dest.type} size={28} />}
          <Select
            className="tools-select"
            aria-label={t('A dónde vas')}
            options={placeOptions(
              markers.map((m) => ({ id: m.id, marker: m })),
              ({ marker: m }) => (m.dim === 'overworld' ? markerName(m) : `${markerName(m)} (${DIM_LABELS()[m.dim]})`),
            )}
            value={marker ? marker.id : ''}
            placeholder={dest ? destName(dest, null) : markers.length ? t('Elige un marcador…') : t('Elige en el mapa')}
            onChange={(id) => onDest(markers.find((m) => m.id === id))}
          />
          {dest && (
            <button type="button" className="map-icon-btn" aria-label={t('Quitar el destino')} title={t('Quitar el destino')} onClick={() => onDest(null)}>
              <Icon name="close" size={18} />
            </button>
          )}
        </div>
        <button type="button" className="map-btn-secondary map-tool-pick" aria-pressed={waiting} onClick={onWait}>
          <Icon name="target" size={18} />
          {waiting ? t('Toca el mapa…') : t('Elegir en el mapa')}
        </button>
        {waiting && (
          <p className="map-zone-hint" aria-live="polite">
            {t('Toca una estructura, un marcador o cualquier punto del mapa.')}
          </p>
        )}
      </fieldset>

      {companion && <CompanionButton />}

      {me && (
        <>
          <div className="map-btn-row">
            <button type="button" className="map-btn-secondary" onClick={onSaveMarker}>
              <Icon name="pin" size={18} />
              {t('Guardar como marcador')}
            </button>
            <button type="button" className="map-btn-secondary" disabled={saving} onClick={onDied}>
              <MarkerChip marker={DEATH_STYLE} size={24} />
              {saving ? t('Guardando…') : t('Morí aquí')}
            </button>
          </div>
          <div className="map-btn-row">
            <button type="button" className="map-btn-secondary" onClick={onFocus}>
              <Icon name="target" size={18} />
              {t('Centrar')}
            </button>
            <button type="button" className="map-btn-ghost" onClick={onClear}>
              {t('Quitar «Tú» del mapa')}
            </button>
          </div>
        </>
      )}

      <div className="map-btn-row">
        <button type="button" className="map-btn-secondary" onClick={onClose}>
          {t('Terminar')}
        </button>
      </div>
    </aside>
  );
}
