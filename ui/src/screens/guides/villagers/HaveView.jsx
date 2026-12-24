// "¿Qué te sobra?": eliges lo que tienes y sale a quién vendérselo.

import { useRef, useState } from 'react';
import { ITEMS } from '../../../../../core/guides/villagers/items.mjs';
import { toggled } from '../../../../../core/guides/villagers/memory.mjs';
import { COMMON_SPARES, findBuyers, searchSpares } from '../../../../../core/guides/villagers/search.mjs';
import { keepFocus } from '../../../components/keep-focus.js';
import { SearchField } from '../kit/Picker.jsx';
import Slot from '../kit/Slot.jsx';
import SellerCard from './SellerCard.jsx';
import { itemRows } from './parts.jsx';
import { t, tn } from '../../../../../core/i18n/index.mjs';

export default function HaveView({ state, change, goTo, version }) {
  const [query, setQuery] = useState('');
  const [all, setAll] = useState(false);
  const result = useRef(null);
  const { have } = state;
  const found = searchSpares(query, version);
  const short = !all && !query.trim();
  const shown = short ? found.filter((id) => COMMON_SPARES.includes(id) || have.includes(id)) : found;
  const { sellers, cheapest } = findBuyers(have, version);

  function showResult() {
    result.current?.focus({ preventScroll: true });
    result.current?.scrollIntoView({ block: 'start' });
  }

  const toggle = (id) => change((s) => ({ have: toggled(s.have, id) }));

  return (
    <div className="guide-split">
      <section className="guide-card">
        <h2>{t('¿Qué te sobra?')}</h2>
        <SearchField label={t('Escribe o elige todo lo que tengas')} value={query} onChange={setQuery} onEnter={() => query.trim() && found[0] && toggle(found[0])} />
        {shown.length > 0 ? (
          <div className="slot-grid">
            {shown.map((id) => (
              <Slot key={id} rows={itemRows(id)} label={ITEMS()[id].name} selected={have.includes(id)} onClick={() => toggle(id)} />
            ))}
          </div>
        ) : (
          <p className="muted">{t('Ningún aldeano compra eso.')}</p>
        )}
        <div className="villagers-actions">
          {sellers.length > 0 && (
            <button type="button" className="btn btn-sm btn-primary villagers-narrow" onClick={showResult}>
              {t('Ver a quién vendérselo')}
            </button>
          )}
          {!query.trim() && found.length > COMMON_SPARES.length && (
            <button type="button" className="btn btn-sm" aria-expanded={all} onClick={() => setAll(!all)}>
              {all ? t('Ver solo lo más común') : t('Ver las {n} cosas que compran', { n: found.length })}
            </button>
          )}
          {have.length > 0 && (
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={(e) => {
                keepFocus(e);
                change({ have: [] });
              }}
            >
              {t('Quitar todo')}
            </button>
          )}
        </div>
      </section>

      <div className="guide-result">
        <h2 className="guide-subtitle" ref={result} tabIndex={-1} aria-live="polite">
          {sellers.length ? tn(sellers.length, 'A quién vendérselo: {n} opción', 'A quién vendérselo: {n} opciones') : t('A quién vendérselo')}
        </h2>
        {have.length === 0 && <p className="muted">{t('Elige lo que tengas de sobra. Primero sale quien te compra más cosas.')}</p>}
        {have.length > 0 && sellers.length === 0 && <p className="muted">{t('En la {version} nadie compra eso.', { version })}</p>}
        {sellers.map((s) => (
          <SellerCard key={s.job} seller={s} tagOf={(trade) => (cheapest.has(trade) ? t('Pide menos') : null)} goTo={goTo} />
        ))}
      </div>
    </div>
  );
}
