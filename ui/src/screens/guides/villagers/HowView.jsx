// "Cómo se hace": tener al aldeano que quieres y pagar menos.

import { CHEAPER, CURE_NEEDS, cureSteps, jobNeeds, jobSteps } from '../../../../../core/guides/villagers/how-to.mjs';
import { ITEMS } from '../../../../../core/guides/villagers/items.mjs';
import { JOBS, jobInfo } from '../../../../../core/guides/villagers/jobs.mjs';
import { needId, toggled } from '../../../../../core/guides/villagers/memory.mjs';
import Select from '../../../components/Select.jsx';
import { PixelIcon } from '../../../map/icons.jsx';
import CheckList from '../kit/CheckList.jsx';
import FindOnMap from '../kit/FindOnMap.jsx';
import { itemRows, jobRows } from './parts.jsx';
import { t } from '../../../../../core/i18n/index.mjs';

export default function HowView({ state, change, version, world, onFind, onOpenGuide }) {
  // El comerciante errante no se consigue: ahí se queda el primero de la lista.
  const job = jobInfo(state.job)?.id ?? JOBS()[0].id;
  const have = new Set(state.done);
  const toggle = (id) => change((s) => ({ done: toggled(s.done, id) }));
  const items = (list, needs) => needs.map((n) => ({ id: needId(list, n.item), label: n.label ?? ITEMS()[n.item].name, amount: n.n > 1 ? n.n : undefined, rows: itemRows(n.item), note: n.note }));

  return (
    <div className="page-group villagers-how">
      <section className="guide-card">
        <div className="villagers-list-head">
          <h2>{t('Tener al aldeano que quieres')}</h2>
          <label className="field villagers-job-select">
            <span className="visually-hidden">{t('Oficio')}</span>
            <Select options={JOBS().map((j) => ({ value: j.id, label: j.name, icon: <PixelIcon rows={jobRows(j.id)} size={16} /> }))} value={job} onChange={(id) => change({ job: id })} />
          </label>
        </div>
        <div className="guide-columns">
          <div>
            <h3 className="villagers-small-title">{t('Lo que necesitas')}</h3>
            <CheckList items={items(job, jobNeeds(job))} have={have} onToggle={toggle} world={world} onFind={onFind} />
          </div>
          <div>
            <h3 className="villagers-small-title">{t('Pasos')}</h3>
            <Steps steps={jobSteps(job)} world={world} onFind={onFind} />
          </div>
        </div>
      </section>

      <section className="guide-card">
        <h2>{t('Pagar menos: cura a un aldeano zombi')}</h2>
        <div className="guide-columns">
          <div className="villagers-stack">
            <h3 className="villagers-small-title">{t('Lo que necesitas')}</h3>
            <CheckList items={items('cure', CURE_NEEDS())} have={have} onToggle={toggle} world={world} onFind={onFind} />
            <button type="button" className="btn btn-sm villagers-start" onClick={() => onOpenGuide('potions', { effect: 'weakness', form: 'splash' })}>
              {t('Cómo preparar la poción')}
            </button>
          </div>
          <div>
            <h3 className="villagers-small-title">{t('Pasos')}</h3>
            <Steps steps={cureSteps(version)} world={world} onFind={onFind} />
          </div>
        </div>
      </section>

      <section className="guide-card">
        <h2>{t('Otras formas de pagar menos')}</h2>
        <div className="guide-columns">
          {CHEAPER().map((s) => (
            <p key={s.title}>
              <strong>{s.title}</strong> {s.text}
            </p>
          ))}
        </div>
      </section>
    </div>
  );
}

function Steps({ steps, world, onFind }) {
  return (
    <ol className="step-list">
      {steps.map((s) => (
        <li key={s.title}>
          <div className="villagers-step">
            <p>
              <strong>{s.title}</strong> {s.text}
            </p>
            {s.place && <FindOnMap places={[s.place]} world={world} onFind={onFind} />}
          </div>
        </li>
      ))}
    </ol>
  );
}
