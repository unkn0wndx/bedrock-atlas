// "Preparar una aventura": eliges a dónde vas y te arma la lista, cómo llegar y qué te espera.
// Los datos y las cuentas están en core/guides/adventure/.
//
// params: { trip }, el id del destino; sin él, se elige. Cada destino se abre
// navegando, para que "Volver a …" del mapa y el botón Atrás regresen a él.

import { useEffect, useRef } from 'react';
import { cleanNotes, emptyTrip, openStage, toggleRow } from '../../../../../core/guides/adventure/notes.mjs';
import { TRIP_VERSIONS, tripById } from '../../../../../core/guides/adventure/plan.mjs';
import { gameGuide } from '../../../../../core/guides/registry.mjs';
import GuideFrame, { useGuideVersion } from '../kit/GuideFrame.jsx';
import { useGuideMemory } from '../kit/use-guide-memory.js';
import { GUIDE_ICON } from './icons.mjs';
import TripDetail from './TripDetail.jsx';
import TripPicker from './TripPicker.jsx';
import './adventure.css';
import { perLanguage, t } from '../../../../../core/i18n/index.mjs';

/** El botón de regreso a la lista de destinos. */
const OTHERS = perLanguage(() => t('Otras aventuras'));

/** @param {import('../registry.js').GuideProps} props */
export default function AdventureGuide({ world, params, back, onFind, onOpenGuide }) {
  const { title, summary } = gameGuide('adventure');
  const version = useGuideVersion(world, TRIP_VERSIONS);
  const [notes, setNotes] = useGuideMemory(world?.id, 'adventure', cleanNotes);
  const trip = tripById(params.trip);
  const headRef = useRef(null);

  // El botón que se tocó ya no está: el foco pasa al título de lo que se abrió.
  useEffect(() => {
    if (document.activeElement === document.body) headRef.current?.focus({ preventScroll: true });
  }, []);

  const here = trip ? trip.title : OTHERS();
  const openGuide = (id, next) => onOpenGuide(id, next, here);
  const openTrip = (id) => openGuide('adventure', id ? { trip: id } : {});

  return (
    <GuideFrame title={title} lead={summary} rows={GUIDE_ICON} version={version} back={back}>
      {trip ? (
        <TripDetail
          headRef={headRef}
          id={trip.id}
          version={version.version}
          world={world}
          notes={notes}
          onParty={(party) => setNotes((n) => ({ ...n, party }))}
          onToggle={(row) => setNotes((n) => toggleRow(n, row))}
          onEmpty={() => setNotes((n) => emptyTrip(n, trip.id))}
          onStage={(stage) => setNotes((n) => openStage(n, trip.id, stage))}
          onOpenTrip={openTrip}
          onOpenGuide={openGuide}
          others={back.label === OTHERS() ? null : OTHERS()}
          onFind={onFind}
        />
      ) : (
        <TripPicker headRef={headRef} version={version.version} notes={notes} onPick={openTrip} />
      )}
    </GuideFrame>
  );
}
