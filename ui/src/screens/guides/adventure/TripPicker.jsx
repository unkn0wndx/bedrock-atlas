// "¿A dónde vas?": los destinos por dimensión, con lo que se consigue y qué tan difíciles son.

import { tripPlan, progress } from '../../../../../core/guides/adventure/plan.mjs';
import { TRIPS } from '../../../../../core/guides/adventure/trips.mjs';
import { PixelIcon } from '../../../map/icons.jsx';
import { TRIP_ICONS } from './icons.mjs';
import Level from './Level.jsx';
import { sinceText } from './text.js';
import { perLanguage, t } from '../../../../../core/i18n/index.mjs';

const DIMS = perLanguage(() => [
  { id: 'overworld', title: t('En la superficie') },
  { id: 'nether', title: t('En el Nether') },
  { id: 'end', title: t('En el End') },
]);

/**
 * @param {{
 *   headRef: import('react').RefObject<HTMLHeadingElement>, version: string,
 *   notes: import('../../../../../core/guides/adventure/notes.mjs').AdventureNotes,
 *   onPick: (id: string) => void,
 * }} props
 */
export default function TripPicker({ headRef, version, notes, onPick }) {
  return (
    <>
      <h2 className="guide-subtitle" ref={headRef} tabIndex={-1}>
        {t('¿A dónde vas?')}
      </h2>
      <div className="page-group adventure-dims">
        {DIMS().map((dim) => (
          <section key={dim.id} className="adventure-dim" aria-label={dim.title}>
            <h3 className="adventure-dim-title">{dim.title}</h3>
            <div className="adventure-trips">
              {TRIPS().filter((trip) => trip.dim === dim.id).map((trip) => (
                <TripCard key={trip.id} trip={trip} plan={tripPlan(trip.id, version, notes.party)} have={notes.have} onPick={onPick} />
              ))}
            </div>
          </section>
        ))}
      </div>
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
            {plan.availability === 'experiment' && <span>{t('Con experimento')}</span>}
            {any && (
              <span className="adventure-trip-done">
                {t('Llevas {done} de {total}', { done, total })}
              </span>
            )}
          </span>
        )}
      </span>
    </button>
  );
}
