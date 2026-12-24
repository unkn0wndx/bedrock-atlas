// La ficha de una función: qué pones y qué obtienes, los pasos en línea, cuándo sirve, "Probar",
// que abre justo eso, y el paso a la ficha de al lado. Los textos son de core/guide/features.mjs.

import { featureAvailable, needsWorld } from '../../../../core/guide/features.mjs';
import { useCapabilities, usePlatform } from '../../api/capabilities.js';
import Icon from '../../components/Icon.jsx';
import FeatureIcon, { FeaturePlate, plateOf } from './FeatureIcon.jsx';
import MapButtonText from './MapButtonText.jsx';
import PcOnly from './PcOnly.jsx';
import StepNav from './StepNav.jsx';
import { openFeature } from './open-feature.js';
import { listAnd, perLanguage, t } from '../../../../core/i18n/index.mjs';

/** Qué hacer en el teléfono en lugar de lo que solo existe en la PC. */
const INSTEAD = perLanguage(() => ({
  localWorlds: t('Aquí puedes agregar tu mundo con su semilla.'),
  worldFiles: t('Aquí, los mundos de la PC llegan con la sincronización.'),
  backups: t('Aquí, lo que anotas se copia a tus otros dispositivos con la sincronización.'),
}));

/** Lo mismo en la web, que no tiene sincronización pero sí archivos. */
const INSTEAD_WEB = perLanguage(() => ({
  backups: t('Aquí, guarda una copia de cada mundo con «Exportar a un archivo», en Mis mundos.'),
  sync: t('Aquí, pasa tus mundos de un dispositivo a otro con «Exportar a un archivo» e «Importar mundo».'),
}));

/** Lo que en la web se hace distinto que en los pasos de la ficha. */
const ON_WEB = perLanguage(() => ({
  'export-world': t('Aquí, cuando el archivo esté listo, toca «Guardar archivo». También te sirve de copia, por si el navegador borra tus datos.'),
  updates: t('Aquí la versión nueva se descarga sola y se pone la próxima vez que abras la app.'),
}));

/** sign: el + o la flecha de antes. Van juntos, para que en el teléfono no se quede solo en un renglón. */
function Part({ sign, icon, label }) {
  return (
    <span className="ficha-part">
      {sign && <Icon name={sign} strokeWidth={2.4} color="var(--muted)" />}
      <FeatureIcon icon={icon} />
      {label}
    </span>
  );
}

/** Qué pones y qué obtienes, en un renglón. */
function Recipe({ needs, gives }) {
  return (
    <>
      <p className="visually-hidden">
        {t('Pones: {needs}. Obtienes: {label}.', { needs: listAnd(needs.map((p) => p.label)), label: gives.label })}
      </p>
      <div className="ficha-recipe" aria-hidden="true">
        {needs.map((p, i) => (
          <Part key={p.label} sign={i > 0 ? 'plus' : null} {...p} />
        ))}
        <Part sign="arrowRight" {...gives} />
      </div>
    </>
  );
}

/**
 * @param {{
 *   feature: import('../../../../core/guide/features.mjs').Feature,
 *   world: import('../../../../core/api/contract.mjs').World|null,
 *   back: { label: string, onReturn: () => void },
 *   onStep: (id: string) => void,
 *   onNavigate: (screen: string, to?: object) => void,
 * }} props  onStep: pasa a otra ficha y se regresa al mismo lugar que desde esta
 */
export default function FeaturePage({ feature, world, back, onStep, onNavigate }) {
  const caps = useCapabilities();
  const platform = usePlatform();
  const available = featureAvailable(feature, caps);
  const onMap = needsWorld(feature);
  const here = { screen: 'guide', page: feature.id, label: feature.title };
  return (
    <div className="screen">
      <div className="page guide-page ficha" data-plate={plateOf(feature)}>
        <button type="button" className="guide-back" onClick={back.onReturn}>
          <Icon name="back" />
          {back.label}
        </button>

        <header className="ficha-head">
          <FeaturePlate feature={feature} size={48} />
          <div className="guide-head-text">
            <h1 className="page-title">{feature.title}</h1>
            <PcOnly feature={feature} />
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
              <strong>{feature.requires === 'sync' ? t('Esto es de la app de PC y de Android.') : t('Esto es de la app de PC.')}</strong>{' '}
              {(platform === 'web' && INSTEAD_WEB()[feature.requires]) || INSTEAD()[feature.requires] || ''}
            </span>
          </div>
        )}

        {available && platform === 'web' && ON_WEB()[feature.id] && (
          <div className="notice notice-ok ficha-missing" role="note">
            <Icon name="guide" className="notice-icon" />
            <span>{ON_WEB()[feature.id]}</span>
          </div>
        )}

        <Recipe needs={feature.needs} gives={feature.gives} />

        <div className="ficha-body">
          <section className="ficha-section" aria-labelledby="ficha-pasos">
            <h2 id="ficha-pasos" className="guide-subtitle">
              {t('Paso por paso')}
            </h2>
            <ol className="ficha-steps">
              {feature.steps.map(([title, text]) => (
                <li key={title}>
                  <div>
                    <strong>{onMap ? <MapButtonText>{title}</MapButtonText> : title}</strong>
                    <p>{onMap ? <MapButtonText>{text}</MapButtonText> : text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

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
            </dl>
          </div>
        </div>
        <StepNav feature={feature} onStep={onStep} />
      </div>
    </div>
  );
}
