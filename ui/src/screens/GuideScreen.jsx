// La Guía: todo lo que hace la app y las guías del juego. `page` dice qué se abre.

import { GAME_GUIDES, gameGuide } from '../../../core/guides/registry.mjs';
import { findIntent } from '../map/map-intent.mjs';
import { GUIDE_SCREENS } from './guides/registry.js';
import './guides/kit/guides.css';

/**
 * @param {{
 *   world: import('../../../core/api/contract.mjs').World|null,
 *   page: string|null, params: object|null,
 *   onNavigate: (screen: string, to?: object) => void,
 *   dataVersion: number,
 * }} props
 */
export default function GuideScreen({ world, page, params, onNavigate }) {
  const guide = gameGuide(page);
  if (guide) {
    const Screen = GUIDE_SCREENS[guide.id];
    return (
      <Screen
        key={`${guide.id}|${world?.id ?? ''}|${JSON.stringify(params ?? {})}`}
        world={world}
        params={params ?? {}}
        onBack={() => onNavigate('guide')}
        onFind={(place) => onNavigate('map', { intent: findIntent(place), returnTo: { screen: 'guide', page, params, label: guide.title } })}
        onOpenGuide={(id, next) => onNavigate('guide', { page: id, params: next ?? null, returnTo: { screen: 'guide', page, params, label: guide.title } })}
      />
    );
  }
  return (
    <div className="screen">
      <div className="page">
        <h1 className="page-title">Guía</h1>
        {GAME_GUIDES.map((g) => (
          <button key={g.id} type="button" className="btn" onClick={() => onNavigate('guide', { page: g.id })}>
            {g.title}
          </button>
        ))}
      </div>
    </div>
  );
}
