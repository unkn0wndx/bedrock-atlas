import { useState } from 'react';
import { parseCoordinate, planNetherShortcut } from '../../../../core/tools/index.mjs';
import { MarkerChip } from '../../map/MarkerBadge.jsx';
import CoordFields from './CoordFields.jsx';
import { DIRECTION_WORDS, blocksAway, formatWalk, markerName } from './text.js';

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

function WarnIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" strokeWidth="2" aria-hidden="true">
      <path d="M12 3l10 18H2zM12 10v5M12 18h.01" />
    </svg>
  );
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

/**
 * Tarjeta "Atajo por el Nether".
 * @param {{ places: import('../../../../core/api/contract.mjs').Marker[],
 *           portals: import('../../../../core/tools/nether.mjs').KnownPortal[] }} props
 *   places: marcadores de la superficie para elegir. portals: portales conocidos (cualquier dimensión).
 */
export default function NetherShortcutCard({ places, portals }) {
  const [points, setPoints] = useState(() => defaultPoints(places));
  const { a, b } = points;

  const nameOf = (p) => {
    const m = p.place === OTHER ? null : places.find((x) => x.id === p.place);
    return m ? markerName(m) : 'ese punto';
  };

  const from = { x: parseCoordinate(a.x), z: parseCoordinate(a.z) };
  const to = { x: parseCoordinate(b.x), z: parseCoordinate(b.z) };
  const ready = [from.x, from.z, to.x, to.z].every((v) => v !== null);
  const plan = ready ? planNetherShortcut(from, to, { knownPortals: portals }) : null;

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

      {plan ? (
        <ShortcutResult plan={plan} fromName={nameOf(a)} toName={nameOf(b)} />
      ) : (
        <p className="tools-hint">Escribe X y Z de los dos puntos para ver la ruta.</p>
      )}
    </section>
  );
}

/** @param {{ plan: import('../../../../core/tools/nether.mjs').NetherShortcut, fromName: string, toName: string }} props */
function ShortcutResult({ plan, fromName, toName }) {
  const { netherFrom: na, netherTo: nb, arrival: out } = plan;
  const portalWarnings = [];
  const nearArrival = plan.nearbyPortals.arrival[0];
  if (nearArrival) {
    portalWarnings.push(
      <li key="arrival">
        Ya hay un portal tuyo, <strong>{markerName(nearArrival)}</strong>, {blocksAway(nearArrival.distance)} de donde
        sales: el juego puede mandarte a ese en lugar de crear uno nuevo.
      </li>,
    );
  }
  const nearTarget = plan.nearbyPortals.netherTarget[0];
  if (nearTarget) {
    portalWarnings.push(
      <li key="nether">
        En el Nether ya tienes un portal, <strong>{markerName(nearTarget)}</strong>, {blocksAway(nearTarget.distance)}{' '}
        de donde construirías el nuevo. Puede que te sirva ese, o que los dos se mezclen.
      </li>,
    );
  }

  return (
    <>
      <div className="tools-stats">
        <div className="tools-stat">
          <span>Por la superficie</span>
          <span className="tools-stat-value">{plan.overworldDistance}</span>
          <span>bloques · {formatWalk(plan.walkSeconds.overworld)}</span>
        </div>
        <div className="tools-stat tools-stat--nether">
          <span>Por el Nether</span>
          <span className="tools-stat-value">{plan.netherDistance}</span>
          <span>bloques · {formatWalk(plan.walkSeconds.nether)}</span>
        </div>
        <div className="tools-stat tools-stat--saved">
          <span>Te ahorras</span>
          <span className="tools-stat-value">{plan.saved}</span>
          <span>bloques de camino</span>
        </div>
      </div>

      <ol className="tools-steps">
        <li className="tools-step">
          <span className="tools-step-num" aria-hidden="true">1</span>
          <span className="tools-step-text">
            Entra al Nether desde tu portal en {fromName}. Saldrás cerca de{' '}
            <strong>X {na.x}, Z {na.z}</strong> del Nether.
          </span>
        </li>
        <li className="tools-step">
          <span className="tools-step-num tools-step-num--nether" aria-hidden="true">2</span>
          <span className="tools-step-text">
            {plan.direction ? (
              <>
                Camina {plan.netherDistance} bloques hacia el {DIRECTION_WORDS[plan.direction]} y construye un portal en{' '}
              </>
            ) : (
              <>Ahí mismo construye un portal, en </>
            )}
            <strong>X {nb.x}, Z {nb.z}</strong> del Nether.
          </span>
        </li>
        <li className="tools-step">
          <span className="tools-step-num tools-step-num--out" aria-hidden="true">3</span>
          <span className="tools-step-text">
            Al cruzarlo apareces cerca de <strong>X {out.x}, Z {out.z}</strong> en la superficie,{' '}
            {blocksAway(plan.arrivalOffset)} de {toName}.
          </span>
        </li>
      </ol>

      <div className="tools-warn" role="note">
        <WarnIcon />
        {portalWarnings.length ? (
          <ul className="tools-warn-list">
            {portalWarnings}
            <li>Deja los portales separados para que no se mezclen.</li>
          </ul>
        ) : (
          <span>
            Si ya hay otro portal cerca del punto de salida, el juego puede mandarte a ese. Deja los portales separados
            para que no se mezclen.
          </span>
        )}
      </div>
    </>
  );
}
