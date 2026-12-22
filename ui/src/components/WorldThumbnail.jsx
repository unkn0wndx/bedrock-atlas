// Miniatura del mapa de un mundo. Mientras el motor la calcula (o si no puede), se ve un fondo neutro.

import { useEffect, useState } from 'react';
import { worldThumbnailUrl } from './map-image.js';

/**
 * @param {{ world: { seed: string, genVersion: string }, alt?: string, className?: string }} props
 *   alt vacío = decorativa.
 */
export default function WorldThumbnail({ world, alt = '', className = '' }) {
  const [url, setUrl] = useState(null);

  useEffect(() => {
    let alive = true;
    setUrl(null);
    worldThumbnailUrl(world)
      .then((u) => alive && setUrl(u))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [world.seed, world.genVersion]);

  if (!url) {
    return <div className={`thumb thumb-placeholder ${className}`} role={alt ? 'img' : undefined} aria-label={alt || undefined} aria-hidden={alt ? undefined : true} />;
  }
  return <img className={`thumb ${className}`} src={url} alt={alt} draggable={false} />;
}
