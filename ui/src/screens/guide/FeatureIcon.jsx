// El ícono de una ficha, en pixel art. Decorativo: el texto de al lado dice qué es.

import { themeOf } from '../../../../core/guide/features.mjs';
import { PixelIcon } from '../../map/icons.jsx';
import { GUIDE_ICONS } from '../guides/registry.js';
import { featureIcon } from './icons.mjs';

const rowsOf = (key) => (key.startsWith('guide:') ? GUIDE_ICONS[key.slice(6)] ?? featureIcon('book') : featureIcon(key));

/** @param {{ icon: string, size?: 16|32|48 }} props  icon: la llave de la ficha (core/guide/features.mjs) */
export default function FeatureIcon({ icon, size = 32 }) {
  return <PixelIcon rows={rowsOf(icon)} size={size} />;
}

/** El ícono dentro de su espacio de inventario. */
export function FeatureSlot({ icon }) {
  return (
    <span className="slot" aria-hidden="true">
      <FeatureIcon icon={icon} />
    </span>
  );
}

/** De qué color es una ficha (guide.css, data-plate): el de su tema; cada guía del juego tiene el suyo. */
export const plateOf = (feature) => themeOf(feature)?.id ?? feature.id;

/** El ícono de una ficha sobre la placa de su color. */
export function FeaturePlate({ feature, size = 32 }) {
  return (
    <span className="plate" data-plate={plateOf(feature)} data-size={size} aria-hidden="true">
      <FeatureIcon icon={feature.icon} size={size} />
    </span>
  );
}
