// Panel de "Chunk de slimes más cercano" en el mapa: desde qué punto (X y Z escritas o un
// punto elegido en el mapa), los bloques del chunk, cuánto caminar y hacia dónde, y que los
// slimes aparecen debajo de Y 40. Va en lugar del detalle (al lado del mapa o en el panel de
// abajo). Cálculos en ui/src/map/slime-tool.mjs.

import { SLIME_MAX_Y } from '../../../../core/tools/index.mjs';
import { Icon, ToolIcon } from '../../map/icons.jsx';
import { toolDef } from '../../map/map-tools.mjs';
import { slimeDistanceText } from '../../map/slime-tool.mjs';
import '../tools/tools.css';
import ToolPointFields from './ToolPointFields.jsx';

const c = (axis, v) => `${axis}\u00a0${v}`;

/**
 * @param {{
 *   tool: import('../../map/map-tools.mjs').SlimeTool,
 *   result: import('../../map/slime-tool.mjs').SlimeResult|null,
 *   onTypePoint: (point: { x: number, z: number }|null) => void,
 *   onWait: () => void,
 *   onFocus: () => void,
 *   onCopy: () => void,
 *   onClose: () => void,
 * }} props
 *   onTypePoint: X y Z escritas (null si no sirven). onWait: "Elegir otro punto" (un clic en el mapa lo elige). onFocus: centra el mapa en el chunk.
 */
export default function SlimeToolPanel({ tool, result, onTypePoint, onWait, onFocus, onCopy, onClose }) {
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
          <p>En Bedrock son los mismos en todos los mundos.</p>
        </div>
        <button type="button" className="map-icon-btn" aria-label="Cerrar el chunk de slimes" title="Cerrar" onClick={onClose}>
          <Icon name="close" size={18} />
        </button>
      </div>

      <fieldset className="tools-point">
        <legend>Desde</legend>
        <ToolPointFields point={tool.origin} onType={onTypePoint} />
        <button type="button" className="map-btn-secondary map-tool-pick" aria-pressed={waiting} onClick={onWait}>
          <Icon name="target" size={18} />
          {waiting ? 'Toca el mapa…' : tool.origin ? 'Elegir otro punto' : 'Elegir en el mapa'}
        </button>
      </fieldset>

      {waiting && (
        <p className="map-zone-hint" aria-live="polite">
          Escribe X y Z o toca el mapa para elegir el punto. También con clic derecho (o manteniendo el dedo): «Chunk de slimes más cercano».
        </p>
      )}

      {!waiting && !tool.origin && <p className="map-zone-hint">Escribe X y Z o elige un punto en el mapa.</p>}

      {result?.found && (
        <>
          <div className="map-measure-total map-tool-box" aria-live="polite">
            <span className="map-label">Bloques del chunk</span>
            <span className="map-tool-range">
              {c('X', result.x0)} a {result.x1}
              <br />
              {c('Z', result.z0)} a {result.z1}
            </span>
            <span className="map-measure-other">
              Chunk {result.cx}, {result.cz}
            </span>
            <span className="map-tool-walk">{slimeDistanceText(result)}</span>
          </div>
          <p className="map-tool-note">
            Los slimes aparecen debajo de <strong>Y {SLIME_MAX_Y}</strong> (hasta Y {SLIME_MAX_Y - 1}), sin importar la luz.
          </p>
          <div className="map-btn-row">
            <button type="button" className="map-btn-secondary" onClick={onFocus}>
              <Icon name="spawn" size={18} />
              Centrar en el chunk
            </button>
            <button type="button" className="map-btn-secondary" onClick={onCopy}>
              <Icon name="copy" size={18} />
              Copiar coordenadas
            </button>
          </div>
        </>
      )}
      {result && !result.found && (
        <p className="map-zone-hint">No hay chunks de slimes a menos de 32 chunks (512 bloques) de ese punto.</p>
      )}

      <div className="map-btn-row">
        <button type="button" className="map-btn-primary" onClick={onClose}>
          Terminar
        </button>
      </div>
    </aside>
  );
}
