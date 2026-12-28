// La brújula y el paisaje de la ventana compañera, en lienzos de pocos pixeles que se agrandan sin suavizar.
// Solo se vuelven a pintar cuando algo cambia: con la app quieta no gastan nada, y el juego lo agradece.
// Los dos son decorativos: el rumbo y lo que falta van escritos.

import { useEffect, useMemo, useRef } from 'react';
import { needleTurn } from '../map/here-tool.mjs';
import { t } from '../../../core/i18n/index.mjs';
import { COMPASS_GRID, paintDial, paintNeedle } from './compass-art.mjs';
import { paintScene } from './scene-art.mjs';

function show(canvas, pixels) {
  if (!canvas) return;
  if (canvas.width !== pixels.width) canvas.width = pixels.width;
  if (canvas.height !== pixels.height) canvas.height = pixels.height;
  canvas.getContext('2d').putImageData(new ImageData(pixels.data, pixels.width, pixels.height), 0, 0);
}

/** Corre `step(segundos desde el anterior)` en cada cuadro, hasta que diga que ya acabó. */
function animate(step) {
  let before = performance.now();
  let frame = requestAnimationFrame(function next(now) {
    // Si la ventana estuvo quieta un rato, no se brinca todo de golpe.
    const more = step(Math.min(0.05, (now - before) / 1000));
    before = now;
    if (more) frame = requestAnimationFrame(next);
  });
  return () => cancelAnimationFrame(frame);
}

/** Un resorte: la aguja se pasa tantito y regresa, como una brújula de verdad. */
const SPRING = { pull: 70, brake: 9.5 };

/**
 * @param {{ degrees: number|null, dim: 'overworld'|'nether'|'end', arrived: boolean, cell: number, calm: boolean }} props
 *   degrees: null sin destino o sin camino; la aguja descansa hacia el norte, en gris.
 */
export function CompassView({ degrees, dim, arrived, cell, calm }) {
  const ref = useRef(null);
  /** Dónde va la aguja. El ángulo no se reinicia al dar la vuelta (needleTurn). */
  const needle = useRef({ angle: degrees ?? 0, speed: 0 });
  const letters = [t('N||norte, en la brújula'), t('E||este, en la brújula'), t('S||sur, en la brújula'), t('O||oeste, en la brújula')].join('');
  const dial = useMemo(() => paintDial({ dim, letters, arrived }), [dim, letters, arrived]);
  const resting = degrees === null;

  useEffect(() => {
    const paint = () => {
      const pixels = { ...dial, data: dial.data.slice() };
      // Al llegar, en medio va el dibujo del destino.
      show(ref.current, arrived ? pixels : paintNeedle(pixels, needle.current.angle, { resting }));
    };
    const now = needle.current;
    const goal = needleTurn(now.angle, degrees ?? 0);
    if (calm || arrived) {
      needle.current = { angle: goal, speed: 0 };
      paint();
      return undefined;
    }
    paint();
    return animate((dt) => {
      // En pasos chicos: con pocos cuadros por segundo, el resorte no se dispara.
      for (let left = dt; left > 0; left -= 0.008) {
        const h = Math.min(0.008, left);
        now.speed += ((goal - now.angle) * SPRING.pull - now.speed * SPRING.brake) * h;
        now.angle += now.speed * h;
      }
      const done = Math.abs(goal - now.angle) < 0.2 && Math.abs(now.speed) < 1;
      if (done) Object.assign(now, { angle: goal, speed: 0 });
      paint();
      return !done;
    });
  }, [dial, degrees, resting, arrived, calm]);

  const side = COMPASS_GRID * cell;
  return <canvas ref={ref} className="co-compass" width={COMPASS_GRID} height={COMPASS_GRID} style={{ width: side, height: side }} aria-hidden="true" />;
}

/** Cuántos pixeles se corre el paisaje por cada bloque que caminas, y lo más que se corre de una vez. */
const SHIFT_PER_BLOCK = 0.5;
const MAX_SHIFT = 90;
const SHIFT_SECONDS = 1.4;

/**
 * @param {{
 *   width: number, height: number, cell: number,
 *   dim: 'overworld'|'nether'|'end', light: boolean, calm: boolean,
 *   me: { dim: string, x: number, z: number }|null,
 *   target: { color: string, power: number }|null,
 * }} props  width y height, en px de CSS; me: al moverse, el paisaje se corre hacia el lado contrario.
 */
export function SceneView({ width, height, cell, dim, light, calm, me, target }) {
  const ref = useRef(null);
  const shift = useRef({ now: 40, to: 40, me });
  const w = Math.ceil(width / cell);
  const h = Math.ceil(height / cell);
  const [x, z] = [me?.x, me?.z];
  const color = target?.color;
  const power = target ? Math.round(target.power * 20) / 20 : 0;

  useEffect(() => {
    if (!w || !h) return undefined;
    const s = shift.current;
    const paint = () => show(ref.current, paintScene(w, h, { dim, light, shift: s.now, target: color ? { color, power } : null }));
    if (me && s.me?.dim === me.dim) {
      const [dx, dz] = [me.x - s.me.x, me.z - s.me.z];
      const side = Math.abs(dx) >= Math.abs(dz) ? Math.sign(dx) : -Math.sign(dz);
      s.to += side * Math.min(MAX_SHIFT, Math.hypot(dx, dz) * SHIFT_PER_BLOCK);
    }
    s.me = me;
    if (calm || Math.abs(s.to - s.now) < 1) {
      s.now = s.to;
      paint();
      return undefined;
    }
    const from = s.now;
    let time = 0;
    return animate((dt) => {
      time = Math.min(1, time + dt / SHIFT_SECONDS);
      s.now = from + (s.to - from) * (1 - (1 - time) ** 3);
      paint();
      return time < 1;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w, h, dim, light, calm, x, z, color, power]);

  return <canvas ref={ref} className="co-scene" style={{ width: w * cell, height: h * cell }} aria-hidden="true" />;
}
