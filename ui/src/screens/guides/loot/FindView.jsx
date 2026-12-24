// "¿Qué buscas?": los objetos a un lado y, del elegido, dónde sale, de más a menos probable.

import { useState } from 'react';
import { StructureIcon } from '../../../map/icons.jsx';
import { gameGuide } from '../../../../../core/guides/registry.mjs';
import { ITEM_GROUPS, TRIM_IDS, lootItem } from '../../../../../core/guides/loot/items.mjs';
import { chanceText, oddsText, oneInText, searchLoot, whereToGet } from '../../../../../core/guides/loot/plan.mjs';
import FindOnMap from '../kit/FindOnMap.jsx';
import { Picker, SearchField, usePicker } from '../kit/Picker.jsx';
import Slot from '../kit/Slot.jsx';
import { LOOT_ICONS } from './icons.mjs';
import { t } from '../../../../../core/i18n/index.mjs';

export default function FindView({ state, change, version, world, onFind, onOpenGuide }) {
  const [query, setQuery] = useState('');
  const item = lootItem(state.item);
  const picker = usePicker(item !== null);
  const found = searchLoot(query, version);
  const groups = ITEM_GROUPS().map((g) => ({ ...g, items: found.filter((i) => i.group === g.id) })).filter((g) => g.items.length);

  function pick(id) {
    change((s) => ({ ...s, item: id }));
    picker.close();
  }

  return (
    <div className="guide-split">
      <Picker title={t('¿Qué buscas?')} picker={picker} chosen={item && { name: item.name, rows: LOOT_ICONS[item.id] }} change={t('Buscar otra cosa')}>
        <SearchField label={t('Escribe o elige')} value={query} onChange={setQuery} onEnter={() => query.trim() && found[0] && pick(found[0].id)} />
        {groups.map((g) => (
          <section key={g.id} className="loot-group" aria-labelledby={`loot-${g.id}`}>
            <h3 id={`loot-${g.id}`}>{g.label}</h3>
            <div className="slot-grid">
              {g.items.map((i) => (
                <Slot key={i.id} rows={LOOT_ICONS[i.id]} label={i.name} selected={i.id === state.item} onClick={() => pick(i.id)} />
              ))}
            </div>
          </section>
        ))}
        {!found.length && <p className="muted">{t('Eso no está en esta guía, o todavía no existe en la {version}.', { version })}</p>}
      </Picker>

      <div className="guide-result">
        <h2 className="guide-subtitle" ref={picker.result} tabIndex={-1} aria-live="polite">
          {item ? t('Dónde sale: {name}', { name: item.name }) : t('Dónde sale')}
        </h2>
        {item ? (
          <Places item={item} state={state} change={change} version={version} world={world} onFind={onFind} onOpenGuide={onOpenGuide} />
        ) : (
          <p className="muted">{t('Elige algo y aquí sale en qué cofres está y con qué probabilidad.')}</p>
        )}
      </div>
    </div>
  );
}

function Places({ item, state, change, version, world, onFind, onOpenGuide }) {
  const { groups, others } = whereToGet(item.id, version);
  const isTrim = TRIM_IDS.includes(item.id);
  const toggle = () => change((s) => ({ ...s, trims: s.trims.includes(item.id) ? s.trims.filter((x) => x !== item.id) : [...s.trims, item.id] }));
  return (
    <>
      {item.use && <p>{item.use}</p>}
      {isTrim && (
        <label className="loot-have">
          <input type="checkbox" checked={state.trims.includes(item.id)} onChange={toggle} />
          {t('Ya tengo esta plantilla')}
        </label>
      )}
      {groups.length === 0 && <p className="muted">{t('En la {version} todavía no existe.', { version })}</p>}
      {groups.length > 0 && (
        <p className="loot-note">{t('Es la probabilidad de que salga al menos uno en cada cofre o criatura. No es una promesa: puedes abrir varios y que no salga.')}</p>
      )}
      {groups.map((g) => (
        <section key={g.id} className="guide-card loot-place" aria-labelledby={`place-${g.id}`}>
          <div className="loot-place-head">
            {g.icon && <StructureIcon type={g.icon} size={32} />}
            <h3 id={`place-${g.id}`}>{g.label}</h3>
          </div>
          {g.rows.length > 0 && (
            <ul className="loot-rows">
              {g.rows.map((r) => (
                <li key={r.id}>
                  <span className="loot-chance" aria-hidden="true">
                    {chanceText(r.chance)}
                  </span>
                  <span className="loot-row-text">
                    <span className="loot-row-name">{r.label}</span>
                    <span className="visually-hidden">: {oddsText(r)}. </span>
                    {oneInText(r) && <span className="loot-row-note">{oneInText(r)}</span>}
                  </span>
                  <span className="loot-bar" aria-hidden="true">
                    <span style={{ width: `${Math.max(1, r.chance * 100)}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          )}
          {g.extra.map((text) => (
            <p key={text}>{text}</p>
          ))}
          {g.note && <p className="muted">{g.note}</p>}
          {world && g.places.length > 0 && (
            <div className="loot-actions">
              {g.places.map((p) => (
                <FindOnMap key={`${p.kind}|${p.id}`} place={p} world={world} onFind={onFind} />
              ))}
            </div>
          )}
        </section>
      ))}
      {!world && groups.some((g) => g.places.length) && <p className="muted">{t('Agrega un mundo y te lo busco en su mapa.')}</p>}
      {others.length > 0 && (
        <section className="guide-card">
          <h3>{t('Otra manera')}</h3>
          {others.map((o) => (
            <div key={o.text} className="loot-other">
              <p>{o.text}</p>
              {o.guide && (
                <button type="button" className="btn btn-sm" onClick={() => onOpenGuide(o.guide.id, o.guide.params)}>
                  {gameGuide(o.guide.id).title}
                </button>
              )}
            </div>
          ))}
        </section>
      )}
    </>
  );
}
