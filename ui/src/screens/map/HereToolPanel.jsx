// Panel de "Estoy aquí" en el mapa: la X y la Z que ves en el juego (dos campos y Enter), a
// dónde vas y cuánto falta, y guardar el lugar ("Morí aquí" deja una calavera roja). Va en
// lugar del detalle (al lado del mapa o en el panel de abajo). Cálculos y textos en
// ui/src/map/here-tool.mjs.

import { useEffect, useId, useRef, useState } from 'react';
import { Icon, StructureIcon } from '../../map/icons.jsx';
import { MarkerChip } from '../../map/MarkerBadge.jsx';
import { DEATH_NOTE, DEATH_STYLE, destName, hereConvertedText, hereDistanceText, hereFromText, hereStepsText, hereTimeText } from '../../map/here-tool.mjs';
import { textFromPoint } from '../../map/map-tools.mjs';
import { DIM_LABELS } from '../../map/structure-types.mjs';
import CoordFields from '../tools/CoordFields.jsx';
import { markerName } from '../tools/text.js';
import '../tools/tools.css';
import { axis } from './ItemButton.jsx';
import HereCompass from './HereCompass.jsx';
import { focusToType } from './rescue-focus.js';
import ToolPanelHead from './ToolPanelHead.jsx';

const IN_DIM = { overworld: 'en la superficie', nether: 'en el Nether', end: 'en el End' };
const isTouch = () => window.matchMedia?.('(pointer: coarse)').matches ?? false;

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
    <form className="tools-point map-here-form" onSubmit={submit} ref={formRef} noValidate aria-label="Dónde estás">
      <CoordFields
        x={text.x}
        z={text.z}
        onChange={(field, value) => {
          setText((t) => ({ ...t, [field]: value }));
          setFailed(false);
        }}
        describedBy={failed ? errorId : undefined}
      />
      <div className="map-tool-place">
        <select className="tools-select" aria-label="Dimensión donde estás" value={where} onChange={(e) => setWhere(e.target.value)}>
          {Object.entries(DIM_LABELS).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <button type="submit" className="map-btn-primary">
          {me ? 'Actualizar' : 'Ponerme aquí'}
        </button>
      </div>
      {me && me.dim !== dim && (
        <p className="map-tool-note">
          Tu última posición es {axis('X', me.x)} · {axis('Z', me.z)} {IN_DIM[me.dim]}.
        </p>
      )}
      {failed && (
        <p id={errorId} className="map-field-error" role="alert">
          Escribe X y Z con números enteros, como 120 y -340.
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
 *   onSaveMarker: () => void,
 *   onDied: () => void,
 *   onClose: () => void,
 * }} props
 *   markers: los de todas las dimensiones, para elegir a dónde vas.
 */
export default function HereToolPanel({ tool, result, dim, markers, saving, onHere, onClear, onDest, onWait, onFocus, onSaveMarker, onDied, onClose }) {
  const { me, dest } = tool;
  const waiting = tool.waiting === 'dest';
  const marker = dest?.markerId ? markers.find((m) => m.id === dest.markerId) ?? null : null;
  const converted = result ? hereConvertedText(result, me) : null;
  return (
    <aside className="map-panel map-tool-panel" aria-label="Estoy aquí">
      <ToolPanelHead tool="here" onClose={onClose}>
        Escribe la X y la Z que ves en el juego.
      </ToolPanelHead>

      <HereForm me={me} dim={dim} onHere={onHere} />

      {result && (
        <div className="map-measure-total map-tool-box" aria-live="polite">
          <span className="map-label">Hasta {result.name}</span>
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
        </div>
      )}
      {dest?.death && <p className="map-tool-note">{DEATH_NOTE}</p>}

      <fieldset className="tools-point">
        <legend>Voy a</legend>
        <div className="map-tool-place">
          {dest?.type && <StructureIcon type={dest.type} size={16} />}
          <select
            className="tools-select"
            aria-label="A dónde vas"
            value={marker ? marker.id : ''}
            onChange={(e) => {
              const m = markers.find((p) => p.id === e.target.value);
              if (m) onDest(m);
            }}
          >
            <option value="" disabled>
              {dest ? destName(dest, null) : markers.length ? 'Elige un marcador…' : 'Elige en el mapa'}
            </option>
            {markers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.dim === 'overworld' ? markerName(m) : `${markerName(m)} (${DIM_LABELS[m.dim]})`}
              </option>
            ))}
          </select>
          {dest && (
            <button type="button" className="map-icon-btn" aria-label="Quitar el destino" title="Quitar el destino" onClick={() => onDest(null)}>
              <Icon name="close" size={18} />
            </button>
          )}
        </div>
        <button type="button" className="map-btn-secondary map-tool-pick" aria-pressed={waiting} onClick={onWait}>
          <Icon name="target" size={18} />
          {waiting ? 'Toca el mapa…' : 'Elegir en el mapa'}
        </button>
        {waiting && (
          <p className="map-zone-hint" aria-live="polite">
            Toca una estructura, un marcador o cualquier punto del mapa.
          </p>
        )}
      </fieldset>

      {me && (
        <>
          <div className="map-btn-row">
            <button type="button" className="map-btn-secondary" onClick={onSaveMarker}>
              <Icon name="pin" size={18} />
              Guardar como marcador
            </button>
            <button type="button" className="map-btn-secondary" disabled={saving} onClick={onDied}>
              <MarkerChip marker={DEATH_STYLE} size={24} />
              {saving ? 'Guardando…' : 'Morí aquí'}
            </button>
          </div>
          <div className="map-btn-row">
            <button type="button" className="map-btn-secondary" onClick={onFocus}>
              <Icon name="target" size={18} />
              Centrar
            </button>
            <button type="button" className="map-btn-ghost" onClick={onClear}>
              Quitar «Tú» del mapa
            </button>
          </div>
        </>
      )}

      <div className="map-btn-row">
        <button type="button" className="map-btn-secondary" onClick={onClose}>
          Terminar
        </button>
      </div>
    </aside>
  );
}
