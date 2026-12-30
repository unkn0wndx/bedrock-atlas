// "Velocidad y corazones": lo que mediste de dos caballos, qué tan buenos son y qué esperar de su cría.

import { HOW_TO_MEASURE, improveTips } from '../../../../../core/guides/horses/advice.mjs';
import { MEASURES, STAT_IDS, newBreeding, quality } from '../../../../../core/guides/horses/plan.mjs';
import { perLanguage, t } from '../../../../../core/i18n/index.mjs';
import { PixelIcon } from '../../../map/icons.jsx';
import Steps from '../kit/Steps.jsx';
import { SEEN_TEXT, foalText, qualityText } from './horses-text.mjs';
import { HORSES } from './icons.mjs';

const STAT_LABELS = perLanguage(() => ({ health: t('Corazones'), speed: t('Velocidad'), jump: t('Salto||caballo') }));

export default function StatsView({ state, changeHorse, version }) {
  const { a, b } = state;
  return (
    <div className="horses-stats">
      <Horse title={t('Un padre')} horse={a} onChange={(patch) => changeHorse('a', patch)} />
      <Horse title={t('El otro')} horse={b} onChange={(patch) => changeHorse('b', patch)} />

      {newBreeding(version) && (
        <section className="guide-card" aria-labelledby="horses-foal-stats">
          <h2 id="horses-foal-stats">{t('Qué esperar de la cría')}</h2>
          <dl className="horses-foal">
            {STAT_IDS.map((id) => {
              const foal = foalText(id, a[id], b[id]);
              return (
                <div key={id}>
                  <dt>{STAT_LABELS()[id]}</dt>
                  <dd>
                    <span className="horses-range" aria-hidden="true">
                      <span style={{ left: `${foal.from * 100}%`, right: `${(1 - foal.to) * 100}%` }} />
                      <i style={{ left: `${foal.usual * 100}%` }} />
                    </span>
                    <span>{foal.text}</span>
                    <strong>{foal.betterText}</strong>
                  </dd>
                </div>
              );
            })}
          </dl>
          <p className="horses-small">{t('Es aproximado: Bedrock no publica su cuenta exacta y esta es la que se conoce de Java.')}</p>
        </section>
      )}

      <section className="guide-card" aria-labelledby="horses-measure">
        <h2 id="horses-measure">{t('Cómo medirlos')}</h2>
        <dl className="horses-facts">
          {STAT_IDS.map((id) => (
            <div key={id}>
              <dt>{STAT_LABELS()[id]}</dt>
              <dd>{HOW_TO_MEASURE()[id]}</dd>
            </div>
          ))}
        </dl>
        <p className="horses-small">{t('El mejor caballo posible tiene 15 corazones, recorre 100 bloques en 6.9 segundos y salta casi 6 bloques.')}</p>
      </section>

      <section className="guide-card" aria-labelledby="horses-improve">
        <h2 id="horses-improve">{t('Para sacar mejores')}</h2>
        <Steps steps={improveTips(version)} />
      </section>
    </div>
  );
}

function Horse({ title, horse, onChange }) {
  return (
    <section className="guide-card" aria-label={title}>
      <div className="horses-head">
        <span className="slot" aria-hidden="true">
          <PixelIcon rows={HORSES[horse.color][horse.mark]} size={32} />
        </span>
        <h2>{title}</h2>
      </div>
      {STAT_IDS.map((id) => (
        <Measure key={id} id={id} seen={horse[id]} onChange={(value) => onChange({ [id]: value })} />
      ))}
    </section>
  );
}

/** Una barra para anotar lo que mediste: a la derecha, lo mejor. */
function Measure({ id, seen, onChange }) {
  const { min, max, step, best } = MEASURES[id];
  const text = SEEN_TEXT[id](seen);
  const level = qualityText(quality(id, seen));
  // Menos segundos es mejor: la barra se voltea.
  const flip = (n) => (best === 'low' ? min + max - n : n);
  return (
    <label className="horses-measure">
      <span className="horses-measure-name">{STAT_LABELS()[id]}</span>
      <strong>{text}</strong>
      <span className="horses-small">{level}</span>
      <input type="range" min={min} max={max} step={step} value={flip(seen)} aria-valuetext={`${text}. ${level}`} onChange={(e) => onChange(Math.round(flip(Number(e.target.value)) * 10) / 10)} />
    </label>
  );
}
