// Al final de una ficha: la de antes y la que sigue en su tema.

import { neighborsOf, themeOf } from '../../../../core/guide/features.mjs';
import Icon from '../../components/Icon.jsx';
import { t } from '../../../../core/i18n/index.mjs';

/** @param {{ feature: import('../../../../core/guide/features.mjs').Feature, onStep: (id: string) => void }} props */
export default function StepNav({ feature, onStep }) {
  const { previous, next } = neighborsOf(feature);
  return (
    <nav className="ficha-nav" aria-label={themeOf(feature).label}>
      {previous && (
        <button type="button" className="btn" onClick={() => onStep(previous.id)}>
          <Icon name="back" />
          <span className="visually-hidden">{t('Anterior:')}</span> {previous.title}
        </button>
      )}
      {next && (
        <button type="button" className="btn ficha-next" onClick={() => onStep(next.id)}>
          <span className="visually-hidden">{t('Siguiente:')}</span> {next.title}
          <Icon name="arrowRight" />
        </button>
      )}
    </nav>
  );
}
