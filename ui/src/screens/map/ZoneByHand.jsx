// "Dibujar la mía", en el panel de "Zonas": la forma, un ejemplo animado de cómo se dibuja y, ya dibujada, sus
// medidas para escribirlas. Lo que pasa con cada cambio está en ui/src/map/zone-tool.mjs; los estilos, en zones.css.

import { useId, useState } from 'react';
import { Icon } from '../../map/icons.jsx';
import { ZONE_MODES, beginDrawing, canClose, canRemoveCorner, closeZone, cornersOf, removeCorner, setRadius, setSize, setSnap, setZoneMode } from '../../map/zone-tool.mjs';
import { AREA_OFFSET_MAX, AREA_RADIUS_MAX } from '../../../../core/api/contract.mjs';
import { zoneSize } from '../../../../core/zones/area.mjs';
import { formatNumber, perLanguage, t, tn } from '../../../../core/i18n/index.mjs';

const SHAPES = perLanguage(() => ({ circle: t('Círculo'), rect: t('Rectángulo'), free: t('Libre||forma') }));

/** Con más esquinas que estas, de lejos no se ven todas (cornersCrowded en zone-shapes.mjs). */
const MANY_CORNERS = 12;

/** Cómo se dibuja cada forma: el gesto y lo que hace. */
function stepsOf(mode, touch) {
  const free = touch
    ? [
        { id: 'corner', key: t('Toca||gesto'), text: t('Pone cada esquina') },
        { id: 'end', key: t('Toca la primera'), text: t('Termina la forma') },
      ]
    : [
        { id: 'corner', key: t('Clic'), text: t('Pone cada esquina') },
        { id: 'end', key: t('Doble clic'), text: t('Termina la forma') },
      ];
  if (mode === 'free') return free;
  return [
    { id: 'draw', key: t('Arrastra'), text: mode === 'circle' ? t('Del centro a la orilla') : t('De una esquina a la opuesta') },
    touch ? { id: 'map', key: t('Dos dedos'), text: t('Mueven el mapa') } : { id: 'map', key: t('Botón de en medio'), text: t('Mueve el mapa') },
  ];
}

/** Las esquinas del ejemplo de "Libre", en pixeles del dibujo (zones.css mueve el puntero por las mismas). */
const FREE_SCENE = [[60, 30], [150, 18], [204, 60], [160, 110], [84, 96]];

/** El ejemplo: una mano que dibuja esa forma sobre un pedazo de mapa. */
function Scene({ mode, touch }) {
  return (
    <div className="pick-scene" aria-hidden="true">
      <div className="pick-scene-map zone-scene" data-mode={mode}>
        {mode === 'free' ? (
          <svg width="264" height="132" focusable="false">
            <polygon className="zone-scene-fill" points={FREE_SCENE.join(' ')} />
            <polygon className="zone-scene-line" points={FREE_SCENE.join(' ')} pathLength="1" />
            {FREE_SCENE.map(([x, y], i) => (
              <rect key={x} className="zone-scene-corner" data-corner={i} x={x - 4} y={y - 4} width="8" height="8" />
            ))}
          </svg>
        ) : (
          <span className="zone-scene-shape" />
        )}
        <span className="pick-scene-pointer" data-touch={touch || undefined} />
      </div>
    </div>
  );
}

/** Lo que se puede hacer ya dibujada, o el toque que falta. */
function hintOf(tool, touch) {
  if (!tool.zone) {
    if (tool.mode === 'circle') return t('Ahora toca hasta dónde llega.');
    if (tool.mode === 'rect') return t('Ahora toca la esquina opuesta.');
    return canClose(tool) ? t('Sigue con la próxima esquina, o toca la primera para terminar.') : t('Sigue con la próxima esquina.');
  }
  if (tool.mode === 'circle') return t('Arrastra la orilla para cambiar el tamaño, o el centro para moverla.');
  if (tool.mode === 'rect') return t('Arrastra una esquina para cambiar el tamaño, o el centro para moverla.');
  if (cornersOf(tool.zone).length > MANY_CORNERS) return t('Arrastra una esquina para cambiarla, o el centro para moverla. Si no ves sus esquinas, acércate.');
  return touch ? t('Arrastra una esquina para moverla, o la mitad de un lado para agregar otra.') : t('Arrastra una esquina para moverla, o la mitad de un lado para agregar otra. Con Suprimir quitas la elegida.');
}

/** Una medida en bloques. Mientras se escribe manda el texto; si el dibujo cambia por otro lado, lo sigue. */
function SizeField({ label, value, max, onChange }) {
  const [text, setText] = useState(/** @type {string|null} */ (null));
  const n = Number((text ?? '').replace(/\s/g, ''));
  const bad = text !== null && text !== '' && !(Number.isInteger(n) && n >= 1 && n <= max);
  const errorId = useId();
  return (
    <label className="zone-size-field">
      <span>{label}</span>
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={text ?? (value === null ? '' : String(value))}
        aria-invalid={bad || undefined}
        aria-describedby={bad ? errorId : undefined}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          const next = e.target.value;
          setText(next);
          const typed = Number(next.replace(/\s/g, ''));
          if (next.trim() && Number.isInteger(typed) && typed >= 1 && typed <= max) onChange(typed);
        }}
        onBlur={() => setText(null)}
      />
      {bad && (
        <small id={errorId} className="map-field-error">
          {t('De 1 a {max}', { max: formatNumber(max) })}
        </small>
      )}
    </label>
  );
}

function Sizes({ tool, centerOfView, onChange }) {
  const { zone, mode } = tool;
  const size = zone ? zoneSize(zone) : null;
  if (mode === 'circle') {
    return (
      <div className="zone-sizes">
        <SizeField label={t('Radio, en bloques')} value={zone ? zone.area.r : null} max={AREA_RADIUS_MAX} onChange={(r) => onChange((prev) => setRadius(prev, r, centerOfView()))} />
      </div>
    );
  }
  return (
    <div className="zone-sizes">
      <SizeField label={t('De este a oeste')} value={size?.width ?? null} max={2 * AREA_OFFSET_MAX} onChange={(w) => onChange((prev) => setSize(prev, w, prev.zone ? zoneSize(prev.zone).depth : w, centerOfView()))} />
      <span className="zone-sizes-by" aria-hidden="true">
        ×
      </span>
      <SizeField label={t('De norte a sur')} value={size?.depth ?? null} max={2 * AREA_OFFSET_MAX} onChange={(d) => onChange((prev) => setSize(prev, prev.zone ? zoneSize(prev.zone).width : d, d, centerOfView()))} />
    </div>
  );
}

function Corners({ tool, onChange }) {
  const count = tool.zone ? cornersOf(tool.zone).length : tool.path.length;
  if (!count) return null;
  return (
    <div className="zone-corners">
      <span aria-live="polite">{tn(count, '{n} esquina', '{n} esquinas')}</span>
      {canClose(tool) && (
        <button type="button" className="map-btn-secondary" onClick={() => onChange(closeZone)}>
          <Icon name="check" size={18} />
          {t('Cerrar la forma')}
        </button>
      )}
      {canRemoveCorner(tool) && (
        <button type="button" className="map-btn-secondary" onClick={() => onChange((prev) => removeCorner(prev, prev.corner))}>
          {t('Quitar la esquina {n}', { n: tool.corner + 1 })}
        </button>
      )}
    </div>
  );
}

/** @param {Pick<Parameters<typeof import('./ZoneToolPanel.jsx').default>[0], 'tool'|'touch'|'centerOfView'|'onChange'>} props */
export default function ZoneByHand({ tool, touch, centerOfView, onChange }) {
  const { mode } = tool;
  const empty = !tool.zone && !tool.path.length;
  return (
    <>
      <div className="zone-modes" role="group" aria-label={t('Forma')}>
        {ZONE_MODES.map((id) => (
          <button key={id} type="button" className="zone-mode" aria-pressed={mode === id} onClick={() => onChange((prev) => beginDrawing(setZoneMode(prev, id)))}>
            <Icon name={`shape_${id}`} size={32} art={32} />
            {SHAPES()[id]}
          </button>
        ))}
      </div>

      {empty ? (
        <div className="pick-guide">
          <Scene key={mode} mode={mode} touch={touch} />
          <ul className="pick-steps">
            {stepsOf(mode, touch).map((s) => (
              <li key={s.id}>
                <span className="pick-keys">
                  <kbd>{s.key}</kbd>
                </span>
                {s.text}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="map-zone-hint">{hintOf(tool, touch)}</p>
      )}

      {mode === 'free' ? (
        <Corners tool={tool} onChange={onChange} />
      ) : (
        <div className="zone-block">
          {empty && <span className="map-label">{t('O escribe cuánto mide')}</span>}
          <Sizes tool={tool} centerOfView={centerOfView} onChange={onChange} />
        </div>
      )}

      {mode !== 'circle' && (
        <label className="zone-snap">
          <input type="checkbox" checked={tool.chunks} onChange={(e) => onChange((prev) => setSnap(prev, e.target.checked))} />
          <span>
            {t('Cuadrarla con los chunks')}
            <small>{t('Sus esquinas quedan justo en la orilla de un chunk, que mide 16 × 16 bloques.')}</small>
          </span>
        </label>
      )}
    </>
  );
}
