// Los íconos de las estructuras dibujados en un lienzo, para cuando hay demasiados para
// tenerlos como botones (PinLayer.jsx decide). Es solo el dibujo: no recibe clics ni lo lee el
// lector de pantalla; de eso se encarga PinLayer con lo que hay bajo el cursor.

import { useLayoutEffect, useRef } from 'react';
import { pickedPart } from './pick-tool.mjs';
import { PIN_SIDE, PIN_SIDE_FAR, drawPin, lookKey, lookOf } from './pin-sprites.mjs';
import { LruCache } from './tile-cache.mjs';

/** Dibujos guardados (de 5 a 45 KB cada uno, según la pantalla). Sobran: se repiten mucho. */
const sprites = new LruCache(300);

/**
 * @param {{
 *   view: import('./view.mjs').View,
 *   objects: import('./pin-layout.mjs').MapObject[],
 *   skip: Set<string>,   los que ya se ven como botón (elegido, con el foco, bajo el cursor)
 *   far: boolean,        con los íconos chicos (isFar)
 * }} props
 */
export default function PinCanvas({ view, objects, skip, far, picked = null }) {
  const canvasRef = useRef(null);
  const looksRef = useRef(new WeakMap());

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!view.width || !view.height) return;
    const dpr = window.devicePixelRatio || 1;
    const W = Math.round(view.width * dpr);
    const H = Math.round(view.height * dpr);
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
    }
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    const half = Math.ceil(((far ? PIN_SIDE_FAR : PIN_SIDE) / 2) * dpr);
    // El origen se redondea una sola vez: al mover el mapa todos avanzan juntos, sin temblar.
    const ox = Math.round((view.width / 2 - view.cx / view.bpp) * dpr);
    const oy = Math.round((view.height / 2 - view.cz / view.bpp) * dpr);
    for (const o of objects) {
      if (skip.has(o.id)) continue;
      const x = ox + Math.round(o.x * dpr) - half;
      const y = oy + Math.round(o.y * dpr) - half;
      if (x <= -2 * half || y <= -2 * half || x >= W || y >= H) continue;
      ctx.drawImage(spriteFor(o, dpr, half), x, y);
    }
  }, [view, objects, skip, far, picked]);

  function spriteFor(o, dpr, half) {
    let look = looksRef.current.get(o);
    const part = pickedPart(o, picked);
    if (look?.far !== far || look.picked !== part) looksRef.current.set(o, (look = { ...lookOf(o), far, picked: part }));
    const key = `${lookKey(look)}|${dpr}`;
    let sprite = sprites.get(key);
    if (!sprite) {
      sprite = document.createElement('canvas');
      sprite.width = sprite.height = half * 2;
      const ctx = sprite.getContext('2d');
      ctx.translate(half, half);
      ctx.scale(dpr, dpr);
      drawPin(ctx, 0, 0, look);
      sprites.set(key, sprite);
    }
    return sprite;
  }

  return <canvas ref={canvasRef} className="map-pins-canvas" aria-hidden="true" />;
}
