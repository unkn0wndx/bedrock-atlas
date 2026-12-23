// "¿A dónde vas?": los destinos por dimensión, con lo que se consigue y qué tan difíciles son.

import { tripPlan, progress } from '../../../../../core/guides/adventure/plan.mjs';
import { TRIPS } from '../../../../../core/guides/adventure/trips.mjs';
import { PixelIcon } from '../../../map/icons.jsx';
import { TRIP_ICONS } from './icons.mjs';
import Level from './Level.jsx';
import { sinceText } from './text.js';

const DIMS = [
  { id: 'overworld', title: 'En la superficie' },
  { id: 'nether', title: 'En el Nether' },
  { id: 'end', title: 'En el End' },
];

/**
 * @param {{
 *   headRef: import('react').RefObject<HTMLHeadingElement>, version: string,
 *   notes: import('../../../../../core/guides/adventure/notes.mjs').AdventureNotes,
 *   onPick: (id: string) => void,
 * }} props
 */
export default function TripPicker({ headRef, version, notes, onPick }) {
  const have = new Set(notes.have);
  return (
    <>
      <h2 className="guide-subtitle" ref={headRef} tabIndex={-1}>
        ¿A dónde vas?
      </h2>
      {DIMS.map((dim) => (
        <section key={dim.id} className="adventure-dim" aria-label={dim.title}>
          <h3 className="adventure-dim-title">{dim.title}</h3>
          <div className="adventure-trips">
            {TRIPS.filter((t) => t.dim === dim.id).map((t) => (
              <TripCard key={t.id} trip={t} plan={tripPlan(t.id, version, notes.party)} have={have} onPick={onPick} />
            ))}
          </div>
        </section>
      ))}
    </>
  );
}

function TripCard({ trip, plan, have, onPick }) {
  const gone = plan.availability === 'no';
  const { done, total, any } = progress(plan, have);
  return (
    <button type="button" className="adventure-trip" disabled={gone} onClick={() => onPick(trip.id)}>
      <span className="slot" aria-hidden="true">
        <PixelIcon rows={TRIP_ICONS[trip.id]} size={32} />
      </span>
      <span className="adventure-trip-text">
        <span className="adventure-trip-name">{trip.title}</span>
        <span className="adventure-trip-gain">{trip.gain}</span>
        {gone ? (
          <span className="adventure-trip-note">{sinceText(trip)}</span>
        ) : (
          <span className="adventure-trip-meta">
            <Level level={trip.level} />
            {plan.availability === 'experiment' && <span>Con experimento</span>}
            {any && (
              <span className="adventure-trip-done">
                Llevas {done} de {total}
              </span>
            )}
          </span>
        )}
      </span>
    </button>
  );
}
