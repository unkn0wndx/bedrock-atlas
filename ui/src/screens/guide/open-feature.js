// "Probar": abre justo lo que explica una ficha. Lo usan la Guía e Inicio.

import { needsWorld } from '../../../../core/guide/features.mjs';

/**
 * Las fichas del mapa necesitan un mundo: sin uno, lleva a agregarlo.
 * @param {import('../../../../core/guide/features.mjs').Feature} feature
 * @param {{ world: object|null, onNavigate: (screen: string, to?: object) => void, returnTo?: object|null }} ctx
 */
export function openFeature(feature, { world, onNavigate, returnTo = null }) {
  const { open } = feature;
  if (needsWorld(feature) && !world) {
    onNavigate('worlds', { params: { open: 'add' }, returnTo });
    return;
  }
  const { screen, page = null, params = null, intent = null, spot = null } = open;
  onNavigate(screen, { page, params, intent, spot, returnTo });
}
