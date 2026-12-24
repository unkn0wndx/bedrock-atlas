// Panel de "Lo más cercano" en el mapa: qué se busca (TargetPicker.jsx), el que se encontró con
// "Anterior" y "Siguiente", y desde dónde se busca. Va en lugar del detalle (al lado del mapa o
// en el panel de abajo). Lo que cuenta y los textos están en ui/src/map/nearest-tool.mjs.

import { useState } from 'react';
import { Icon } from '../../map/icons.jsx';
import { statusLabel } from '../../map/structure-types.mjs';
import { formatBlocks } from '../../map/measure.mjs';
import { biomeNotes, nearestNoneText, targetLabel, travelText, wantNotes } from '../../map/nearest-tool.mjs';
import '../tools/tools.css';
import { axis } from './ItemButton.jsx';
import { rescueFocus } from './rescue-focus.js';
import TargetPicker, { TargetIcon } from './TargetPicker.jsx';
import ToolPanelHead from './ToolPanelHead.jsx';
import ToolPointFields from './ToolPointFields.jsx';
import { perLanguage, t } from '../../../../core/i18n/index.mjs';

const WHAT_IN_DIM = perLanguage(() => ({
  overworld: t('Una estructura o un bioma de la superficie.'),
  nether: t('Una estructura o un bioma del Nether.'),
  end: t('Una estructura o un bioma del End.'),
}));

/** Lo que ya sabes de la estructura encontrada, o null si no la has revisado. */
function knownText(item) {
  if (item.orphan) return t('La marcaste con otra generación');
  if (item.status === 'unchecked' && !item.moved) return null;
  const status = statusLabel(item.status);
  return item.moved ? t('{status}: es la posición que corregiste', { status }) : status;
}

function Hit({ tool, result }) {
  const { hit, travel } = result;
  const known = tool.target.kind === 'structure' ? knownText(hit.item) : null;
  return (
    <>
      <span className="map-tool-range">
        {axis('X', hit.x)} · {axis('Z', hit.z)}
      </span>
      <span className="map-tool-walk">{travelText(travel)}</span>
      {known && <span className="map-measure-other">{known}</span>}
    </>
  );
}

/** Qué decir mientras no hay uno que mostrar. */
function noHitText({ tool, result, finder, asked }) {
  if (!asked) return t('Elige desde dónde buscar.');
  if (finder.error) return t('No se pudo buscar: {error}', { error: finder.error });
  if (result?.done) return nearestNoneText(tool, result);
  if (finder.stopped) return result?.reach ? t('Búsqueda detenida. Ya se vio hasta {reach}.', { reach: formatBlocks(result.reach) }) : t('Búsqueda detenida.');
  return tool.at ? t('Buscando el siguiente…') : t('Buscando…');
}

/**
 * @param {{
 *   tool: import('../../map/map-tools.mjs').NearestTool,
 *   result: import('../../map/nearest-tool.mjs').NearestResult|null,
 *   finder: { search: import('../../map/nearest-search.mjs').NearestSearch|null, running: boolean, stopped: boolean, error: string|null, stop: () => void, resume: () => void },
 *   options: import('../../map/nearest-tool.mjs').NearestOption[],
 *   colors: Record<string, string>|null,
 *   dim: 'overworld'|'nether'|'end',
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
  dim,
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
    onTarget(next);
    keep();
  }

  // Lo que se tocó ya no existe al pasar de una vista a la otra: el foco va al título.
  function change() {
    setChanging(true);
    setTimeout(rescueFocus, 0);
  }
  function keep() {
    setChanging(false);
    setTimeout(rescueFocus, 0);
  }

  if (!target || changing) {
    return (
      // Con `key`, cada vista empieza desde arriba aunque la otra se haya deslizado.
      <aside key="pick" className="map-panel map-tool-panel" aria-label={t('Lo más cercano')}>
        <ToolPanelHead tool="nearest" onClose={onClose}>
          {WHAT_IN_DIM()[dim]}
        </ToolPanelHead>
        <TargetPicker options={options} colors={colors} dim={dim} onPick={pick} onCancel={target ? keep : undefined} />
        {target && (
          <div className="map-btn-row">
            <button type="button" className="map-btn-secondary" onClick={keep}>
              {t('Seguir con «{target}»', { target: targetLabel(target) })}
            </button>
          </div>
        )}
      </aside>
    );
  }

  const asked = Boolean(tool.origin) && !waiting;
  const hit = asked ? (result?.hit ?? null) : null;
  const running = asked && !hit && finder.running;
  const last = Boolean(result?.done) && result.at >= result.hits.length - 1;
  const structure = target.kind === 'structure';
  const inList = places.some((p) => p.id === tool.originId);
  return (
    <aside key="result" className="map-panel map-tool-panel" aria-label={t('Lo más cercano')}>
      <ToolPanelHead tool="nearest" onClose={onClose} />

      {/* Lo primero es el resultado: en el teléfono cabe completo sin deslizar el panel. */}
      <div className="map-measure-total map-tool-box map-near-box">
        <div className="map-near-text" aria-live="polite">
          <span className="map-near-target">
            <TargetIcon target={target} colors={colors} />
            <span className="map-target-name">{targetLabel(target)}</span>
            {hit && <span className="map-label">{result.at === 0 ? t('El más cercano') : t('{position}.º más cercano', { position: result.at + 1 })}</span>}
          </span>
          {hit ? <Hit tool={tool} result={result} /> : <span>{noHitText({ tool, result, finder, asked })}</span>}
        </div>
        {running && (
          <div className="map-near-progress">
            <progress max={result?.limit ?? 1} value={result?.reach ?? 0} aria-label={t('Hasta dónde se buscó')} />
            <span className="map-measure-note">
              {result?.reach
                ? t('Ya se vio hasta {reach} de {limit}', { reach: formatBlocks(result.reach), limit: formatBlocks(result.limit) })
                : t('Se busca hasta {limit}', { limit: formatBlocks(result?.limit ?? 0) })}
            </span>
          </div>
        )}
        {hit && last && <span className="map-measure-note">{nearestNoneText(tool, result)}</span>}
        {wantNotes(target, finder.search).map((note) => (
          <span key={note} className="map-measure-note">
            {note}
          </span>
        ))}
        <div className="map-btn-row">
          {running && (
            <button type="button" className="map-btn-secondary" onClick={finder.stop}>
              {t('Cancelar')}
            </button>
          )}
          {asked && !hit && (finder.stopped || finder.error) && (
            <button type="button" className="map-btn-secondary" onClick={finder.resume}>
              {finder.error ? t('Reintentar') : t('Seguir buscando')}
            </button>
          )}
          {asked && (hit || tool.at > 0) && (
            <>
              <button type="button" className="map-btn-secondary" disabled={!result || result.at === 0} onClick={() => onStep(-1)}>
                <Icon name="back" size={18} />
                {t('Anterior')}
              </button>
              <button type="button" className="map-btn-secondary" disabled={!hit || last} onClick={() => onStep(1)}>
                {t('Siguiente')}
                <Icon name="next" size={18} />
              </button>
            </>
          )}
        </div>
      </div>

      <div className="map-btn-row map-near-options">
        {structure && (
          <label className="map-tool-check">
            <input type="checkbox" checked={tool.onlyUnchecked} onChange={(e) => onOnlyUnchecked(e.target.checked)} />
            {t('Solo sin revisar')}
          </label>
        )}
        <button type="button" className="map-btn-secondary" onClick={change}>
          <Icon name="search" size={18} />
          {t('Buscar otra cosa')}
        </button>
      </div>

      {hit && (
        <div className="map-btn-row">
          {structure ? (
            <button type="button" className="map-btn-primary" onClick={onDetail}>
              {t('Ver detalle')}
            </button>
          ) : (
            <button type="button" className="map-btn-primary" onClick={onSaveMarker}>
              <Icon name="pin" size={18} />
              {t('Guardar marcador')}
            </button>
          )}
          <button type="button" className="map-btn-secondary" onClick={onFocus}>
            <Icon name="target" size={18} />
            {t('Centrar')}
          </button>
          <button type="button" className="map-btn-secondary" onClick={onCopy}>
            <Icon name="copy" size={18} />
            {t('Copiar')}
          </button>
        </div>
      )}

      {biomeNotes(target, hit).map((note) => (
        <p key={note} className="map-tool-note">
          {note}
        </p>
      ))}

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

      <div className="map-btn-row">
        <button type="button" className="map-btn-secondary" onClick={onClose}>
          {t('Terminar')}
        </button>
      </div>
    </aside>
  );
}
