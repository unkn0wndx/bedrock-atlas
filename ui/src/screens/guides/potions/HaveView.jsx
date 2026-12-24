// "Con lo que tengo": marcas tus ingredientes y sale lo que ya puedes preparar y a qué le falta
// una sola cosa.

import { useRef } from 'react';
import { availability } from '../../../../../core/guides/version.mjs';
import { INGREDIENTS, effectById, ingredientNote, placesIn, toggleHave, whatCanIBrew } from '../../../../../core/guides/potions/index.mjs';
import Icon from '../../../components/Icon.jsx';
import { PixelIcon } from '../../../map/icons.jsx';
import FindOnMap from '../kit/FindOnMap.jsx';
import Slot from '../kit/Slot.jsx';
import { versionNote } from './EffectPicker.jsx';
import { ITEM_ICONS, bottleIcon } from './icons.mjs';
import { slotLabel } from './slot-label.mjs';
import { listAnd, listOr, perLanguage, t, tn } from '../../../../../core/i18n/index.mjs';

/** Lo que se usa en muchas pociones va primero. */
const COMMON = ['blaze_powder', 'nether_wart', 'fermented_spider_eye', 'redstone', 'glowstone_dust', 'gunpowder', 'dragon_breath'];
const GROUPS = perLanguage(() => [
  { title: t('Para casi todas'), ids: COMMON },
  { title: t('Lo que da el efecto'), ids: Object.keys(INGREDIENTS()).filter((id) => !COMMON.includes(id)) },
]);

const EXTRA = perLanguage(() => ({ long: t('más larga'), strong: t('más fuerte'), splash: t('arrojadiza||una poción'), lingering: t('persistente||una poción') }));

/** "También más larga y arrojadiza." */
function alsoText({ strengths, forms }) {
  const extra = [...strengths, ...forms].filter((x) => EXTRA()[x]).map((x) => EXTRA()[x]);
  return extra.length ? t('También {extra}.', { extra: listAnd(extra) }) : null;
}

/** El puesto, las botellas y el agua se quedan: aquí no se ven. */
const withoutIngredients = (have) => Object.fromEntries(Object.entries(have).filter(([id]) => !INGREDIENTS()[id]));

/** Junta los efectos a los que les falta lo mismo; primero lo que abre más pociones. */
function byMissing(almost) {
  const groups = new Map();
  for (const { effect, missing } of almost) {
    const key = missing.join('|');
    groups.set(key, { key, missing, effects: [...(groups.get(key)?.effects ?? []), effect] });
  }
  return [...groups.values()].sort((a, b) => b.effects.length - a.effects.length);
}

/**
 * @param {{
 *   have: Record<string, number>, version: string, world: object|null,
 *   onHave: (next: (have: Record<string, number>) => Record<string, number>) => void, onOpen: (patch: object) => void,
 *   onFind: (place: import('../kit/FindOnMap.jsx').MapPlace) => void,
 * }} props
 */
export default function HaveView({ have, version, world, onHave, onOpen, onFind }) {
  const results = useRef(/** @type {HTMLHeadingElement|null} */ (null));
  const owned = Object.keys(have).filter((id) => INGREDIENTS()[id]);
  const { ready, almost } = whatCanIBrew(owned, version);
  const groups = byMissing(almost);

  return (
    <div className="potions-layout potions-have">
      <section className="guide-card" aria-labelledby="potions-have">
        <div className="potions-card-head">
          <h2 id="potions-have">{t('¿Qué tienes?')}</h2>
          <button type="button" className="btn-link" disabled={!owned.length} onClick={() => onHave(withoutIngredients)}>
            {t('Quitar todo')}
          </button>
        </div>
        <p className="muted">{t('También te hacen falta un puesto de destilado y botellas de agua.')}</p>
        {GROUPS().map((g) => (
          <div key={g.title} role="group" aria-label={g.title} className="potions-group">
            <h3>{g.title}</h3>
            <div className="slot-grid">
              {g.ids.map((id) => {
                const item = INGREDIENTS()[id];
                const has = availability(item, version);
                return (
                  <Slot
                    key={id}
                    rows={ITEM_ICONS[id]}
                    label={slotLabel(item.label)}
                    note={versionNote(has, item.since)}
                    selected={Boolean(have[id])}
                    disabled={has === 'no'}
                    onClick={() => onHave((prev) => toggleHave(prev, id))}
                  />
                );
              })}
            </div>
          </div>
        ))}
      </section>

      <div className="potions-plan">
        <section className="guide-card" aria-labelledby="potions-ready">
          <h2 id="potions-ready" ref={results} tabIndex={-1}>
            {t('Ya puedes preparar')}
          </h2>
          {ready.length ? (
            <ul className="potions-results">
              {ready.map((r) => (
                <li key={r.effect}>
                  <button type="button" className="potions-result" onClick={() => onOpen({ effect: r.effect, via: r.via })}>
                    <span className="slot slot-sm" aria-hidden="true">
                      <PixelIcon rows={bottleIcon(r.effect)} size={32} />
                    </span>
                    <span className="potions-result-text">
                      <span className="slot-label">{effectById(r.effect).label}</span>
                      {alsoText(r) && <span className="slot-note">{alsoText(r)}</span>}
                    </span>
                    <Icon name="arrowRight" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">
              {owned.length ? t('Con eso todavía nada.') : t('Marca lo que tienes.')} {t('Casi todo empieza con polvo de Blaze, que es el combustible, y verruga del Nether.')}
            </p>
          )}
        </section>

        {groups.length > 0 && (
          <section className="guide-card" aria-labelledby="potions-almost">
            <h2 id="potions-almost">{t('Te falta una sola cosa')}</h2>
            <ul className="potions-almost">
              {groups.map((g) => (
                <li key={g.key}>
                  <div className="potions-missing">
                    {g.missing.map((id) => (
                      <span key={id} className="slot slot-sm" aria-hidden="true">
                        <PixelIcon rows={ITEM_ICONS[id]} size={32} />
                      </span>
                    ))}
                    <span className="potions-result-text">
                      <span className="check-label">{listOr(g.missing.map((id) => INGREDIENTS()[id].label))}</span>
                      {g.missing.length === 1 && <span className="check-note">{ingredientNote(g.missing[0])}</span>}
                    </span>
                    {g.missing.length === 1 && placesIn(INGREDIENTS()[g.missing[0]].places, version).map((p) => <FindOnMap key={p.id} place={p} world={world} onFind={onFind} />)}
                  </div>
                  <div className="potions-unlocks">
                    <span className="slot-note">{t('Con eso:')}</span>
                    {g.effects.map((effect) => (
                      <button key={effect} type="button" className="btn btn-sm" onClick={() => onOpen({ effect })}>
                        <PixelIcon rows={bottleIcon(effect)} size={16} />
                        {effectById(effect).label}
                      </button>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <div className="potions-summary">
        <span role="status">
          {almost.length
            ? tn(almost.length, 'Puedes preparar {ready} · a {n} le falta una cosa', 'Puedes preparar {ready} · a {n} les falta una cosa', { ready: ready.length })
            : t('Puedes preparar {ready}', { ready: ready.length })}
        </span>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => {
            results.current?.closest('.guide-card')?.scrollIntoView({ block: 'start' });
            results.current?.focus({ preventScroll: true });
          }}
        >
          {t('Ver cuáles')}
        </button>
      </div>
    </div>
  );
}
