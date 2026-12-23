import { useState } from 'react';
import { parseCoordinate } from '../../../../core/tools/index.mjs';
import { MarkerChip } from '../../map/MarkerBadge.jsx';
import { planShortcut } from '../../map/nether-tool.mjs';
import CoordFields from './CoordFields.jsx';
import ShortcutResult from './ShortcutResult.jsx';
import { markerName } from './text.js';

const OTHER = 'other';

/** @param {{ id: string, x: number, z: number }} m */
const fromMarker = (m) => ({ place: m.id, x: String(m.x), z: String(m.z) });
const blank = () => ({ place: OTHER, x: '', z: '' });

/** Desde: tu base (o el primer marcador). Hasta: otro marcador, o un punto por escribir. */
function defaultPoints(places) {
  const base = places.find((m) => m.category === 'base') ?? places[0];
  const target = places.find((m) => m !== base);
  return { a: base ? fromMarker(base) : blank(), b: target ? fromMarker(target) : blank() };
}

function PointFieldset({ legend, selectLabel, point, places, onChange }) {
  const chosen = places.find((m) => m.id === point.place) ?? null;
  return (
    <fieldset className="tools-point">
      <legend>{legend}</legend>
      <div className="tools-place">
        {/* El color y el ícono del marcador elegido (la lista nativa no puede mostrarlos). */}
        {chosen && <MarkerChip marker={chosen} size={28} />}
        <select
          className="tools-select"
          aria-label={selectLabel}
          value={point.place}
          onChange={(e) => {
            const m = places.find((p) => p.id === e.target.value);
            onChange(m ? fromMarker(m) : { ...point, place: OTHER });
          }}
        >
          {places.map((m) => (
            <option key={m.id} value={m.id}>
              {markerName(m)}
            </option>
          ))}
          <option value={OTHER}>Otro punto</option>
        </select>
      </div>
      <CoordFields x={point.x} z={point.z} onChange={(field, value) => onChange({ ...point, [field]: value, place: OTHER })} />
    </fieldset>
  );
}

/** Un punto con X y Z escritos bien, o null. */
function pointOf(p) {
  const x = parseCoordinate(p.x);
  const z = parseCoordinate(p.z);
  return x === null || z === null ? null : { x, z };
}

/**
 * Tarjeta "Atajo por el Nether".
 * @param {{ places: import('../../../../core/api/contract.mjs').Marker[],
 *           portals: import('../../../../core/tools/nether.mjs').KnownPortal[],
 *           onShowOnMap?: (points: { from: {x: number, z: number}|null, to: {x: number, z: number}|null,
 *                                    fromId: string|null, toId: string|null }) => void }} props
 *   places: marcadores de la superficie para elegir. portals: portales conocidos (cualquier dimensión).
 *   onShowOnMap: "Ver en el mapa" con lo que tiene escrito ahora (un punto mal escrito va como null).
 */
export default function NetherShortcutCard({ places, portals, onShowOnMap }) {
  const [points, setPoints] = useState(() => defaultPoints(places));
  const { a, b } = points;

  const nameOf = (p) => {
    const m = p.place === OTHER ? null : places.find((x) => x.id === p.place);
    return m ? markerName(m) : 'ese punto';
  };

  const from = pointOf(a);
  const to = pointOf(b);
  const result = from && to ? planShortcut(from, to, portals) : null;

  return (
    <section className="tools-card tools-card--nether" aria-labelledby="tools-portal-title">
      <div>
        <h2 id="tools-portal-title" className="tools-card-title">Atajo por el Nether</h2>
        <p className="tools-card-lead">
          Cada bloque en el Nether equivale a 8 en la superficie. Te decimos dónde poner cada portal.
        </p>
      </div>

      <div className="tools-points">
        <PointFieldset
          legend="Desde"
          selectLabel="Lugar de salida"
          point={a}
          places={places}
          onChange={(p) => setPoints((s) => ({ ...s, a: p }))}
        />
        <PointFieldset
          legend="Hasta"
          selectLabel="Lugar de destino"
          point={b}
          places={places}
          onChange={(p) => setPoints((s) => ({ ...s, b: p }))}
        />
      </div>

      {result ? (
        <ShortcutResult plan={result.plan} matches={result.matches} from={from} fromName={nameOf(a)} toName={nameOf(b)} />
      ) : (
        <p className="tools-hint">Escribe X y Z de los dos puntos para ver la ruta.</p>
      )}

      {onShowOnMap && (
        <div className="tools-actions">
          <button
            type="button"
            className="tools-button tools-button--secondary"
            onClick={() =>
              onShowOnMap({
                from,
                to,
                fromId: a.place === OTHER ? null : a.place,
                toId: b.place === OTHER ? null : b.place,
              })
            }
          >
            Ver en el mapa
          </button>
        </div>
      )}
    </section>
  );
}
