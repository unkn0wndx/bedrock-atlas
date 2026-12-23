// En el yunque: qué unir primero para gastar menos niveles, paso por paso, y qué hacer si algo
// sale "¡Demasiado caro!".

import { Fragment } from 'react';
import Icon from '../../../components/Icon.jsx';
import { PixelIcon } from '../../../map/icons.jsx';
import { ANVIL_LIMIT } from '../../../../../core/guides/enchanting/anvil.mjs';
import { MAX_ITEM_USES } from '../../../../../core/guides/enchanting/choices.mjs';
import { BOOK_ICON, ITEM_ICONS } from './icons.mjs';
import { enchantNames, levels, stepText } from './text.js';

const USES = Array.from({ length: MAX_ITEM_USES + 1 }, (_, n) => ({
  value: n,
  label: n === 0 ? 'Ninguna, es nuevo' : n === 1 ? '1 vez' : n === MAX_ITEM_USES ? `${n} veces o más` : `${n} veces`,
}));

/**
 * @param {{
 *   item: string, plan: import('../../../../../core/guides/enchanting/plan.mjs').AnvilPlan,
 *   picks: Record<string, number>, uses: number,
 *   onUses: (uses: number) => void, onRemove: (ids: string[]) => void,
 * }} props
 */
export default function AnvilCard({ item, plan, picks, uses, onUses, onRemove }) {
  const { steps, total, maxStep, possible } = plan;
  return (
    <section className="guide-card" aria-labelledby="enchanting-anvil">
      <h2 id="enchanting-anvil" className="guide-subtitle">
        {possible ? 'En el yunque, en este orden' : 'En el yunque'}
      </h2>
      <label className="field enchanting-uses">
        <span className="field-label">Veces que el objeto ya pasó por el yunque</span>
        <select className="select" value={uses} onChange={(e) => onUses(Number(e.target.value))}>
          {USES.map((u) => (
            <option key={u.value} value={u.value}>
              {u.label}
            </option>
          ))}
        </select>
      </label>

      {possible ? (
        <>
          <dl className="enchanting-totals">
            <Total label="En total" value={levels(total)} />
            <Total label="El paso más caro" value={levels(maxStep)} />
            <Total label={steps.length === 1 ? 'Paso' : 'Pasos'} value={steps.length} />
          </dl>
          <ol className="step-list enchanting-steps">
            {steps.map((s, i) => (
              <Step key={i} step={s} item={item} />
            ))}
          </ol>
          <p className="enchanting-foot muted">Es el orden más barato con un libro de cada encantamiento. Los libros y el objeto cobran más cada vez que pasan por el yunque.</p>
        </>
      ) : (
        <TooExpensive plan={plan} picks={picks} uses={uses} onRemove={onRemove} />
      )}
    </section>
  );
}

function Total({ label, value }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function Step({ step, item }) {
  const { left, right, cost } = step;
  const icon = (piece) => (piece.kind === 'item' ? ITEM_ICONS[item] : BOOK_ICON);
  const slots = [
    ['Izquierda', left],
    ['Derecha', right],
    ['Queda', left],
  ];
  return (
    <li>
      <div className="enchanting-step">
        <div className="enchanting-step-text">
          <p className="strong">{stepText(step, item)}.</p>
          {left.kind === 'book' && <p className="muted">Queda un libro con {enchantNames(joined(left, right))}.</p>}
        </div>
        <p className="enchanting-cost">{levels(cost)}</p>
        <div className="enchanting-recipe" aria-hidden="true">
          {slots.map(([label, piece], i) => (
            <Fragment key={label}>
              {i > 0 && <Icon name={i === 1 ? 'plus' : 'arrowRight'} size={18} />}
              <span className="enchanting-recipe-slot">
                <span className="slot slot-sm">
                  <PixelIcon rows={icon(piece)} size={32} />
                </span>
                {label}
              </span>
            </Fragment>
          ))}
        </div>
      </div>
    </li>
  );
}

/** Lo que trae el resultado. Dos libros iguales suben un nivel. */
function joined(left, right) {
  const [same] = right.enchants;
  if (left.enchants.length === 1 && left.enchants[0][0] === same[0]) return [[same[0], same[1] + 1]];
  return [...left.enchants, ...right.enchants];
}

/** Sin pasos: quien empieza a unir libros y se topa con el límite a la mitad, pierde los niveles. */
function TooExpensive({ plan, picks, uses, onRemove }) {
  const drop = plan.drop.slice(0, 3);
  if (uses >= MAX_ITEM_USES) {
    return (
      <div className="notice notice-warn" role="status">
        <Icon name="warning" className="notice-icon" />
        <div className="notice-body">
          <strong>Ya no le cabe nada.</strong>
          <p>Con {MAX_ITEM_USES} usos, cualquier paso pasa de {ANVIL_LIMIT} niveles y el juego no deja. Usa uno nuevo, o pásalo por la afiladora: le quita los usos, pero también los encantamientos (las maldiciones no).</p>
        </div>
      </div>
    );
  }
  return (
    <div className="notice notice-warn" role="status">
      <Icon name="warning" className="notice-icon" />
      <div className="notice-body">
        <strong>¡Demasiado caro!</strong>
        <p>
          Con todo junto, el paso más caro pide {levels(plan.maxStep)} y el juego no deja pasar de {ANVIL_LIMIT}. Empieza con un objeto nuevo{drop.length ? ' o quita algo:' : ' o quita algo.'}
        </p>
        {drop.length > 0 && (
          <div className="enchanting-drop">
            {drop.map((d) => (
              <button key={d.ids.join()} type="button" className="btn btn-sm" onClick={() => onRemove(d.ids)}>
                Quitar {enchantNames(d.ids.map((id) => [id, picks[id]]))}
                <span className="muted">lo demás cuesta {levels(d.total)}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
