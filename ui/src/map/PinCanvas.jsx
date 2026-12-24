// Los íconos de las estructuras dibujados en un lienzo, para cuando hay demasiados para
// tenerlos como botones (PinLayer.jsx decide). Es solo el dibujo: no recibe clics ni lo lee el
// lector de pantalla; de eso se encarga PinLayer con lo que hay bajo el cursor.

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { GROUP_FONT, drawGroup, drawPin, readStatusColors } from './pin-sprites.mjs';
import { LruCache } from './tile-cache.mjs';

/** Medio lado del dibujo guardado: cabe el grupo más grande con su sombra. */
const SPRITE_HALF = 27;
/** Dibujos guardados (de 12 a 50 KB cada uno, según la pantalla). Sobran: se repiten mucho. */
const sprites = new LruCache(300);

/** Dos puntos con la misma llave se ven igual y comparten dibujo. */
function lookOf(o) {
  if (o.kind === 'pin') return `p|${o.item.type}|${o.item.status}|${o.item.orphan ? 1 : 0}|${o.item.ship ? 1 : 0}`;
  const counts = {};
  let orphan = 0;
  for (const m of o.members) {
    counts[m.status] = (counts[m.status] ?? 0) + 1;
    if (m.orphan) orphan = 1;
  }
  return `g|${Object.keys(counts).sort().map((k) => `${k}${counts[k]}`).join(',')}|${orphan}`;
}

/**
 * @param {{
 *   view: import('./view.mjs').View,
 *   objects: import('./pin-layout.mjs').MapObject[],
 *   skip: Set<string>,   los que ya se ven como botón (elegido, con el foco, bajo el cursor)
 * }} props
 */
export default function PinCanvas({ view, objects, skip }) {
  const canvasRef = useRef(null);
  const colorsRef = useRef(null);
  const looksRef = useRef(new WeakMap());
  const [fontRev, setFontRev] = useState(0);

  // Si la letra de los números llega después del primer dibujo, se dibuja otra vez con ella.
  useEffect(() => {
    if (!document.fonts || document.fonts.check(GROUP_FONT)) return undefined;
    let alive = true;
    document.fonts.load(GROUP_FONT).then(
      () => {
        if (!alive) return;
        sprites.clear();
        setFontRev((n) => n + 1);
      },
      () => {},
    );
    return () => {
      alive = false;
    };
  }, []);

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
    colorsRef.current ??= readStatusColors(canvas.parentElement);
    const half = Math.ceil(SPRITE_HALF * dpr);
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
  }, [view, objects, skip, fontRev]);

  function spriteFor(o, dpr, half) {
    let look = looksRef.current.get(o);
    if (!look) looksRef.current.set(o, (look = lookOf(o)));
    const key = `${look}|${dpr}`;
    let sprite = sprites.get(key);
    if (!sprite) {
      sprite = document.createElement('canvas');
      sprite.width = sprite.height = half * 2;
      const ctx = sprite.getContext('2d');
      ctx.translate(half, half);
      ctx.scale(dpr, dpr);
      if (o.kind === 'group') drawGroup(ctx, 0, 0, colorsRef.current, o.members);
      else drawPin(ctx, 0, 0, colorsRef.current, o.item);
      sprites.set(key, sprite);
    }
    return sprite;
  }

  return <canvas ref={canvasRef} className="map-pins-canvas" aria-hidden="true" />;
}
