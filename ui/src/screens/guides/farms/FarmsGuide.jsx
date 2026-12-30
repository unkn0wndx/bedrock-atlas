// Granjas: eliges una y te da los materiales, los pasos, los planos capa por capa, qué tan estable es
// entre versiones y qué revisar si no funciona. Entiende `{ farm }` (el id de una de FARMS). Los datos
// están en core/guides/farms/.

import { useRef } from 'react';
import { STEPS, TROUBLES, versionWarnings } from '../../../../../core/guides/farms/advice.mjs';
import { FARMS, FARM_MILESTONES, LEFT_OUT, farmById } from '../../../../../core/guides/farms/data.mjs';
import { cleanFarms, haveKey, openFarms, pickFarm } from '../../../../../core/guides/farms/plan.mjs';
import { gameGuide } from '../../../../../core/guides/registry.mjs';
import { perLanguage, t } from '../../../../../core/i18n/index.mjs';
import Icon from '../../../components/Icon.jsx';
import { PixelIcon } from '../../../map/icons.jsx';
import CheckList from '../kit/CheckList.jsx';
import FindOnMap from '../kit/FindOnMap.jsx';
import GuideFrame, { useGuideVersion } from '../kit/GuideFrame.jsx';
import Slot from '../kit/Slot.jsx';
import Steps from '../kit/Steps.jsx';
import { useGuideMemory } from '../kit/use-guide-memory.js';
import PlanView from './PlanView.jsx';
import { FARM_ICONS, GUIDE_ICON, MATERIAL_ICONS } from './icons.mjs';
import './farms.css';

const HOLDS = perLanguage(() => ({ solid: t('Muy estable'), watch: t('Estable, con un riesgo') }));

/** @param {import('../registry.js').GuideProps} props */
export default function FarmsGuide({ world, params, back, onFind, onTool }) {
  const { title, summary } = gameGuide('farms');
  const picker = useGuideVersion(world, FARM_MILESTONES);
  const [state, setState] = useGuideMemory(world?.id, 'farms', cleanFarms, params, openFarms);
  const planRef = useRef(null);
  const farm = farmById(state.farm);
  const have = new Set(farm.materials.filter((m) => state.have.includes(haveKey(farm.id, m.id))).map((m) => m.id));

  const showPlan = (id) => {
    setState((s) => ({ ...s, plan: id }));
    planRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  const toggle = (id) =>
    setState((s) => {
      const key = haveKey(farm.id, id);
      return { ...s, have: s.have.includes(key) ? s.have.filter((k) => k !== key) : [...s.have, key] };
    });

  return (
    <GuideFrame title={title} lead={summary} rows={GUIDE_ICON} version={picker} back={back}>
      <section className="guide-card" aria-labelledby="farms-pick">
        <h2 id="farms-pick">{t('¿Qué quieres conseguir?')}</h2>
        <div className="slot-grid farms-grid">
          {FARMS().map((f) => (
            <Slot key={f.id} rows={FARM_ICONS[f.id]} label={f.label} selected={f.id === farm.id} onClick={() => setState((s) => pickFarm(s, f.id))} />
          ))}
        </div>
      </section>

      {versionWarnings(farm.id, picker.version).map((text) => (
        <p key={text} className="notice notice-warn">
          <Icon name="warning" className="notice-icon" />
          <span className="notice-body">{text}</span>
        </p>
      ))}

      <div className="farms-columns">
        <About farm={farm} world={world} onFind={onFind} onTool={onTool} />
        <section className="guide-card" aria-labelledby="farms-materials">
          <h2 id="farms-materials">{t('Lo que necesitas')}</h2>
          <CheckList items={farm.materials.map((m) => ({ ...m, rows: MATERIAL_ICONS[m.id] }))} have={have} onToggle={toggle} world={world} onFind={onFind} />
        </section>

        <section className="guide-card" aria-labelledby="farms-steps">
          <h2 id="farms-steps">{t('Cómo construirla')}</h2>
          <Steps
            steps={STEPS()[farm.id]}
            after={(step) =>
              step.plan && (
                <button type="button" className="btn btn-sm" aria-pressed={state.plan === step.plan} onClick={() => showPlan(step.plan)}>
                  {t('Ver en el plano')}
                </button>
              )
            }
          />
        </section>
        <div className="farms-side">
          <div className="farms-sticky" ref={planRef}>
            <PlanView key={farm.id} farmId={farm.id} planId={state.plan} onPick={(id) => setState((s) => ({ ...s, plan: id }))} />
          </div>
        </div>

        <section className="guide-card" aria-labelledby="farms-troubles">
          <h2 id="farms-troubles">{t('Si no funciona')}</h2>
          <dl className="farms-list">
            {TROUBLES()[farm.id].map((x) => (
              <div key={x.problem}>
                <dt>{x.problem}</dt>
                <dd>{x.fix}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="guide-card" aria-labelledby="farms-out">
          <h2 id="farms-out">{t('Las que dejamos fuera')}</h2>
          <p className="farms-small">{t('Las vas a ver en muchos videos, pero se descomponen seguido o son de Java.')}</p>
          <dl className="farms-list">
            {LEFT_OUT().map((x) => (
              <div key={x.id}>
                <dt>{x.label}</dt>
                <dd>{x.why}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </GuideFrame>
  );
}

function About({ farm, world, onFind, onTool }) {
  return (
    <section className="guide-card" aria-labelledby="farms-about">
      <div className="farms-head">
        <span className="slot slot-lg" aria-hidden="true">
          <PixelIcon rows={FARM_ICONS[farm.id]} size={48} />
        </span>
        <div>
          <h2 id="farms-about">{farm.label}</h2>
          <p className="farms-small">{farm.gives}</p>
        </div>
      </div>
      <dl className="farms-list">
        <div>
          <dt>{t('Entre versiones')}</dt>
          <dd>
            <span className="farms-holds" data-holds={farm.holds}>
              {HOLDS()[farm.holds]}
            </span>
            {farm.why}
          </dd>
        </div>
        <div>
          <dt>{t('Probada en')}</dt>
          <dd>{farm.tested}</dd>
        </div>
        <div>
          <dt>{t('Cuánto da')}</dt>
          <dd>{farm.rate}</dd>
        </div>
        <div>
          <dt>{t('Dónde hacerla')}</dt>
          <dd>
            {farm.where}
            {world && (farm.tool || farm.places.length > 0) && (
              <span className="farms-find">
                {farm.tool === 'slime' && (
                  <button type="button" className="btn btn-sm find-on-map" onClick={() => onTool('slime')}>
                    <Icon name="search" size={16} />
                    {t('Chunk de slimes más cercano')}
                  </button>
                )}
                <FindOnMap places={farm.places} world={world} onFind={onFind} />
              </span>
            )}
          </dd>
        </div>
        <div>
          <dt>{t('Dónde te paras')}</dt>
          <dd>{farm.stand}</dd>
        </div>
        {farm.extra?.map((x) => (
          <div key={x.label}>
            <dt>{x.label}</dt>
            <dd>
              {x.text}
              {x.rows && (
                <table className="farms-table">
                  <tbody>
                    {x.rows.map((row) => (
                      <tr key={row.label}>
                        <th scope="row">{row.label}</th>
                        <td>{row.text}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
