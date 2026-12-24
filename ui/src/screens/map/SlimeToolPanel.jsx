// Panel de "Chunk de slimes más cercano" en el mapa: desde qué punto ("Tú", un marcador, X y Z
// escritas o un punto elegido en el mapa), los bloques del chunk, cuánto caminar y hacia dónde, y que los
// slimes aparecen debajo de Y 40. Va en lugar del detalle (al lado del mapa o en el panel de
// abajo). Cálculos en ui/src/map/slime-tool.mjs.

import { SLIME_MAX_Y } from '../../../../core/tools/index.mjs';
import { tRich } from '../../components/rich-text.js';
import { Icon, ToolIcon } from '../../map/icons.jsx';
import { toolDef } from '../../map/map-tools.mjs';
import { slimeDistanceText } from '../../map/slime-tool.mjs';
import '../tools/tools.css';
import { isTouch } from './is-touch.js';
import ToolPointFields from './ToolPointFields.jsx';
import { t } from '../../../../core/i18n/index.mjs';

const c = (axis, v) => `${axis}\u00a0${v}`;

/**
 * @param {{
 *   tool: import('../../map/map-tools.mjs').SlimeTool,
 *   result: import('../../map/slime-tool.mjs').SlimeResult|null,
 *   places: { id: string, label: string }[],
 *   onPlace: (id: string) => void,
 *   onTypePoint: (point: { x: number, z: number }|null) => void,
 *   onWait: () => void,
 *   onFocus: () => void,
 *   onCopy: () => void,
 *   onClose: () => void,
 * }} props
 *   places: "Tú" y los marcadores de la superficie. onTypePoint: X y Z escritas (null si no sirven). onWait: "Elegir otro punto" (un clic en el mapa lo elige). onFocus: centra el mapa en el chunk.
 */
export default function SlimeToolPanel({ tool, result, places, onPlace, onTypePoint, onWait, onFocus, onCopy, onClose }) {
  const def = toolDef('slime');
  const waiting = Boolean(tool.waiting);
  return (
    <aside className="map-panel map-tool-panel" aria-label={def.label}>
      <div className="map-detail-head">
        <span className="map-detail-icon map-tool-icon" data-tool="slime">
          <ToolIcon name="slime" size={32} />
        </span>
        <div className="map-detail-title">
          <h2 tabIndex={-1}>{def.label}</h2>
          <p>{t('En Bedrock son los mismos en todos los mundos.')}</p>
        </div>
        <button type="button" className="map-icon-btn" aria-label={t('Cerrar el chunk de slimes')} title={t('Cerrar')} onClick={onClose}>
          <Icon name="close" size={18} />
        </button>
      </div>

      <fieldset className="tools-point">
        <legend>{t('Desde')}</legend>
        {places.length > 0 && (
          <select
            className="tools-select"
            aria-label={t('Lugar de partida')}
            value={places.some((p) => p.id === tool.originId) ? tool.originId : ''}
            onChange={(e) => e.target.value && onPlace(e.target.value)}
          >
            <option value="" disabled>
              {tool.origin ? t('Un punto del mapa') : t('Elige un lugar…')}
            </option>
            {places.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        )}
        <ToolPointFields point={tool.origin} onType={onTypePoint} />
        <button type="button" className="map-btn-secondary map-tool-pick" aria-pressed={waiting} onClick={onWait}>
          <Icon name="target" size={18} />
          {waiting ? t('Toca el mapa…') : tool.origin ? t('Elegir otro punto') : t('Elegir en el mapa')}
        </button>
      </fieldset>

      {waiting && (
        <p className="map-zone-hint" aria-live="polite">
          {isTouch()
            ? t('Escribe X y Z o toca el mapa para elegir el punto. También manteniendo el dedo en el mapa: «Chunk de slimes más cercano».')
            : t('Escribe X y Z o toca el mapa para elegir el punto. También con clic derecho (o manteniendo el dedo): «Chunk de slimes más cercano».')}
        </p>
      )}

      {!waiting && !tool.origin && <p className="map-zone-hint">{t('Escribe X y Z o elige un punto en el mapa.')}</p>}

      {result?.found && (
        <>
          <div className="map-measure-total map-tool-box" aria-live="polite">
            <span className="map-label">{t('Bloques del chunk')}</span>
            <span className="map-tool-range">
              {t('{from} a {to}', { from: c('X', result.x0), to: result.x1 })}
              <br />
              {t('{from} a {to}', { from: c('Z', result.z0), to: result.z1 })}
            </span>
            <span className="map-measure-other">
              {t('Chunk {cx}, {cz}', { cx: result.cx, cz: result.cz })}
            </span>
            <span className="map-tool-walk">{slimeDistanceText(result)}</span>
          </div>
          <p className="map-tool-note">{tRich('Los slimes aparecen debajo de <b>Y {y}</b> (hasta Y {highest}), sin importar la luz.', { y: SLIME_MAX_Y, highest: SLIME_MAX_Y - 1 })}</p>
          <div className="map-btn-row">
            <button type="button" className="map-btn-secondary" onClick={onFocus}>
              <Icon name="spawn" size={18} />
              {t('Centrar en el chunk')}
            </button>
            <button type="button" className="map-btn-secondary" onClick={onCopy}>
              <Icon name="copy" size={18} />
              {t('Copiar coordenadas')}
            </button>
          </div>
        </>
      )}
      {result && !result.found && (
        <p className="map-zone-hint">{t('No hay chunks de slimes a menos de 32 chunks (512 bloques) de ese punto.')}</p>
      )}

      <div className="map-btn-row">
        <button type="button" className="map-btn-secondary" onClick={onClose}>
          {t('Terminar')}
        </button>
      </div>
    </aside>
  );
}
