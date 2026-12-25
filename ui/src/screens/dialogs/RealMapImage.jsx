// El mapa real completo, visto de lejos, como imagen: en el diálogo que lo lee y en las tarjetas de Mis mundos.

import { useEffect, useRef, useState } from 'react';
import { atlas } from '../../api/atlas.js';
import { loadPreview } from './real-map-preview.mjs';

/** Lado de la imagen de una tarjeta, en píxeles. */
const CARD_SIDE = 640;
/** Los datos de un mapa nunca cambian: las de las tarjetas se recuerdan mientras la app está abierta. */
const cards = new Map();

function loadCard(mapId) {
  if (!cards.has(mapId)) {
    const job = loadPreview(atlas.realMaps, mapId, CARD_SIDE);
    cards.set(mapId, job);
    const forget = () => cards.delete(mapId);
    job.then((image) => image ?? forget(), forget); // si faltan datos, pueden llegar luego
  }
  return cards.get(mapId);
}

/**
 * La imagen del mapa real de un mundo, para su tarjeta.
 * @param {import('../../../../core/api/contract.mjs').World} world
 * @returns {import('./real-map-preview.mjs').PreviewImage|'loading'|'missing'|null}
 *   null: no tiene mapa real; missing: sus datos no están en este dispositivo
 */
export function useCardMap(world) {
  const id = world.realMap?.id ?? null;
  const [found, setFound] = useState({ id: null, image: null });
  // Con cada `world` nuevo y no solo con otro mapa: los datos pueden haber llegado con la sincronización.
  useEffect(() => {
    if (!id) return undefined;
    let alive = true;
    loadCard(id)
      .catch(() => null)
      .then((image) => alive && setFound({ id, image: image ?? 'missing' }));
    return () => {
      alive = false;
    };
  }, [id, world]);
  if (!id) return null;
  return found.id === id ? found.image : 'loading';
}

/** @param {{ image: import('./real-map-preview.mjs').PreviewImage, label: string, className?: string }} props */
export default function RealMapImage({ image, label, className }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current.getContext('2d').putImageData(new ImageData(image.pixels, image.width, image.height), 0, 0);
  }, [image]);
  return <canvas ref={ref} width={image.width} height={image.height} className={className} role="img" aria-label={label} />;
}
