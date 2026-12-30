// El plano de una granja: se elige la capa, se ve dibujada bloque por bloque y abajo dice qué es cada
// pieza y cuántas lleva.

import { useEffect, useRef } from 'react';
import { PIECES, PLANS, legendOf, pieceCounts, rulerOf } from '../../../../../core/guides/farms/plans.mjs';
import { nextPlan } from '../../../../../core/guides/farms/plan.mjs';
import { t } from '../../../../../core/i18n/index.mjs';
import Icon from '../../../components/Icon.jsx';
import { PixelIcon } from '../../../map/icons.jsx';
import { gridRuns } from '../../../map/pixel-art.mjs';
import { TILE, planGrid } from './plan-image.mjs';
import { TILES } from './tiles.mjs';

/**
 * @param {{ farmId: import('../../../../../core/guides/farms/data.mjs').FarmId, planId: string, onPick: (id: string) => void }} props
 */
export default function PlanView({ farmId, planId, onPick }) {
  const plans = PLANS()[farmId];
  const index = plans.findIndex((p) => p.id === planId);
  const plan = plans[index];
  const go = (step) => onPick(nextPlan(farmId, planId, step));
  const counts = pieceCounts(plan);
  return (
    <section className="guide-card farms-plan" aria-labelledby="farms-plan">
      <div className="farms-plan-head">
        <button type="button" className="btn farms-turn" aria-label={t('Plano anterior')} title={t('Plano anterior')} disabled={index === 0} onClick={() => go(-1)}>
          <Icon name="back" size={16} />
        </button>
        <div className="farms-plan-title" aria-live="polite">
          <h2 id="farms-plan">{plan.title}</h2>
          <p className="farms-small">{plan.where}</p>
        </div>
        <button type="button" className="btn farms-turn" aria-label={t('Plano siguiente')} title={t('Plano siguiente')} disabled={index === plans.length - 1} onClick={() => go(1)}>
          <Icon name="arrowRight" size={16} />
        </button>
      </div>
      <Drawing plan={plan} />
      <p>{plan.note}</p>
      <ul className="farms-legend">
        {legendOf(plan).map((c) => (
          <li key={c}>
            <PixelIcon rows={TILES[PIECES()[c].id]} size={32} />
            <span>
              {PIECES()[c].label}
              {counts.has(c) && <span className="check-amount"> × {counts.get(c)}</span>}
            </span>
          </li>
        ))}
      </ul>
      <p className="farms-small farms-page">{t('Plano {n} de {total}', { n: index + 1, total: plans.length })}</p>
    </section>
  );
}

/** El dibujo, con su regla. Se agranda por enteros, para que todos los cuadritos midan igual. */
function Drawing({ plan }) {
  const canvas = useRef(null);
  const ruler = rulerOf(plan);
  const width = plan.rows[0].length * TILE;
  const height = plan.rows.length * TILE;
  useEffect(() => {
    const ctx = canvas.current.getContext('2d');
    ctx.clearRect(0, 0, width, height);
    for (const { x, y, w, color } of gridRuns(planGrid(plan.rows))) {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, 1);
    }
  }, [plan, width, height]);
  return (
    <div className="farms-drawing">
      <div className="farms-board" data-dense={ruler.cols.length > 14 || undefined} style={{ '--native': `${width}px` }}>
        <Ruler className="farms-ruler-x" labels={ruler.cols} />
        <Ruler className="farms-ruler-y" labels={ruler.rows} />
        <canvas ref={canvas} width={width} height={height} role="img" aria-label={t('Plano: {title}. {where}', { title: plan.title, where: plan.where })} />
      </div>
      <p className="farms-small farms-page">{t('Cada cuadro es un bloque. En total, {width} × {height}.', { width: ruler.width, height: ruler.height })}</p>
    </div>
  );
}

/** Los números de la regla. El primero y los de 5 en 5 resaltan, y son los que quedan si no caben todos. */
function Ruler({ className, labels }) {
  return (
    <div className={`farms-ruler ${className}`} aria-hidden="true">
      {labels.map((n, i) => (
        <span key={i} data-main={n === 1 || n % 5 === 0 || undefined}>
          {n ?? '⋮'}
        </span>
      ))}
    </div>
  );
}
