// Miniatura del mapa de un mundo. Mientras el motor la calcula (o si no puede), se ve un fondo neutro.

import { useEffect, useState } from 'react';
import { worldThumbnailUrl } from './map-image.js';

/**
 * @param {{ world: { seed: string, genVersion: string }, size?: 'card'|'small', alt?: string, className?: string }} props
 *   size: 'small' para un cuadrito de unos 40 px. alt vacío = decorativa.
 */
export default function WorldThumbnail({ world, size = 'card', alt = '', className = '' }) {
  const [url, setUrl] = useState(null);

  useEffect(() => {
    let alive = true;
    setUrl(null);
    worldThumbnailUrl(world, size)
      .then((u) => alive && setUrl(u))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [world.seed, world.genVersion, size]);

  if (!url) {
    return <div className={`thumb thumb-placeholder ${className}`} role={alt ? 'img' : undefined} aria-label={alt || undefined} aria-hidden={alt ? undefined : true} />;
  }
  return <img className={`thumb ${className}`} src={url} alt={alt} draggable={false} />;
}
