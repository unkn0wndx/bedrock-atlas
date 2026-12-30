// La Guía: todo lo que hace la app y las guías del juego. `page` dice qué se abre: una guía del
// juego (core/guides/registry.mjs), la ficha de una función (core/guide/features.mjs), 'keyboard'
// o, sin nada, la portada. Las partes están en screens/guide/.

import { featureOf } from '../../../core/guide/features.mjs';
import { gameGuide } from '../../../core/guides/registry.mjs';
import { findIntent } from '../map/map-intent.mjs';
import { GUIDE_SCREENS } from './guides/registry.js';
import FeaturePage from './guide/FeaturePage.jsx';
import GuideList from './guide/GuideList.jsx';
import KeyboardPage from './guide/KeyboardPage.jsx';
import './guides/kit/guides.css';
import './guide/guide.css';
import { t } from '../../../core/i18n/index.mjs';

/**
 * @param {{
 *   world: import('../../../core/api/contract.mjs').World|null,
 *   page: string|null, params: object|null,
 *   returnTo: { label: string, onReturn: () => void }|null,
 *   onNavigate: (screen: string, to?: object) => void,
 *   dataVersion: number,
 * }} props
 */
export default function GuideScreen({ world, page, params, returnTo, onNavigate }) {
  const back = returnTo ?? { label: t('Guía'), onReturn: () => onNavigate('guide') };
  const guide = gameGuide(page);
  if (guide) {
    const Screen = GUIDE_SCREENS[guide.id];
    return (
      <Screen
        key={`${guide.id}|${world?.id ?? ''}|${JSON.stringify(params ?? {})}`}
        world={world}
        params={params ?? {}}
        back={back}
        onFind={(place) => onNavigate('map', { intent: findIntent(place), returnTo: { screen: 'guide', page, params, label: guide.title } })}
        onTool={(tool) => onNavigate('map', { intent: { type: 'tool', tool, dim: 'overworld' }, returnTo: { screen: 'guide', page, params, label: guide.title } })}
        onReviewGeneration={() => onNavigate('worlds', { params: { open: 'generation', worldId: world.id }, returnTo: { screen: 'guide', page, params, label: guide.title } })}
        onOpenGuide={(id, next, label = guide.title) =>
          // Una copia: abrir otra vez lo mismo cuenta como nuevo (guides/kit/opened-with.mjs).
          onNavigate('guide', { page: id, params: next ? { ...next } : null, returnTo: { screen: 'guide', page, params, label } })
        }
      />
    );
  }

  const onStep = (id) => onNavigate('guide', { page: id, sameReturn: true });
  if (page === 'keyboard') return <KeyboardPage back={back} onStep={onStep} />;
  const feature = featureOf(page);
  if (feature) return <FeaturePage key={feature.id} feature={feature} world={world} back={back} onStep={onStep} onNavigate={onNavigate} />;

  return (
    <GuideList
      world={world}
      start={params}
      returnTo={returnTo}
      // Con el regreso va cómo estaba la lista: al volver, aunque sea pasando por el mapa, sigue igual.
      onOpen={(id, state, next) => onNavigate('guide', { page: id, params: next ? { ...next } : null, returnTo: { screen: 'guide', label: t('Guía'), params: state } })}
    />
  );
}
