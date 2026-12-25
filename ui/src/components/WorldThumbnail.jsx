// Miniatura del mapa de un mundo. Mientras el motor la calcula (o si no puede), se ve un fondo neutro.

import { useEffect, useState } from 'react';
import { worldThumbnailUrl } from './map-image.js';

/**
 * @param {{ world: import('./map-image.js').MapWorld, size?: 'card'|'small', alt?: string, className?: string }} props
 *   size: 'small' para un cuadrito de unos 40 px. alt vacío = decorativa.
 */
export default function WorldThumbnail({ world, size = 'card', alt = '', className = '' }) {
  const [made, setMade] = useState({ key: null, url: null });
  const key = `${world.seed}|${world.genVersion}|${size}`;
  // Con mapa real, con cada `world` nuevo: sus datos pueden haber llegado con la sincronización.
  const again = world.realMap ? world : null;

  useEffect(() => {
    let alive = true;
    worldThumbnailUrl(world, size)
      .then((url) => alive && setMade({ key, url }))
      .catch(() => {});
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, again]);

  const url = made.key === key ? made.url : null;

  if (!url) {
    return <div className={`thumb thumb-placeholder ${className}`} role={alt ? 'img' : undefined} aria-label={alt || undefined} aria-hidden={alt ? undefined : true} />;
  }
  return <img className={`thumb ${className}`} src={url} alt={alt} draggable={false} />;
}
