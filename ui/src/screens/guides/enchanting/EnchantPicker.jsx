// Los encantamientos que acepta el objeto: se prenden y se apagan, con su nivel. Los que chocan
// con uno elegido se apagan y dicen con cuál.

import { useState } from 'react';
import Icon from '../../../components/Icon.jsx';
import { keepFocus } from '../../../components/keep-focus.js';
import { PixelIcon } from '../../../map/icons.jsx';
import { isCombo } from '../../../../../core/guides/enchanting/choices.mjs';
import { ENCHANTMENTS, ITEMS } from '../../../../../core/guides/enchanting/data.mjs';
import { levelLabel } from '../../../../../core/guides/enchanting/plan.mjs';
import { ITEM_ICONS } from './icons.mjs';
import { listAnd, t, tn } from '../../../../../core/i18n/index.mjs';

/**
 * @param {{
 *   headRef: import('react').Ref<HTMLHeadingElement>, item: string,
 *   options: import('../../../../../core/guides/enchanting/choices.mjs').Option[],
 *   picks: Record<string, number>,
 *   combos: import('../../../../../core/guides/enchanting/data.mjs').Combo[],
 *   onToggle: (id: string) => void, onLevel: (id: string, level: number) => void,
 *   onPicks: (picks: Record<string, number>) => void, onChangeItem: () => void,
 * }} props
 */
export default function EnchantPicker({ headRef, item, options, picks, combos, onToggle, onLevel, onPicks, onChangeItem }) {
  const { name, also } = ITEMS()[item];
  const curses = options.filter((o) => ENCHANTMENTS()[o.id].curse);
  const useful = options.filter((o) => !ENCHANTMENTS()[o.id].curse);
  const count = Object.keys(picks).length;
  // Abiertas si ya elegiste una; después, como las dejes.
  const [showCurses, setShowCurses] = useState(() => curses.some((o) => o.on));
  const list = (some) => (
    <ul className="enchanting-options">
      {some.map((o) => (
        <Option key={o.id} option={o} onToggle={() => onToggle(o.id)} onLevel={(level) => onLevel(o.id, level)} />
      ))}
    </ul>
  );
  return (
    <section className="guide-card" aria-labelledby="enchanting-item">
      <div className="enchanting-item">
        <span className="slot" aria-hidden="true">
          <PixelIcon rows={ITEM_ICONS()[item]} size={32} />
        </span>
        <div className="enchanting-item-text">
          <h2 id="enchanting-item" ref={headRef} tabIndex={-1} className="guide-subtitle">
            {name}
          </h2>
          <p className="muted">{count ? tn(count, '{n} encantamiento elegido.', '{n} encantamientos elegidos.') : (also ?? t('Elige lo que le quieres poner.'))}</p>
        </div>
        <button type="button" className="btn" onClick={onChangeItem}>
          {t('Cambiar objeto')}
        </button>
      </div>

      <div className="enchanting-combos" role="group" aria-label={t('Lo recomendado')}>
        {combos.length > 1 && <span className="enchanting-combos-label">{t('Lo recomendado')}</span>}
        {combos.map((c) => {
          const on = isCombo(picks, c.picks);
          return (
            <button key={c.id} type="button" className="btn enchanting-combo" aria-pressed={on} onClick={() => onPicks(c.picks)}>
              {on && <Icon name="check" size={16} />}
              {c.label}
            </button>
          );
        })}
        {count > 0 && (
          <button
            type="button"
            className="btn btn-quiet"
            onClick={(e) => {
              keepFocus(e);
              onPicks({});
            }}
          >
            {t('Quitar todo')}
          </button>
        )}
      </div>

      {list(useful)}
      {curses.length > 0 && (
        <details className="enchanting-more" open={showCurses} onToggle={(e) => setShowCurses(e.currentTarget.open)}>
          <summary>{curses.length > 1 ? t('Maldiciones') : t('Maldición')}</summary>
          {list(curses)}
        </details>
      )}
    </section>
  );
}

function Option({ option, onToggle, onLevel }) {
  const { id, on, level, blockedBy, exists } = option;
  const { name, does, max, since } = ENCHANTMENTS()[id];
  const off = !exists ? t('Desde la {since}', { since }) : blockedBy.length ? t('Choca con {names}', { names: listAnd(blockedBy.map((b) => ENCHANTMENTS()[b].name)) }) : null;
  return (
    <li className="enchanting-option" data-on={on || undefined}>
      <button type="button" className="enchanting-toggle" aria-pressed={on} disabled={Boolean(off)} onClick={onToggle}>
        <span className="enchanting-box" aria-hidden="true">
          {on && <Icon name="check" size={16} strokeWidth={3} />}
        </span>
        <span className="enchanting-option-text">
          <span className="enchanting-option-name">
            {name}
            {max > 1 && !on && <span className="enchanting-max"> {t('hasta {max}', { max: levelLabel(max) })}</span>}
          </span>
          <span className="enchanting-does">{does}</span>
          {off && <span className="enchanting-off">{off}</span>}
        </span>
      </button>
      {on && max > 1 && (
        <select className="select enchanting-level" value={level} aria-label={t('Nivel de {name}', { name })} onChange={(e) => onLevel(Number(e.target.value))}>
          {Array.from({ length: max }, (_, i) => i + 1).map((l) => (
            <option key={l} value={l}>
              {levelLabel(l)}
            </option>
          ))}
        </select>
      )}
    </li>
  );
}
