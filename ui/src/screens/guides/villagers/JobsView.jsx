// "Por oficio": los 13 oficios y el comerciante errante, con lo que conviene de cada uno.

import { useState } from 'react';
import { PixelIcon } from '../../../map/icons.jsx';
import { traderFacts } from '../../../../../core/guides/villagers/how-to.mjs';
import { JOBS, WANDERING_TRADER, jobInfo, levelName, sellerName } from '../../../../../core/guides/villagers/jobs.mjs';
import { jobLevels } from '../../../../../core/guides/villagers/search.mjs';
import { Picker, usePicker } from '../kit/Picker.jsx';
import Slot from '../kit/Slot.jsx';
import { BlockRecipe, ExperimentNote, TradeRow, jobRows } from './parts.jsx';
import { t } from '../../../../../core/i18n/index.mjs';

export default function JobsView({ state, change, goTo, version, world, onFind }) {
  const { job } = state;
  const picker = usePicker(job !== null);

  return (
    <div className="guide-split">
      <Picker title={t('Oficios')} picker={picker} chosen={job && { name: sellerName(job), rows: jobRows(job) }} change={t('Ver otro')}>
        <div className="slot-grid">
          {[...JOBS(), WANDERING_TRADER()].map((j) => (
            <Slot
              key={j.id}
              rows={jobRows(j.id)}
              label={j.name}
              selected={j.id === job}
              onClick={() => {
                change({ job: j.id });
                picker.close();
              }}
            />
          ))}
        </div>
      </Picker>

      <div className="guide-result">
        {job ? (
          <JobDetail key={job} job={job} version={version} world={world} onFind={onFind} goTo={goTo} headRef={picker.result} />
        ) : (
          <p className="muted">{t('Elige un oficio para ver su bloque, cómo reconocerlo y sus mejores intercambios.')}</p>
        )}
      </div>
    </div>
  );
}

function JobDetail({ job, version, world, onFind, goTo, headRef }) {
  const [all, setAll] = useState(false);
  const walker = job === WANDERING_TRADER().id;
  const info = walker ? WANDERING_TRADER() : jobInfo(job);
  const levels = jobLevels(job, version);
  const total = levels.reduce((n, l) => n + l.trades.length, 0);
  const best = levels.reduce((n, l) => n + l.trades.filter((trade) => trade.best).length, 0);

  return (
    <>
      <article className="guide-card">
        <header className="villagers-seller">
          <span className="slot" aria-hidden="true">
            <PixelIcon rows={jobRows(job)} size={48} />
          </span>
          <div>
            <h2 className="guide-subtitle" ref={headRef} tabIndex={-1}>
              {info.name}
            </h2>
            <p>
              <span className="muted">{t('Se reconoce por:')}</span> {info.outfit}
            </p>
          </div>
        </header>
        {info.tip && <p>{info.tip}</p>}
        {walker ? (
          <ul className="bullets">
            {traderFacts(version).map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        ) : (
          <>
            <BlockRecipe job={job} />
            <div className="villagers-actions">
              <button type="button" className="btn btn-sm" onClick={() => goTo('how', { job })}>
                {t('Cómo conseguirlo')}
              </button>
            </div>
          </>
        )}
      </article>

      <article className="guide-card">
        <div className="villagers-list-head">
          <h2>{all ? (walker ? t('Lo que más interesa') : t('Todos sus intercambios')) : t('Lo que conviene')}</h2>
          {best < total && (
            <button type="button" className="btn btn-sm" aria-pressed={all} onClick={() => setAll(!all)}>
              {t('Ver los {total}', { total })}
            </button>
          )}
        </div>
        {levels.map(({ level, trades }) => {
          const shown = all ? trades : trades.filter((trade) => trade.best);
          return (
            <section key={level ?? 'x'} className="villagers-level">
              {level && (
                <h3 className="villagers-small-title">
                  {t('Nivel {level}: {name}', { level, name: levelName(level) })}
                </h3>
              )}
              {shown.length ? (
                <ul className="villagers-trades">
                  {shown.map((trade) => (
                    <TradeRow key={`${trade.give[0].item}|${trade.get.item}`} trade={trade} tag={all && trade.best ? t('Conviene') : null} />
                  ))}
                </ul>
              ) : (
                <p className="villagers-note">{t('Nada que destacar.')}</p>
              )}
            </section>
          );
        })}
        {walker && <p className="villagers-note">{t('También puede traer flores, semillas, tintes, corales y otras cosas de decoración.')}</p>}
      </article>
      <ExperimentNote job={job} version={version} world={world} onFind={onFind} />
    </>
  );
}
