// Un destino: para qué vale la pena, sus etapas y, de la que se ve, la lista, cómo llegar y qué
// te espera.

import { useId, useRef } from 'react';
import Icon from '../../../components/Icon.jsx';
import { keepFocus } from '../../../components/keep-focus.js';
import { progress, tripPlan } from '../../../../../core/guides/adventure/plan.mjs';
import { PixelIcon } from '../../../map/icons.jsx';
import FindOnMap from '../kit/FindOnMap.jsx';
import { TRIP_ICONS } from './icons.mjs';
import Level from './Level.jsx';
import PackList, { TripLink } from './PackList.jsx';
import { partyNote } from './text.js';
import { perLanguage, t } from '../../../../../core/i18n/index.mjs';

const PARTIES = perLanguage(() => [
  { id: 'solo', label: t('Voy solo') },
  { id: 'team', label: t('Vamos varios') },
]);

/**
 * @param {{
 *   headRef: import('react').RefObject<HTMLHeadingElement>, id: string, version: string, world: object|null,
 *   notes: import('../../../../../core/guides/adventure/notes.mjs').AdventureNotes,
 *   onParty: (party: 'solo'|'team') => void, onToggle: (row: import('../../../../../core/guides/adventure/plan.mjs').PackRow) => void, onEmpty: () => void,
 *   onStage: (stage: string) => void, onOpenTrip: (id: string|null) => void,
 *   onOpenGuide: import('../registry.js').GuideProps['onOpenGuide'], onFind: import('../registry.js').GuideProps['onFind'],
 *   others: string|null,  el botón a la lista de destinos; null si el de arriba ya lleva ahí
 * }} props
 */
export default function TripDetail({ headRef, id, version, world, notes, onParty, onToggle, onEmpty, onStage, onOpenTrip, onOpenGuide, onFind, others }) {
  const uid = useId();
  const stageRef = useRef(null);
  const plan = tripPlan(id, version, notes.party);
  const { have } = notes;
  const { done, total, any } = progress(plan, have);
  const at = Math.max(0, plan.stages.findIndex((s) => s.id === notes.stages[id]));
  const stage = plan.stages[at];
  const next = plan.stages[at + 1];
  const gone = plan.availability === 'no';
  const lists = { have, onToggle, world, onFind, onOpenGuide, onOpenTrip };
  const teamNote = partyNote(plan, stage, notes.party);

  const goNext = () => {
    onStage(next.id);
    stageRef.current?.focus({ preventScroll: true });
    stageRef.current?.scrollIntoView({ block: 'start' });
  };

  return (
    <>
      {others && (
        <button type="button" className="btn btn-sm adventure-others" onClick={() => onOpenTrip(null)}>
          <Icon name="back" size={16} />
          {others}
        </button>
      )}

      {gone && (
        <p className="notice notice-warn">
          <Icon name="warning" className="notice-icon" />
          <span>
            {t('En Bedrock {version} todavía no existe. Desde la {since}.', { version, since: plan.since })}
          </span>
        </p>
      )}
      {plan.availability === 'experiment' && (
        <p className="notice notice-warn">
          <Icon name="warning" className="notice-icon" />
          <span>{t('En Bedrock {version} solo está si el mundo tiene prendido su experimento. Sin experimentos, desde la {since}.', { version, since: plan.since })}</span>
        </p>
      )}

      <section className="guide-card adventure-head" aria-labelledby={`${uid}-title`}>
        <span className="slot slot-lg" aria-hidden="true">
          <PixelIcon rows={TRIP_ICONS[id]} size={48} />
        </span>
        <div className="adventure-head-text">
          <h2 id={`${uid}-title`} ref={headRef} tabIndex={-1}>
            {plan.title}
          </h2>
          <p className="adventure-head-level">
            <Level level={plan.level} />
            <span>{plan.levelWhy}</span>
          </p>
        </div>
        <ul className="adventure-gains" aria-label={t('Qué consigues')}>
          {plan.gains.map((g) => (
            <li key={g}>
              <Icon name="check" size={16} />
              {g}
            </li>
          ))}
        </ul>
      </section>

      {!gone && (
        <>
          {plan.stages.length > 1 && (
            <nav className="adventure-stages" aria-label={t('Etapas')}>
              {plan.stages.map((s, i) => (
                <button key={s.id} type="button" aria-current={i === at ? 'step' : undefined} onClick={() => onStage(s.id)}>
                  <span className="adventure-stage-n">{i + 1}</span>
                  {s.title}
                </button>
              ))}
            </nav>
          )}

          <div className="guide-columns adventure-columns" ref={stageRef} tabIndex={-1} role="group" aria-label={stage.title}>
            <section className="guide-card" aria-labelledby={`${uid}-pack`}>
              <div className="adventure-pack-head">
                <h2 id={`${uid}-pack`}>{t('Lo que llevas')}</h2>
                <div className="segmented" role="group" aria-label={t('Cuántos van')}>
                  {PARTIES().map((p) => (
                    <button key={p.id} type="button" aria-pressed={notes.party === p.id} onClick={() => onParty(p.id)}>
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
              {teamNote && <p className="adventure-hint">{teamNote}</p>}
              {stage.extra && <p className="adventure-hint">{t('Además de lo de la etapa anterior.')}</p>}
              <h3 id={`${uid}-must`}>{t('Indispensable')}</h3>
              <PackList rows={stage.must} labelledBy={`${uid}-must`} {...lists} />
              {stage.help.length > 0 && (
                <>
                  <h3 id={`${uid}-help`}>{t('Ayuda')}</h3>
                  <PackList rows={stage.help} labelledBy={`${uid}-help`} {...lists} />
                </>
              )}
              <div className="adventure-pack-foot">
                <span role="status">
                  {plan.stages.length > 1 ? t('Llevas {done} de {total} indispensables en total', { done, total }) : t('Llevas {done} de {total} indispensables', { done, total })}
                </span>
                {any && (
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    onClick={(e) => {
                      keepFocus(e);
                      onEmpty();
                    }}
                  >
                    {t('Vaciar lista')}
                  </button>
                )}
              </div>
            </section>

            <div className="adventure-side">
              {(stage.places.length > 0 || stage.arrive.length > 0 || stage.after) && (
                <section className="guide-card" aria-labelledby={`${uid}-arrive`}>
                  <h2 id={`${uid}-arrive`}>{t('Cómo llegar')}</h2>
                  {stage.after && (
                    <div className="adventure-before">
                      <span>{t('Primero:')}</span>
                      <TripLink id={stage.after} onOpenTrip={onOpenTrip} />
                    </div>
                  )}
                  {stage.arrive.map((line) => (
                    <p key={line}>{line}</p>
                  ))}
                  {stage.places.length > 0 &&
                    (world ? (
                      <div className="adventure-find">
                        <span className="adventure-find-label">{t('El más cercano en tu mapa')}</span>
                        {stage.places.map((p) => (
                          <FindOnMap key={`${p.kind}|${p.id}`} place={p} world={world} onFind={onFind} />
                        ))}
                      </div>
                    ) : (
                      <p className="muted">{t('Agrega un mundo y te lo busco en su mapa.')}</p>
                    ))}
                </section>
              )}
              {(stage.steps.length > 0 || stage.dangers.length > 0) && (
                <section className="guide-card" aria-labelledby={`${uid}-expect`}>
                  <h2 id={`${uid}-expect`}>{t('Qué te espera')}</h2>
                  {stage.steps.length > 0 && (
                    <ol className="step-list">
                      {stage.steps.map((line) => (
                        <li key={line}>
                          <span>{line}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                  {stage.dangers.length > 0 && (
                    <>
                      <h3>{t('Cuidado')}</h3>
                      <ul className="adventure-dangers">
                        {stage.dangers.map((line) => (
                          <li key={line}>
                            <Icon name="warning" size={16} />
                            <span>{line}</span>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </section>
              )}
              {next && (
                <button type="button" className="btn btn-primary adventure-next" onClick={goNext}>
                  {t('Sigue: {title}', { title: next.title })}
                  <Icon name="arrowRight" size={16} />
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
}
