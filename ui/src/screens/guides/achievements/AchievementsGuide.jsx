// "Logros de lugares": los logros de Bedrock que piden encontrar un lugar. Se palomean y siempre
// dice cuál sigue. Los datos están en core/guides/achievements/.
//
// params: { goal }, el id de un logro: se abre ahí.

import { useEffect, useRef, useState } from 'react';
import { DIMS } from '../../../../../core/guides/achievements/goals.mjs';
import { cleanDevice, cleanWorld, goalsAt, openedGoal, pending, settle, toggleDone, toggleStop } from '../../../../../core/guides/achievements/progress.mjs';
import { DEVICE } from '../../../../../core/guides/memory.mjs';
import { gameGuide } from '../../../../../core/guides/registry.mjs';
import { DIM_LABELS } from '../../../map/structure-types.mjs';
import FindOnMap from '../kit/FindOnMap.jsx';
import GuideFrame, { useGuideVersion } from '../kit/GuideFrame.jsx';
import { isFresh } from '../kit/opened-with.mjs';
import { useGuideMemory } from '../kit/use-guide-memory.js';
import Collection from './Collection.jsx';
import GoalRow, { GoalName, GuideButton } from './GoalRow.jsx';
import { GUIDE_ICON } from './icons.mjs';
import './achievements.css';
import { t, tn } from '../../../../../core/i18n/index.mjs';

/** Versiones donde llega algún logro o alguna parada. */
const GOAL_VERSIONS = ['26.70', '26.30', '1.21.90', '1.21.50', '1.21', '1.20', '1.19'];

/** @param {import('../registry.js').GuideProps} props */
export default function AchievementsGuide({ world, params, back, onFind, onOpenGuide }) {
  const { title, summary } = gameGuide('achievements');
  const { version, ...picker } = useGuideVersion(world, GOAL_VERSIONS);
  const [opened] = useState(() => (isFresh(params) ? openedGoal(params) : null));
  const [device, setDevice] = useGuideMemory(DEVICE, 'achievements', cleanDevice, params);
  const [here, setHere] = useGuideMemory(world?.id, 'achievements', cleanWorld);
  const page = useRef(null);

  useEffect(() => {
    if (!opened) return;
    const row = page.current?.querySelector(`[data-goal="${opened}"]`);
    row?.scrollIntoView({ block: 'start' });
    row?.querySelector('summary, input')?.focus({ preventScroll: true });
  }, [opened]);

  const { collections, singles, later } = goalsAt(version);
  const total = collections.length + singles.length;
  const done = new Set(device.done);
  const missing = pending(version, device.done);
  const common = { world, onFind, onOpenGuide };

  function tickStop(goal, stop) {
    const [saved, save] = goal.oneWorld ? [here, setHere] : [device, setDevice];
    const next = toggleStop(saved, goal.id, stop);
    const count = (p) => p.stops[goal.id].length;
    if (goal.oneWorld) save(next);
    setDevice((d) => settle(goal.oneWorld ? d : toggleStop(d, goal.id, stop), goal.id, count(saved), count(next)));
  }

  return (
    <GuideFrame title={title} lead={summary} rows={GUIDE_ICON} version={{ version, ...picker }} back={back}>
      <div className="goals" ref={page}>
        <div className="goals-half">
          <section className="guide-card" aria-labelledby="goals-next">
            <div className="goals-head">
              <h2 id="goals-next" className="guide-subtitle">
                {t('Lo que sigue')}
              </h2>
              <span role="status" className="strong">
                {t('Llevas {done} de {total}', { done: total - missing.length, total })}
              </span>
            </div>
            {missing.length ? <Next goals={missing} {...common} /> : <p>{t('Ya tienes todos los de esta lista.')}</p>}
          </section>

          <section className="goals-section" aria-labelledby="goals-many">
            <h2 id="goals-many" className="guide-subtitle">
              {t('Los que piden varios')}
            </h2>
            {collections.map((g) => (
              <Collection
                key={g.id}
                goal={g}
                have={(g.oneWorld ? here : device).stops[g.id]}
                done={done.has(g.id)}
                version={version}
                start={g.id === opened}
                onDone={() => setDevice((d) => toggleDone(d, g.id))}
                onStop={(stop) => tickStop(g, stop)}
                {...common}
              />
            ))}
          </section>
        </div>

        <div className="goals-half">
          {DIMS.map((dim) => {
            const goals = singles.filter((g) => g.dim === dim);
            return (
              goals.length > 0 && (
                <section key={dim} className="guide-card" aria-labelledby={`goals-${dim}`}>
                  <h2 id={`goals-${dim}`}>{DIM_LABELS()[dim]}</h2>
                  <ul className="check-list">
                    {goals.map((g) => (
                      <GoalRow key={g.id} goal={g} done={done.has(g.id)} onDone={() => setDevice((d) => toggleDone(d, g.id))} {...common} />
                    ))}
                  </ul>
                </section>
              )
            );
          })}

          {later > 0 && <p className="muted">{tn(later, 'Hay {n} logro más que llega en una versión más nueva.', 'Hay {n} logros más que llegan en versiones más nuevas.')}</p>}
          <section className="guide-card" aria-labelledby="goals-saved">
            <h2 id="goals-saved">{t('Qué conviene saber')}</h2>
            <p>{t('Los logros van con tu cuenta, no con un mundo. Por eso lo que palomeas aquí es lo mismo en todos tus mundos y se guarda solo en este dispositivo. Los siete mares son la excepción: tienen que ser de un mismo mundo, así que se guardan en cada uno.')}</p>
            <p>{t('La app no ve tu cuenta: palomea tú lo que ya tienes.')}</p>
            <p>{t('El juego no da logros en Creativo, con trucos, con experimentos ni en mundos planos.')}</p>
          </section>
        </div>
      </div>
    </GuideFrame>
  );
}

/** El que sigue, con su botón para buscarlo. "Ver otro" pasa al siguiente sin palomearlo. */
function Next({ goals, world, onFind, onOpenGuide }) {
  const [skip, setSkip] = useState(0);
  const goal = goals[skip % goals.length];
  return (
    <>
      <div className="goals-next" aria-live="polite">
        <GoalName goal={goal} />
        <p>{goal.how}</p>
        {goal.note && <p className="muted">{goal.note}</p>}
      </div>
      <div className="goals-actions">
        {goal.places && <FindOnMap places={goal.places} world={world} onFind={onFind} />}
        <GuideButton goal={goal} onOpenGuide={onOpenGuide} />
        {goals.length > 1 && (
          <button type="button" className="btn btn-sm" onClick={() => setSkip((n) => n + 1)}>
            {t('Ver otro')}
          </button>
        )}
      </div>
      {!world && <p className="muted">{t('Agrega un mundo y te lo busco en su mapa.')}</p>}
    </>
  );
}
