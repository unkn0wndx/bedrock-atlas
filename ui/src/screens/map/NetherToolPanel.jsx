// Panel de "Atajo por el Nether" en el mapa. De arriba a abajo: el resultado y "Guardar
// portales" (o qué falta para tenerlo), de dónde sales y a dónde vas (un marcador, X y Z
// escritas o un punto elegido en el mapa), los pasos y los avisos (ShortcutResult.jsx). El
// lugar del resultado siempre mide lo mismo: al escribir, los campos no se mueven.
// Va en lugar del detalle (al lado del mapa o en el panel de abajo).
// Los cálculos están en ui/src/map/nether-tool.mjs.

import { useId } from 'react';
import { Icon, StructureIcon, ToolIcon } from '../../map/icons.jsx';
import { MarkerChip } from '../../map/MarkerBadge.jsx';
import { toolDef } from '../../map/map-tools.mjs';
import { portalSaveHint } from '../../map/nether-tool.mjs';
import { ShortcutStats, ShortcutSteps } from '../tools/ShortcutResult.jsx';
import '../tools/tools.css';
import { isTouch } from './is-touch.js';
import ToolPointFields from './ToolPointFields.jsx';
import { perLanguage, t } from '../../../../core/i18n/index.mjs';

const SELECT_LABELS = perLanguage(() => ({ from: t('Lugar de salida'), to: t('Lugar de destino') }));
const PICK_LABELS = perLanguage(() => ({ from: t('Elegir la salida en el mapa'), to: t('Elegir el destino en el mapa') }));
const WAIT_HINTS = perLanguage(() => ({
  from: t('Toca el mapa, una estructura o un marcador para elegir desde dónde sales, o escribe X y Z.'),
  to: t('Toca el mapa, una estructura o un marcador para elegir hasta dónde vas, o escribe X y Z.'),
}));
const MENU_HINTS = perLanguage(() => ({
  from: t('También con clic derecho (o manteniendo el dedo): «Ir por el Nether desde aquí».'),
  to: t('También con clic derecho (o manteniendo el dedo): «Ir por el Nether hasta aquí».'),
}));
const TOUCH_MENU_HINTS = perLanguage(() => ({
  from: t('También manteniendo el dedo en el mapa: «Ir por el Nether desde aquí».'),
  to: t('También manteniendo el dedo en el mapa: «Ir por el Nether hasta aquí».'),
}));

function PointRow({ label, pointKey, point, placeId, marker, structureType, name, places, waiting, hintId, onSetPoint, onTypePoint, onWait }) {
  const inList = places.some((p) => p.id === placeId);
  return (
    <div className="map-tool-point-row" role="group" aria-label={label}>
      <div className="map-tool-place">
        <span className="map-tool-point-name" aria-hidden="true">
          {label}
        </span>
        {marker && <MarkerChip marker={marker} size={28} />}
        {structureType && <StructureIcon type={structureType} size={28} tight />}
        <select
          className="tools-select"
          aria-label={SELECT_LABELS()[pointKey]}
          value={inList ? placeId : ''}
          onChange={(e) => {
            const m = places.find((p) => p.id === e.target.value);
            if (m) onSetPoint(pointKey, m);
          }}
        >
          <option value="" disabled>
            {name ?? (point ? t('Un punto del mapa') : t('Elige un lugar…'))}
          </option>
          {places.map((m) => (
            <option key={m.id} value={m.id}>
              {m.dim === 'nether' ? `${m.label} (Nether)` : m.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="map-btn-secondary map-tool-pick map-tool-pick-icon"
          aria-label={PICK_LABELS()[pointKey]}
          title={PICK_LABELS()[pointKey]}
          aria-pressed={waiting === pointKey}
          onClick={() => onWait(pointKey)}
        >
          <Icon name="target" size={20} />
        </button>
      </div>
      <ToolPointFields point={point} onType={(p) => onTypePoint(pointKey, p)} describedBy={hintId} />
    </div>
  );
}

/**
 * @param {{
 *   tool: import('../../map/map-tools.mjs').NetherTool,
 *   result: ReturnType<typeof import('../../map/nether-tool.mjs').netherToolPlan>,
 *   places: { id: string, dim: 'overworld'|'nether', x: number, z: number, label: string }[],
 *   markerOf: (id: string|null) => import('../../../../core/api/contract.mjs').Marker|null,
 *   fromName: string|null,
 *   toName: string|null,
 *   toSave: object[],
 *   saving: boolean,
 *   onSetPoint: (key: 'from'|'to', place: { id: string, dim: string, x: number, z: number }) => void,
 *   onTypePoint: (key: 'from'|'to', point: { x: number, z: number }|null) => void,
 *   onWait: (key: 'from'|'to') => void,
 *   onSavePortals: () => void,
 *   onCopy: () => void,
 *   onClose: () => void,
 * }} props
 *   places: "Tú" y los marcadores para elegir (superficie y Nether). fromName y toName: el nombre del
 *   marcador o de la estructura de cada punto (null si es un punto suelto). toSave: los
 *   portales que faltan en tus marcadores (portalMarkersToSave). onTypePoint: X y Z escritas,
 *   en bloques de la superficie (null si no sirven).
 */
export default function NetherToolPanel({
  tool,
  result,
  places,
  markerOf,
  fromName,
  toName,
  toSave,
  saving,
  onSetPoint,
  onTypePoint,
  onWait,
  onSavePortals,
  onCopy,
  onClose,
}) {
  const def = toolDef('nether');
  const hintId = useId();
  const names = { from: fromName, to: toName };
  return (
    <aside className="map-panel map-tool-panel" aria-label={def.label}>
      <div className="map-detail-head">
        <span className="map-detail-icon map-tool-icon" data-tool="nether">
          <ToolIcon name="portal" size={22} />
        </span>
        <div className="map-detail-title">
          <h2 tabIndex={-1}>{def.label}</h2>
          <p>{t('Un bloque en el Nether son 8 en la superficie.')}</p>
        </div>
        <button type="button" className="map-icon-btn" aria-label={t('Cerrar el atajo por el Nether')} title={t('Cerrar')} onClick={onClose}>
          <Icon name="close" size={18} />
        </button>
      </div>

      <div className="map-tool-slot" aria-live="polite">
        {result ? (
          <>
            <ShortcutStats plan={result.plan} />
            {toSave.length > 0 ? (
              <>
                <button type="button" className="map-btn-primary" disabled={saving} onClick={onSavePortals}>
                  <Icon name="pin" size={18} />
                  {saving ? t('Guardando…') : t('Guardar los portales')}
                </button>
                <p className="map-zone-hint">{portalSaveHint(toSave)}</p>
              </>
            ) : (
              <p className="map-tool-done">
                <Icon name="check" size={18} />
                {portalSaveHint(toSave)}
              </p>
            )}
          </>
        ) : (
          <p className="map-tool-wait">
            {tool.waiting ? (
              <>
                {WAIT_HINTS()[tool.waiting]} {(isTouch() ? TOUCH_MENU_HINTS() : MENU_HINTS())[tool.waiting]}
              </>
            ) : (
              t('Elige o escribe los dos puntos para ver cuánto te ahorras y dónde va cada portal.')
            )}
          </p>
        )}
      </div>

      <div className="map-tool-points">
        {def.points.map(({ key, label }) => (
          <PointRow
            key={key}
            label={label}
            pointKey={key}
            point={tool[key]}
            placeId={tool[`${key}Id`]}
            marker={markerOf(tool[`${key}Id`])}
            structureType={tool[`${key}Type`]}
            name={names[key]}
            places={places}
            waiting={tool.waiting}
            hintId={hintId}
            onSetPoint={onSetPoint}
            onTypePoint={onTypePoint}
            onWait={onWait}
          />
        ))}
        <p id={hintId} className="map-tool-coords">
          {result && tool.waiting ? WAIT_HINTS()[tool.waiting] : t('X y Z de la superficie, aunque estés viendo el Nether.')}
        </p>
      </div>

      {result && <ShortcutSteps plan={result.plan} matches={result.matches} crossed={result.crossed} from={tool.from} to={tool.to} fromName={fromName} toName={toName} />}

      <div className="map-btn-row">
        {result && (
          <button type="button" className="map-btn-secondary" onClick={onCopy}>
            <Icon name="copy" size={18} />
            {t('Copiar coordenadas')}
          </button>
        )}
        <button type="button" className="map-btn-secondary" onClick={onClose}>
          {t('Terminar')}
        </button>
      </div>
    </aside>
  );
}
