// Panel de "Atajo por el Nether" en el mapa: de dónde sales y a dónde vas (un marcador, X y Z
// escritas o un punto elegido en el mapa), el resultado (ShortcutResult.jsx) y los botones
// para guardar los portales como marcadores y copiar sus coordenadas. Va en lugar del detalle
// (al lado del mapa o en el panel de abajo).
// Los cálculos están en ui/src/map/nether-tool.mjs.

import { useId } from 'react';
import { toNether } from '../../../../core/tools/index.mjs';
import { ToolIcon, Icon } from '../../map/icons.jsx';
import { MarkerChip } from '../../map/MarkerBadge.jsx';
import { toolDef } from '../../map/map-tools.mjs';
import { portalSaveHint } from '../../map/nether-tool.mjs';
import ShortcutResult from '../tools/ShortcutResult.jsx';
import { markerName } from '../tools/text.js';
import '../tools/tools.css';
import ToolPointFields from './ToolPointFields.jsx';

const c = (axis, v) => `${axis}\u00a0${v}`;

const SELECT_LABELS = { from: 'Lugar de salida', to: 'Lugar de destino' };
const WAIT_HINTS = {
  from: 'Escribe X y Z o toca el mapa, una estructura o un marcador para elegir desde dónde sales.',
  to: 'Escribe X y Z o toca el mapa, una estructura o un marcador para elegir hasta dónde vas.',
};

function PointRow({ label, pointKey, point, markerId, places, markerOf, waiting, onSetPoint, onTypePoint, onWait }) {
  const hintId = useId();
  const marker = markerId ? markerOf(markerId) : null;
  const inList = marker && places.some((m) => m.id === marker.id);
  const nether = point ? toNether(point) : null;
  return (
    <fieldset className="tools-point">
      <legend>{label}</legend>
      <div className="tools-place">
        {marker && <MarkerChip marker={marker} size={28} />}
        <select
          className="tools-select"
          aria-label={SELECT_LABELS[pointKey]}
          value={inList ? marker.id : ''}
          onChange={(e) => {
            const m = places.find((p) => p.id === e.target.value);
            if (m) onSetPoint(pointKey, m);
          }}
        >
          <option value="" disabled>
            {marker ? markerName(marker) : point ? 'Otro punto' : 'Elige un lugar…'}
          </option>
          {places.map((m) => (
            <option key={m.id} value={m.id}>
              {m.dim === 'nether' ? `${markerName(m)} (Nether)` : markerName(m)}
            </option>
          ))}
        </select>
      </div>
      <ToolPointFields point={point} onType={(p) => onTypePoint(pointKey, p)} describedBy={hintId} />
      <p id={hintId} className="map-tool-coords">
        {nether ? `En el Nether: ${c('X', nether.x)} · ${c('Z', nether.z)}` : 'Coordenadas de la superficie'}
      </p>
      <button type="button" className="map-btn-secondary map-tool-pick" aria-pressed={waiting === pointKey} onClick={() => onWait(pointKey)}>
        <Icon name="target" size={18} />
        {waiting === pointKey ? 'Toca el mapa…' : 'Elegir en el mapa'}
      </button>
    </fieldset>
  );
}

/**
 * @param {{
 *   tool: import('../../map/map-tools.mjs').NetherTool,
 *   result: ReturnType<typeof import('../../map/nether-tool.mjs').netherToolPlan>,
 *   places: import('../../../../core/api/contract.mjs').Marker[],
 *   markerOf: (id: string) => import('../../../../core/api/contract.mjs').Marker|null,
 *   toSave: object[],
 *   saving: boolean,
 *   onSetPoint: (key: 'from'|'to', marker: import('../../../../core/api/contract.mjs').Marker) => void,
 *   onTypePoint: (key: 'from'|'to', point: { x: number, z: number }|null) => void,
 *   onWait: (key: 'from'|'to') => void,
 *   onSavePortals: () => void,
 *   onCopy: () => void,
 *   onClose: () => void,
 * }} props
 *   places: los marcadores para elegir (superficie y Nether). toSave: los portales que faltan
 *   en tus marcadores (portalMarkersToSave). onTypePoint: X y Z escritas, en bloques de la
 *   superficie (null si no sirven).
 */
export default function NetherToolPanel({ tool, result, places, markerOf, toSave, saving, onSetPoint, onTypePoint, onWait, onSavePortals, onCopy, onClose }) {
  const def = toolDef('nether');
  const nameOf = (id) => {
    const m = id ? markerOf(id) : null;
    return m ? markerName(m) : 'ese punto';
  };
  return (
    <aside className="map-panel map-tool-panel" aria-label={def.label}>
      <div className="map-detail-head">
        <span className="map-detail-icon map-tool-icon" data-tool="nether">
          <ToolIcon name="portal" size={22} />
        </span>
        <div className="map-detail-title">
          <h2>{def.label}</h2>
          <p>Cada bloque en el Nether equivale a 8 en la superficie. Te decimos dónde poner cada portal.</p>
        </div>
        <button type="button" className="map-icon-btn" aria-label="Cerrar el atajo por el Nether" title="Cerrar" onClick={onClose}>
          <Icon name="close" size={18} />
        </button>
      </div>

      <div className="map-tool-points">
        {def.points.map(({ key, label }) => (
          <PointRow
            key={key}
            label={label}
            pointKey={key}
            point={tool[key]}
            markerId={tool[`${key}Id`]}
            places={places}
            markerOf={markerOf}
            waiting={tool.waiting}
            onSetPoint={onSetPoint}
            onTypePoint={onTypePoint}
            onWait={onWait}
          />
        ))}
      </div>

      {tool.waiting && (
        <p className="map-zone-hint" aria-live="polite">
          {WAIT_HINTS[tool.waiting]} También con clic derecho (o manteniendo el dedo):{' '}
          {tool.waiting === 'from' ? '«Ir por el Nether desde aquí»' : '«Ir por el Nether hasta aquí»'}.
        </p>
      )}

      {result ? (
        <div className="map-tool-result">
          <ShortcutResult plan={result.plan} matches={result.matches} from={tool.from} fromName={nameOf(tool.fromId)} toName={nameOf(tool.toId)} />
          <p className="map-zone-hint">{portalSaveHint(toSave)}</p>
          <div className="map-btn-row">
            <button type="button" className="map-btn-primary" disabled={saving || toSave.length === 0} onClick={onSavePortals}>
              <Icon name="pin" size={18} />
              Guardar portales como marcadores
            </button>
          </div>
          <div className="map-btn-row">
            <button type="button" className="map-btn-secondary" onClick={onCopy}>
              <Icon name="copy" size={18} />
              Copiar coordenadas
            </button>
            <button type="button" className="map-btn-secondary" onClick={onClose}>
              Terminar
            </button>
          </div>
        </div>
      ) : (
        <>
          {!tool.waiting && <p className="map-zone-hint">Elige o escribe los dos puntos para ver la ruta.</p>}
          <div className="map-btn-row">
            <button type="button" className="map-btn-secondary" onClick={onClose}>
              Terminar
            </button>
          </div>
        </>
      )}
    </aside>
  );
}
