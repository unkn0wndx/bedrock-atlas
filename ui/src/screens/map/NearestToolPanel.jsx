// Panel de "Lo más cercano" en el mapa: qué se busca (TargetPicker.jsx), el que se encontró con
// "Anterior" y "Siguiente", y desde dónde se busca. Va en lugar del detalle (al lado del mapa o
// en el panel de abajo). Lo que cuenta y los textos están en ui/src/map/nearest-tool.mjs.

import { useState } from 'react';
import { Icon } from '../../map/icons.jsx';
import { statusLabel } from '../../map/structure-types.mjs';
import { formatBlocks } from '../../map/measure.mjs';
import { biomeNotes, nearestNoneText, targetLabel, travelText } from '../../map/nearest-tool.mjs';
import '../tools/tools.css';
import { axis } from './ItemButton.jsx';
import { rescueFocus } from './rescue-focus.js';
import TargetPicker, { TargetIcon } from './TargetPicker.jsx';
import ToolPanelHead from './ToolPanelHead.jsx';
import ToolPointFields from './ToolPointFields.jsx';

function Hit({ tool, result }) {
  const { hit, at, travel } = result;
  return (
    <>
      <span className="map-label">{at === 0 ? 'El más cercano' : `${at + 1}.º más cercano`}</span>
      <span className="map-tool-range">
        {axis('X', hit.x)} · {axis('Z', hit.z)}
      </span>
      <span className="map-tool-walk">{travelText(travel)}</span>
      {tool.target.kind === 'structure' && (
        <span className="map-measure-other">
          {hit.item.orphan ? 'La marcaste con otra generación' : statusLabel(hit.item.status)}
          {hit.item.moved ? ': es la posición que corregiste' : ''}
        </span>
      )}
    </>
  );
}

/**
 * @param {{
 *   tool: import('../../map/map-tools.mjs').NearestTool,
 *   result: import('../../map/nearest-tool.mjs').NearestResult|null,
 *   finder: { running: boolean, stopped: boolean, error: string|null, stop: () => void, resume: () => void },
 *   options: import('../../map/nearest-tool.mjs').NearestOption[],
 *   colors: Record<string, string>|null,
 *   dimLabel: string,
 *   places: { id: string, label: string }[],
 *   onTarget: (target: import('../../map/map-tools.mjs').NearestTarget) => void,
 *   onOnlyUnchecked: (on: boolean) => void,
 *   onStep: (delta: number) => void,
 *   onPlace: (id: string) => void,
 *   onTypePoint: (point: { x: number, z: number }|null) => void,
 *   onWait: () => void,
 *   onFocus: () => void,
 *   onDetail: () => void,
 *   onSaveMarker: () => void,
 *   onCopy: () => void,
 *   onClose: () => void,
 * }} props
 *   places: de dónde se puede partir, además de un punto: "Tú" y los marcadores de esta
 *   dimensión. onDetail: abre el detalle de la estructura encontrada.
 */
export default function NearestToolPanel({
  tool,
  result,
  finder,
  options,
  colors,
  dimLabel,
  places,
  onTarget,
  onOnlyUnchecked,
  onStep,
  onPlace,
  onTypePoint,
  onWait,
  onFocus,
  onDetail,
  onSaveMarker,
  onCopy,
  onClose,
}) {
  const [changing, setChanging] = useState(false);
  const { target } = tool;
  const waiting = Boolean(tool.waiting);

  function pick(next) {
    setChanging(false);
    onTarget(next);
    setTimeout(rescueFocus, 0);
  }

  if (!target || changing) {
    return (
      <aside className="map-panel map-tool-panel" aria-label="Lo más cercano">
        <ToolPanelHead tool="nearest" onClose={onClose}>
          Una estructura o un bioma de {dimLabel}.
        </ToolPanelHead>
        <TargetPicker options={options} colors={colors} dimLabel={dimLabel} onPick={pick} onCancel={target ? () => setChanging(false) : undefined} />
        {target && (
          <div className="map-btn-row">
            <button type="button" className="map-btn-secondary" onClick={() => setChanging(false)}>
              Seguir con «{targetLabel(target)}»
            </button>
          </div>
        )}
      </aside>
    );
  }

  const hit = result?.hit ?? null;
  const last = Boolean(result?.done) && result.at >= result.hits.length - 1;
  const structure = target.kind === 'structure';
  const inList = places.some((p) => p.id === tool.originId);
  return (
    <aside className="map-panel map-tool-panel" aria-label="Lo más cercano">
      <ToolPanelHead tool="nearest" onClose={onClose}>
        Una estructura o un bioma de {dimLabel}.
      </ToolPanelHead>

      <div className="map-tool-place">
        <TargetIcon target={target} colors={colors} />
        <span className="map-target-name">{targetLabel(target)}</span>
        <button type="button" className="map-btn-secondary" onClick={() => setChanging(true)}>
          Cambiar
        </button>
      </div>

      {structure && (
        <label className="map-tool-check">
          <input type="checkbox" checked={tool.onlyUnchecked} onChange={(e) => onOnlyUnchecked(e.target.checked)} />
          Solo sin revisar
        </label>
      )}

      {!waiting && tool.origin && (
        <div className="map-measure-total map-tool-box map-near-box">
          <div className="map-near-text" aria-live="polite">
            {hit ? (
              <Hit tool={tool} result={result} />
            ) : finder.error ? (
              <span>No se pudo buscar: {finder.error}</span>
            ) : result?.done ? (
              <span>{nearestNoneText(tool, result)}</span>
            ) : finder.stopped ? (
              <span>Búsqueda detenida. Ya se vio hasta {formatBlocks(result.reach)}.</span>
            ) : (
              <span>{tool.at ? 'Buscando el siguiente…' : 'Buscando…'}</span>
            )}
          </div>
          {!hit && finder.running && (
            <div className="map-near-progress">
              <progress max={result?.limit ?? 1} value={result?.reach ?? 0} aria-label="Hasta dónde se buscó" />
              <span className="map-measure-note">
                {result?.reach ? `Ya se vio hasta ${formatBlocks(result.reach)}` : 'Empezando'} de {formatBlocks(result?.limit ?? 0)}
              </span>
            </div>
          )}
          {hit && last && <span className="map-measure-note">{nearestNoneText(tool, result)}</span>}
          <div className="map-btn-row">
            {!hit && finder.running && (
              <button type="button" className="map-btn-secondary" onClick={finder.stop}>
                Cancelar
              </button>
            )}
            {!hit && (finder.stopped || finder.error) && (
              <button type="button" className="map-btn-secondary" onClick={finder.resume}>
                {finder.error ? 'Reintentar' : 'Seguir buscando'}
              </button>
            )}
            {(hit || tool.at > 0) && (
              <>
                <button type="button" className="map-btn-secondary" disabled={!result || result.at === 0} onClick={() => onStep(-1)}>
                  <Icon name="back" size={18} />
                  Anterior
                </button>
                <button type="button" className="map-btn-secondary" disabled={!hit || last} onClick={() => onStep(1)}>
                  Siguiente
                  <Icon name="next" size={18} />
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {hit && !waiting && (
        <div className="map-btn-row">
          {structure ? (
            <button type="button" className="map-btn-primary" onClick={onDetail}>
              Ver detalle
            </button>
          ) : (
            <button type="button" className="map-btn-primary" onClick={onSaveMarker}>
              <Icon name="pin" size={18} />
              Guardar marcador
            </button>
          )}
          <button type="button" className="map-btn-secondary" onClick={onFocus}>
            <Icon name="target" size={18} />
            Centrar
          </button>
          <button type="button" className="map-btn-secondary" onClick={onCopy}>
            <Icon name="copy" size={18} />
            Copiar
          </button>
        </div>
      )}

      {biomeNotes(target, hit).map((note) => (
        <p key={note} className="map-tool-note">
          {note}
        </p>
      ))}

      <fieldset className="tools-point">
        <legend>Desde</legend>
        {places.length > 0 && (
          <select className="tools-select" aria-label="Lugar de partida" value={inList ? tool.originId : ''} onChange={(e) => e.target.value && onPlace(e.target.value)}>
            <option value="" disabled>
              {tool.originId === 'center' ? 'El centro del mapa' : tool.origin ? 'Un punto del mapa' : 'Elige un lugar…'}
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
            {waiting ? 'Toca el mapa…' : 'Elegir en el mapa'}
          </button>
          <button type="button" className="map-btn-secondary map-tool-pick" onClick={() => onPlace('center')}>
            <Icon name="spawn" size={18} />
            Centro del mapa
          </button>
        </div>
      </fieldset>

      <div className="map-btn-row">
        <button type="button" className="map-btn-secondary" onClick={onClose}>
          Terminar
        </button>
      </div>
    </aside>
  );
}
