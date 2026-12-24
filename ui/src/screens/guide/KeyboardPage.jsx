// Todas las teclas, los clics y los gestos en una hoja (core/guide/controls.mjs). En el teléfono,
// primero lo del dedo; en la PC, al final.

import { CONTROL_GROUPS } from '../../../../core/guide/controls.mjs';
import { featureOf } from '../../../../core/guide/features.mjs';
import Icon from '../../components/Icon.jsx';
import { usePhoneLayout } from '../../components/phone.js';
import { FeaturePlate } from './FeatureIcon.jsx';
import StepNav from './StepNav.jsx';
import { t } from '../../../../core/i18n/index.mjs';

/** @param {{ back: { label: string, onReturn: () => void }, onStep: (id: string) => void }} props */
export default function KeyboardPage({ back, onStep }) {
  const phone = usePhoneLayout();
  const feature = featureOf('keyboard');
  const order = (g) => (Boolean(g.touch) === phone ? 0 : 1);
  const groups = [...CONTROL_GROUPS()].sort((a, b) => order(a) - order(b));
  return (
    <div className="screen">
      <div className="page guide-page">
        <button type="button" className="guide-back" onClick={back.onReturn}>
          <Icon name="back" />
          {back.label}
        </button>
        <header className="ficha-head">
          <FeaturePlate feature={feature} size={48} />
          <div className="guide-head-text">
            <h1 className="page-title">{feature.title}</h1>
            <p className="page-lead">{feature.summary}</p>
          </div>
        </header>
        <div className="guide-columns">
          {groups.map((g) => (
            <section key={g.id} className="guide-card" aria-labelledby={`teclas-${g.id}`}>
              <h2 id={`teclas-${g.id}`}>{g.title}</h2>
              {g.note && <p className="small muted">{g.note}</p>}
              <dl className="ficha-controls">
                {g.items.map((item) => (
                  <div key={item.does}>
                    <dt>{item.keys ? item.keys.map((k) => (k === '…' ? <span key={k}>{t('a||entre dos teclas: del 1 al 9')}</span> : <kbd key={k}>{k}</kbd>)) : item.on}</dt>
                    <dd>{item.does}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
        <StepNav feature={feature} onStep={onStep} />
      </div>
    </div>
  );
}
