// "¿Qué buscas?": quién lo vende, desde qué nivel, cuánto cuesta y qué bloque necesita.

import { useState } from 'react';
import { BOOKS_NEVER_SOLD } from '../../../../../core/guides/villagers/jobs.mjs';
import { findSellers, searchSpares, searchWants, wantInfo } from '../../../../../core/guides/villagers/search.mjs';
import { Picker, SearchField, usePicker } from '../kit/Picker.jsx';
import Slot from '../kit/Slot.jsx';
import SellerCard from './SellerCard.jsx';
import { ITEM_ICONS } from './icons.mjs';
import { ExperimentNote } from './parts.jsx';
import { perLanguage, t } from '../../../../../core/i18n/index.mjs';

const PRICES = perLanguage(() => t('Son los precios normales: suben si compras mucho lo mismo y bajan con descuentos.'));

/** Lo que conviene saber de algunas cosas, además de quién las vende. */
const HINTS = perLanguage(() => ({
  enchanted_book: t('El encantamiento sale al azar. Mientras no comercies con él, rompe y vuelve a poner el atril para que cambie.'),
  emerald: t('Lo más fácil de juntar para vender.'),
  maps: t('Esas estructuras ya las puedes buscar en tu mapa, sin comprarlas.'),
}));

export default function WantView({ state, change, goTo, version, world, onFind, onOpenGuide }) {
  const [query, setQuery] = useState('');
  const { want } = state;
  const picker = usePicker(want !== null);
  const found = searchWants(query, version);
  const sellers = want ? findSellers(want, version) : [];
  const info = want ? wantInfo(want) : null;
  // Con el experimento cambian el bibliotecario (libros) y el armero (armaduras).
  const experiment = ['enchanted_book', 'diamond_armor', 'diamond_helmet', 'diamond_chestplate', 'diamond_leggings', 'diamond_boots'].includes(want) ? sellers[0]?.job : null;

  function pick(id) {
    change({ want: id });
    picker.close();
  }

  return (
    <div className="guide-split">
      <Picker title={t('¿Qué buscas?')} picker={picker} chosen={info && { name: info.name, rows: ITEM_ICONS()[info.icon] }} change={t('Buscar otra cosa')}>
        <SearchField label={t('Escribe o elige')} value={query} onChange={setQuery} onEnter={() => query.trim() && found[0] && pick(found[0].id)} />
        {found.length > 0 ? (
          <div className="slot-grid">
            {found.map((w) => (
              <Slot key={w.id} rows={ITEM_ICONS()[w.icon]} label={w.name} selected={w.id === want} onClick={() => pick(w.id)} />
            ))}
          </div>
        ) : (
          <NothingSold query={query} version={version} have={state.have} goTo={goTo} />
        )}
      </Picker>

      <div className="guide-result">
        <h2 className="guide-subtitle" ref={picker.result} tabIndex={-1} aria-live="polite">
          {info ? (want === 'emerald' ? t('Para ganar esmeraldas') : t('Quién vende: {name}', { name: info.name })) : t('Quién lo vende')}
        </h2>
        {!info && <p className="muted">{t('Elige algo y aquí sale quién lo vende y qué bloque necesita.')}</p>}
        {info && sellers.length === 0 && <p className="muted">{t('En la {version} ningún aldeano lo vende.', { version })}</p>}
        {HINTS()[want] && sellers.length > 0 && (
          <p>
            {HINTS()[want]}
            {want === 'enchanted_book' && ` ${BOOKS_NEVER_SOLD()}`}
          </p>
        )}
        {want === 'emerald' && (
          <button type="button" className="btn btn-sm" onClick={() => goTo('have')}>
            {t('Tengo otra cosa de sobra')}
          </button>
        )}
        {want === 'enchanted_book' && (
          <button type="button" className="btn btn-sm" onClick={() => onOpenGuide('enchanting')}>
            {t('Ver qué encantamiento conviene')}
          </button>
        )}
        {sellers.map((s) => (
          <SellerCard key={s.job} seller={s} recipe={sellers.length < 3} easy={want === 'emerald'} goTo={goTo} />
        ))}
        {experiment && <ExperimentNote job={experiment} version={version} world={world} onFind={onFind} />}
        {sellers.length > 0 && <p className="villagers-note">{PRICES()}</p>}
      </div>
    </div>
  );
}

/** Nadie vende eso; quizá lo compran. */
function NothingSold({ query, version, have, goTo }) {
  const bought = searchSpares(query, version);
  return (
    <div className="villagers-empty">
      <p className="muted">{bought.length ? t('Eso no lo venden, pero te lo compran.') : t('Ningún aldeano vende eso.')}</p>
      {bought.length > 0 && (
        <button type="button" className="btn btn-sm" onClick={() => goTo('have', { have: [...new Set([...have, ...bought])] })}>
          {t('Ver a quién vendérselo')}
        </button>
      )}
    </div>
  );
}
