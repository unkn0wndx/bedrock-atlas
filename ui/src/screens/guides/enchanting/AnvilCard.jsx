// En el yunque: qué unir primero para gastar menos niveles, paso por paso, y qué hacer si algo
// sale "¡Demasiado caro!".

import { Fragment, useId, useState } from 'react';
import Icon from '../../../components/Icon.jsx';
import { keepFocus } from '../../../components/keep-focus.js';
import { PixelIcon } from '../../../map/icons.jsx';
import { ANVIL_LIMIT } from '../../../../../core/guides/enchanting/anvil.mjs';
import { MAX_ITEM_USES } from '../../../../../core/guides/enchanting/choices.mjs';
import { enchantLabel, levelLabel, maxMade } from '../../../../../core/guides/enchanting/plan.mjs';
import { BOOK_ICON, ITEM_ICONS } from './icons.mjs';
import { enchantNames, levels, resultText, stepText, waysText } from './text.js';
import { perLanguage, t, tn } from '../../../../../core/i18n/index.mjs';

const USES = perLanguage(() => Array.from({ length: MAX_ITEM_USES + 1 }, (_, n) => ({
  value: n,
  label: n === 0 ? t('Ninguna, es nuevo') : n === MAX_ITEM_USES ? t('{n} veces o más', { n }) : tn(n, '{n} vez', '{n} veces'),
})));

/**
 * @param {{
 *   headRef: import('react').Ref<HTMLHeadingElement>,
 *   item: string, plan: import('../../../../../core/guides/enchanting/plan.mjs').AnvilPlan,
 *   picks: Record<string, number>, uses: number, made: Record<string, number>,
 *   onUses: (uses: number) => void, onMade: (id: string, times: number) => void,
 *   onRemove: (ids: string[]) => void,
 * }} props
 */
export default function AnvilCard({ headRef, item, plan, picks, uses, made, onUses, onMade, onRemove }) {
  const { steps, total, maxStep, possible } = plan;
  const usesHelp = useId();
  const books = Object.entries(picks).filter(([id, level]) => maxMade(id, level) > 0);
  const anyMade = books.some(([id]) => made[id]);
  return (
    <section className="guide-card" aria-labelledby="enchanting-anvil">
      <h2 id="enchanting-anvil" ref={headRef} tabIndex={-1} className="guide-subtitle">
        {possible ? t('En el yunque, en este orden') : t('En el yunque')}
      </h2>
      <label className="field enchanting-uses">
        <span className="field-label">{t('Veces que el objeto ya pasó por el yunque')}</span>
        <select className="select" value={uses} aria-describedby={usesHelp} onChange={(e) => onUses(Number(e.target.value))}>
          {USES().map((u) => (
            <option key={u.value} value={u.value}>
              {u.label}
            </option>
          ))}
        </select>
      </label>
      <p id={usesHelp} className="enchanting-foot muted">
        {t('¿Ya trae encantamientos? Lo que choque con ellos no se le pone, y si va en un libro con varios se pierde sin aviso.')}
      </p>
      {books.length > 0 && <MadeBooks books={books} made={made} onMade={onMade} />}

      {possible ? (
        <>
          <dl className="enchanting-totals">
            <Total label={t('En total')} value={levels(total)} />
            <Total label={t('El paso más caro')} value={levels(maxStep)} />
            <Total label={steps.length === 1 ? t('Paso') : t('Pasos')} value={steps.length} />
          </dl>
          {books.length > 0 && (
            <p className="enchanting-foot muted">
              {anyMade ? t('Ya cuenta que juntaste libros, pero no los niveles que gastaste al juntarlos.') : t('Es con libros que no has juntado: si juntas dos iguales, ese libro sale más caro. Anótalo arriba.')}
            </p>
          )}
          <ol className="step-list enchanting-steps">
            {steps.map((s, i) => (
              <Step key={i} step={s} item={item} />
            ))}
          </ol>
          <p className="enchanting-foot muted">{t('Es el orden más barato para estos libros. Los libros y el objeto cobran más cada vez que pasan por el yunque.')}</p>
        </>
      ) : (
        <TooExpensive plan={plan} picks={picks} uses={uses} anyMade={anyMade} onRemove={onRemove} />
      )}
    </section>
  );
}

/** De qué nivel eran los libros con los que se hizo cada uno: cada unión previa lo encarece. */
function MadeBooks({ books, made, onMade }) {
  const marked = books.filter(([id]) => made[id]).length;
  // Abierto si ya anotaste alguno; después, como lo dejes.
  const [open, setOpen] = useState(marked > 0);
  return (
    <details className="enchanting-more" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <span>
          {t('¿Hiciste algún libro juntando iguales?')}
          {marked > 0 && <span className="enchanting-marked"> {tn(marked, '{n} anotado', '{n} anotados')}</span>}
        </span>
      </summary>
      <p className="muted">{t('¿De qué nivel eran los que juntaste? Si eran de varios, elige el más bajo.')}</p>
      <ul className="enchanting-made">
        {books.map(([id, level]) => (
          <li key={id}>
            <label>
              <span>{enchantLabel(id, level)}</span>
              <select className="select" value={made[id] ?? 0} onChange={(e) => onMade(id, Number(e.target.value))}>
                <option value={0}>{t('Ya venía así')}</option>
                {Array.from({ length: maxMade(id, level) }, (_, i) => i + 1).map((times) => (
                  <option key={times} value={times}>
                    {t('De nivel {levelLabel}', { levelLabel: levelLabel(level - times) })}
                  </option>
                ))}
              </select>
            </label>
          </li>
        ))}
      </ul>
    </details>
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
  const { left, right, result, cost } = step;
  const after = resultText(step);
  const icon = (piece) => (piece.kind === 'item' ? ITEM_ICONS()[item] : BOOK_ICON);
  const slots = [
    [t('Izquierda'), left],
    [t('Derecha'), right],
    [t('Queda'), result],
  ];
  return (
    <li>
      <div className="enchanting-step">
        <div className="enchanting-step-text">
          <p className="strong">{stepText(step, item)}.</p>
          {after && <p className="muted">{after}</p>}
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

/** Sin pasos: quien empieza a unir libros y se topa con el límite a la mitad, pierde los niveles. */
function TooExpensive({ plan, picks, uses, anyMade, onRemove }) {
  const drop = plan.drop.slice(0, 3);
  const ways = waysText({ used: uses > 0, made: anyMade, drop: drop.length > 0 });
  if (uses >= MAX_ITEM_USES) {
    return (
      <div className="notice notice-warn" role="status">
        <Icon name="warning" className="notice-icon" />
        <div className="notice-body">
          <strong>{t('Ya no le cabe nada.')}</strong>
          <p>{t('Con {MAX_ITEM_USES} usos, cualquier paso pasa de {ANVIL_LIMIT} niveles y el juego no deja. Usa uno nuevo, o pásalo por la afiladora: le quita los usos, pero también los encantamientos (las maldiciones no).', { MAX_ITEM_USES, ANVIL_LIMIT })}</p>
        </div>
      </div>
    );
  }
  return (
    <div className="notice notice-warn" role="status">
      <Icon name="warning" className="notice-icon" />
      <div className="notice-body">
        <strong>{t('¡Demasiado caro!')}</strong>
        <p>
          {t('Con todo junto, el paso más caro pide {cost} y el juego no deja pasar de {limit}.', { cost: levels(plan.maxStep), limit: ANVIL_LIMIT })} {ways}
        </p>
        {drop.length > 0 && (
          <div className="enchanting-drop">
            {drop.map((d) => (
              <button
                key={d.ids.join()}
                type="button"
                className="btn btn-sm"
                onClick={(e) => {
                  keepFocus(e);
                  onRemove(d.ids);
                }}
              >
                {t('Quitar {enchants}', { enchants: enchantNames(d.ids.map((id) => [id, picks[id]])) })}
                <span className="muted">{t('lo demás cuesta {total}', { total: levels(d.total) })}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
