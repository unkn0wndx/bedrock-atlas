// La guía de aldeanos: quién vende lo que buscas, quién compra lo que te sobra, cada oficio y
// cómo tener al aldeano que quieres. Entiende `{ want }` (un objeto o una meta de GOALS),
// `{ job }` (el oficio en inglés: librarian, cleric…) y `{ view }` (una de VIEWS).

import { useRef } from 'react';
import Icon from '../../../components/Icon.jsx';
import { gameGuide } from '../../../../../core/guides/registry.mjs';
import { VIEWS, cleanVillagers, openWith } from '../../../../../core/guides/villagers/memory.mjs';
import { MILESTONES, tradesFit } from '../../../../../core/guides/villagers/search.mjs';
import GuideFrame, { useGuideVersion } from '../kit/GuideFrame.jsx';
import { useGuideMemory } from '../kit/use-guide-memory.js';
import HaveView from './HaveView.jsx';
import HowView from './HowView.jsx';
import JobsView from './JobsView.jsx';
import WantView from './WantView.jsx';
import { GUIDE_ICON } from './icons.mjs';
import './villagers.css';
import { perLanguage, t } from '../../../../../core/i18n/index.mjs';

const VIEW_LABELS = perLanguage(() => ({ want: t('¿Qué buscas?'), have: t('¿Qué te sobra?'), jobs: t('Por oficio'), how: t('Cómo se hace') }));
const VIEW_SCREENS = { want: WantView, have: HaveView, jobs: JobsView, how: HowView };

/** @param {import('../registry.js').GuideProps} props */
export default function VillagersGuide({ world, params, back, onFind, onOpenGuide }) {
  const { title, summary } = gameGuide('villagers');
  const version = useGuideVersion(world, MILESTONES);
  const [state, setState] = useGuideMemory(world?.id, 'villagers', cleanVillagers, params, openWith);
  const tabs = useRef(null);

  /** patch: lo que cambia, o una función que lo saca de lo que había (para lo que se palomea). */
  const change = (patch) => setState((s) => ({ ...s, ...(typeof patch === 'function' ? patch(s) : patch) }));
  /** Lleva a otra vista desde un botón de adentro: arriba y con el foco en su pestaña. */
  function goTo(view, patch = {}) {
    change({ view, ...patch });
    tabs.current?.scrollIntoView({ block: 'nearest' });
    tabs.current?.querySelector(`[data-view="${view}"]`)?.focus({ preventScroll: true });
  }

  const fit = tradesFit(version.version);
  const View = VIEW_SCREENS[state.view];
  return (
    <GuideFrame title={title} lead={summary} rows={GUIDE_ICON} version={version} back={back}>
      {fit !== 'yes' && (
        <p className="notice notice-warn">
          <Icon name="warning" className="notice-icon" />
          <span className="notice-body">
            {fit === 'no'
              ? t('Los oficios con bloque de trabajo llegaron con la 1.11. En tu versión los aldeanos son otros y esta guía no aplica.')
              : t('Antes de la 1.18.30 varios precios y cantidades eran otros. Aquí ves los de las versiones que siguieron.')}
          </span>
        </p>
      )}
      {fit !== 'no' && (
        <>
          <div className="segmented villagers-tabs" role="group" aria-label={t('Qué quieres ver')} ref={tabs}>
            {VIEWS.map((v) => (
              <button key={v} type="button" data-view={v} aria-pressed={state.view === v} onClick={() => change({ view: v })}>
                {VIEW_LABELS()[v]}
              </button>
            ))}
          </div>
          <View state={state} change={change} goTo={goTo} version={version.version} world={world} onFind={onFind} onOpenGuide={onOpenGuide} />
        </>
      )}
    </GuideFrame>
  );
}
