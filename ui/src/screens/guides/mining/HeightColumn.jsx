// La columna del mundo, de lo más alto a la roca madre: cuánto hay del mineral a cada altura y
// una línea que se mueve con el dedo, el ratón o las flechas. Lo mismo está en texto a su lado.

import { useMemo, useRef } from 'react';
import { bestHeights, columnRows, worldShape } from '../../../../../core/guides/mining/distribution.mjs';
import { yText } from '../../../../../core/guides/mining/advice.mjs';
import { axisTicks, rowStep } from './mining-text.mjs';
import { t } from '../../../../../core/i18n/index.mjs';

const KEYS = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 };

/**
 * @param {{
 *   ore: import('../../../../../core/guides/mining/ores.mjs').Ore, version: string,
 *   biome: import('../../../../../core/guides/mining/ores.mjs').OreBiome|null,
 *   y: number, onChange: (y: number) => void,
 * }} props
 */
export default function HeightColumn({ ore, version, biome, y, onChange }) {
  const plot = useRef(null);
  const shape = worldShape(ore.dim, version);
  const { top, bottom, rockFrom, rockTo, sea, deepslate, lava } = shape;
  const step = rowStep(shape);
  const total = top - bottom + 1;
  const { rows, marks } = useMemo(() => {
    const { main, others } = bestHeights(ore, version, biome);
    return { rows: columnRows(ore, version, biome, step), marks: main ? [main, ...others.filter((p) => p.amount >= main.amount / 2)] : [] };
  }, [ore, version, biome, step]);

  /** Dónde va el borde de arriba de una altura, en % del alto. */
  const at = (h) => `${((top - h) / total) * 100}%`;
  const span = (from, to) => ({ top: at(to), height: `${((to - from + 1) / total) * 100}%` });
  const zones = [
    sea !== null && { className: 'mining-under', from: bottom, to: sea, label: t('Nivel del mar') },
    deepslate !== null && { className: 'mining-deep', from: bottom, to: deepslate, label: t('Pizarra profunda') },
    { className: 'mining-lava', from: rockFrom, to: lava, label: ore.dim === 'nether' ? t('Mar de lava') : t('Lava') },
    { className: 'mining-floor', from: bottom, to: rockFrom - 1 },
    rockTo < top && { className: 'mining-roof', from: rockTo + 1, to: top },
  ].filter(Boolean);
  const move = (next) => onChange(Math.min(rockTo, Math.max(rockFrom, next)));

  function follow(e) {
    const box = plot.current.getBoundingClientRect();
    move(top - Math.floor(((e.clientY - box.top) / box.height) * total));
  }

  // Un número de la orilla se esconde si la marca de una buena altura le queda encima.
  const near = (tick) => marks.some((m) => !m.wide && Math.abs(m.y - tick) < total * 0.035);

  return (
    <div className="mining-column">
      <div className="mining-axis" aria-hidden="true">
        {axisTicks(shape)
          .filter((tick) => !near(tick))
          .map((tick) => (
            <span key={tick} style={{ top: at(tick) }}>
              {tick}
            </span>
          ))}
        {marks
          .filter((m) => !m.wide)
          .map((m) => (
            <strong key={m.y} style={{ top: at(m.y) }}>
              {m.y}
            </strong>
          ))}
      </div>
      <div
        ref={plot}
        className="mining-plot"
        role="slider"
        tabIndex={0}
        aria-label={t('Altura')}
        aria-orientation="vertical"
        aria-valuemin={rockFrom}
        aria-valuemax={rockTo}
        aria-valuenow={y}
        aria-valuetext={yText(y)}
        onKeyDown={(e) => {
          if (KEYS[e.key]) move(y + KEYS[e.key]);
          else if (e.key === 'Home') move(rockFrom);
          else if (e.key === 'End') move(rockTo);
          else return;
          e.preventDefault();
        }}
        onPointerDown={(e) => {
          if (e.button) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          follow(e);
        }}
        onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && follow(e)}
      >
        {zones.map((z) => (
          <span key={z.className} className={`mining-zone ${z.className}`} style={span(z.from, z.to)} aria-hidden="true" />
        ))}
        <svg className="mining-bars" viewBox={`0 0 100 ${total}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
          {rows
            .filter((r) => r.share > 0)
            .map((r) => (
              <rect key={r.y} x="0" y={top - r.y} width={Math.max(2, r.share * 100)} height={step * 0.82} />
            ))}
        </svg>
        {/* Los nombres van encima de las barras; el de una zona muy delgada, arriba de ella. */}
        {zones
          .filter((z) => z.label)
          .map((z) => (
            <span key={z.className} className="mining-zone-name" aria-hidden="true" data-above={(z.to - z.from) / total < 0.05 || undefined} style={{ top: at(z.to) }}>
              {z.label}
            </span>
          ))}
        {marks.map((m) => (
          <span key={m.y} className="mining-mark" aria-hidden="true" style={span(m.from, m.to)} />
        ))}
        <span className="mining-cursor" aria-hidden="true" style={{ top: `${((top - y + 0.5) / total) * 100}%` }}>
          <span>{yText(y)}</span>
        </span>
      </div>
    </div>
  );
}
