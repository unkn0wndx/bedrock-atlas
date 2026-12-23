// El ícono de una ficha, en pixel art. Decorativo: el texto de al lado dice qué es.

import { PixelIcon } from '../../map/icons.jsx';
import { GUIDE_ICONS } from '../guides/registry.js';
import { featureIcon } from './icons.mjs';

const rowsOf = (key) => (key.startsWith('guide:') ? GUIDE_ICONS[key.slice(6)] ?? featureIcon('book') : featureIcon(key));

/** @param {{ icon: string, size?: 16|32|48 }} props  icon: la llave de la ficha (core/guide/features.mjs) */
export default function FeatureIcon({ icon, size = 32 }) {
  return <PixelIcon rows={rowsOf(icon)} size={size} />;
}

/** El ícono dentro de su espacio de inventario. */
export function FeatureSlot({ icon, size = 32, className = '' }) {
  return (
    <span className={`slot ${className}`} aria-hidden="true">
      <FeatureIcon icon={icon} size={size} />
    </span>
  );
}
