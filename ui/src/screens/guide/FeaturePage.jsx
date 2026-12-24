// La ficha de una función: su receta (qué pones y qué obtienes), los pasos, cuándo sirve y
// "Probar", que abre justo eso. Los textos son de core/guide/features.mjs.

import { CATEGORIES, featureAvailable, featureOf, needsWorld } from '../../../../core/guide/features.mjs';
import { useCapabilities } from '../../api/capabilities.js';
import Icon from '../../components/Icon.jsx';
import FeatureIcon, { FeatureSlot } from './FeatureIcon.jsx';
import { openFeature } from './open-feature.js';
import { listAnd, perLanguage, t } from '../../../../core/i18n/index.mjs';

/** Qué hacer en el teléfono en lugar de lo que solo existe en la PC. */
const INSTEAD = perLanguage(() => ({
  localWorlds: t('Aquí puedes agregar tu mundo con su semilla.'),
  worldFiles: t('Aquí, los mundos de la PC llegan con la sincronización.'),
  backups: t('Aquí, lo que anotas se copia a tus otros dispositivos con la sincronización.'),
}));

function Part({ icon, label }) {
  return (
    <span className="ficha-part">
      <FeatureSlot icon={icon} size={48} className="slot-lg" />
      <span className="ficha-part-label">{label}</span>
    </span>
  );
}

function Recipe({ needs, gives }) {
  return (
    <section className="guide-card" aria-labelledby="ficha-receta">
      <h2 id="ficha-receta">{t('La receta')}</h2>
      <p className="visually-hidden">
        {t('Pones: {needs}. Obtienes: {label}.', { needs: listAnd(needs.map((p) => p.label)), label: gives.label })}
      </p>
      <div className="ficha-recipe" aria-hidden="true">
        {needs.map((p, i) => (
          <span key={p.label} className="ficha-recipe-step">
            {i > 0 && <Icon name="plus" size={22} strokeWidth={2.4} color="var(--muted)" />}
            <Part {...p} />
          </span>
        ))}
        <span className="ficha-recipe-step">
          <Icon name="arrowRight" size={24} strokeWidth={2.4} color="var(--muted)" />
          <Part {...gives} />
        </span>
      </div>
    </section>
  );
}

/**
 * @param {{
 *   feature: import('../../../../core/guide/features.mjs').Feature,
 *   world: import('../../../../core/api/contract.mjs').World|null,
 *   back: { label: string, onReturn: () => void },
 *   onNavigate: (screen: string, to?: object) => void,
 * }} props
 */
export default function FeaturePage({ feature, world, back, onNavigate }) {
  const caps = useCapabilities();
  const available = featureAvailable(feature, caps);
  const onMap = needsWorld(feature);
  const here = { screen: 'guide', page: feature.id, label: feature.title };
  return (
    <div className="screen">
      <div className="page guide-page ficha">
        <button type="button" className="guide-back" onClick={back.onReturn}>
          <Icon name="back" />
          {back.label}
        </button>

        <header className="ficha-head">
          <FeatureSlot icon={feature.icon} size={48} className="slot-lg" />
          <div className="guide-head-text">
            <p className="eyebrow">{CATEGORIES().find((c) => c.id === feature.category).label}</p>
            <h1 className="page-title">{feature.title}</h1>
            <p className="page-lead">{feature.summary}</p>
          </div>
          {available && (
            <button type="button" className="btn btn-primary ficha-try" onClick={() => openFeature(feature, { world, onNavigate, returnTo: here })}>
              <span className="ficha-try-text">{onMap && !world ? t('Agregar un mundo para probar') : feature.open.screen === 'map' ? t('Probar en {name}', { name: world.name }) : t('Probar')}</span>
              <Icon name="arrowRight" strokeWidth={2.2} />
            </button>
          )}
        </header>

        {!available && (
          <div className="notice notice-ok ficha-missing" role="note">
            <Icon name="monitor" className="notice-icon" />
            <span>
              <strong>{t('Esto es de la app de PC.')}</strong> {INSTEAD()[feature.requires] ?? ''}
            </span>
          </div>
        )}

        <div className="ficha-body">
          <div className="ficha-main">
            <Recipe needs={feature.needs} gives={feature.gives} />
            <section className="ficha-section" aria-labelledby="ficha-pasos">
              <h2 id="ficha-pasos" className="guide-subtitle">
                {t('Pasos')}
              </h2>
              <ol className="step-list">
                {feature.steps.map(([title, text]) => (
                  <li key={title}>
                    <span className="ficha-step">
                      <strong>{title}.</strong> {text}
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          </div>

          <div className="ficha-side">
            <section className="ficha-section" aria-labelledby="ficha-cuando">
              <h2 id="ficha-cuando" className="guide-subtitle">
                {t('Cuándo sirve')}
              </h2>
              <ul className="ficha-when">
                {feature.when.map((text) => (
                  <li key={text}>
                    <Icon name="check" size={16} strokeWidth={2.4} color="var(--accent)" />
                    {text}
                  </li>
                ))}
              </ul>
            </section>
            {feature.note && (
              <div className="notice notice-warn" role="note">
                <Icon name="warning" className="notice-icon" color="var(--warn)" />
                <span>{feature.note}</span>
              </div>
            )}
            <dl className="ficha-facts">
              <div>
                <dt>{t('Dónde está')}</dt>
                <dd>{feature.where}</dd>
              </div>
              <div>
                <dt>{t('Funciona en')}</dt>
                <dd>{feature.requires ? t('La app de PC') : t('PC y teléfono')}</dd>
              </div>
            </dl>
            <section className="ficha-section" aria-labelledby="ficha-mas">
              <h2 id="ficha-mas" className="guide-subtitle">
                {t('También te puede servir')}
              </h2>
              <ul className="ficha-related">
                {feature.related.map(featureOf).map((f) => (
                  <li key={f.id}>
                    <button type="button" className="btn ficha-link" onClick={() => onNavigate('guide', { page: f.id, returnTo: here })}>
                      <FeatureIcon icon={f.icon} size={16} />
                      {f.title}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
