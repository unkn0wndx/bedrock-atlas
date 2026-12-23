// "¿Qué buscas?": quién lo vende, desde qué nivel, cuánto cuesta y qué bloque necesita.

import { useState } from 'react';
import { BOOKS_NEVER_SOLD } from '../../../../../core/guides/villagers/jobs.mjs';
import { findSellers, searchSpares, searchWants, wantInfo } from '../../../../../core/guides/villagers/search.mjs';
import Slot from '../kit/Slot.jsx';
import SellerCard from './SellerCard.jsx';
import { ITEM_ICONS } from './icons.mjs';
import { ExperimentNote, Picker, SearchField, usePicker } from './parts.jsx';

const PRICES = 'Son los precios normales: suben si compras mucho lo mismo y bajan con descuentos.';

/** Lo que conviene saber de algunas cosas, además de quién las vende. */
const HINTS = {
  enchanted_book: `El encantamiento sale al azar. Mientras no comercies con él, rompe y vuelve a poner el atril para que cambie. ${BOOKS_NEVER_SOLD}`,
  emerald: 'Lo más fácil de juntar para vender.',
  maps: 'Esas estructuras ya las puedes buscar en tu mapa, sin comprarlas.',
};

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
    <div className="villagers-split">
      <Picker title="¿Qué buscas?" picker={picker} chosen={info && { name: info.name, rows: ITEM_ICONS[info.icon] }} change="Buscar otra cosa">
        <SearchField label="Escribe o elige" value={query} onChange={setQuery} onEnter={() => query.trim() && found[0] && pick(found[0].id)} />
        {found.length > 0 ? (
          <div className="slot-grid">
            {found.map((w) => (
              <Slot key={w.id} rows={ITEM_ICONS[w.icon]} label={w.name} selected={w.id === want} onClick={() => pick(w.id)} />
            ))}
          </div>
        ) : (
          <NothingSold query={query} version={version} goTo={goTo} />
        )}
      </Picker>

      <div className="villagers-result">
        <h2 className="guide-subtitle" ref={picker.result} tabIndex={-1} aria-live="polite">
          {info ? (want === 'emerald' ? 'Para ganar esmeraldas' : `Quién vende: ${info.name}`) : 'Quién lo vende'}
        </h2>
        {!info && <p className="muted">Elige algo y aquí sale quién lo vende y qué bloque necesita.</p>}
        {info && sellers.length === 0 && <p className="muted">En la {version} ningún aldeano lo vende.</p>}
        {HINTS[want] && sellers.length > 0 && <p>{HINTS[want]}</p>}
        {want === 'emerald' && (
          <button type="button" className="btn btn-sm" onClick={() => goTo('have')}>
            Tengo otra cosa de sobra
          </button>
        )}
        {want === 'enchanted_book' && (
          <button type="button" className="btn btn-sm" onClick={() => onOpenGuide('enchanting')}>
            Ver qué encantamiento conviene
          </button>
        )}
        {sellers.map((s) => (
          <SellerCard key={s.job} seller={s} recipe={sellers.length < 3} easy={want === 'emerald'} goTo={goTo} />
        ))}
        {experiment && <ExperimentNote job={experiment} version={version} world={world} onFind={onFind} />}
        {sellers.length > 0 && <p className="villagers-note">{PRICES}</p>}
      </div>
    </div>
  );
}

/** Nadie vende eso; quizá lo compran. */
function NothingSold({ query, version, goTo }) {
  const bought = searchSpares(query, version);
  return (
    <div className="villagers-empty">
      <p className="muted">{bought.length ? 'Eso no lo venden, pero te lo compran.' : 'Ningún aldeano vende eso.'}</p>
      {bought.length > 0 && (
        <button type="button" className="btn btn-sm" onClick={() => goTo('have', { have: bought })}>
          Ver a quién vendérselo
        </button>
      )}
    </div>
  );
}
