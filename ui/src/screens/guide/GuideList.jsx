// La lista de la Guía: buscador, categorías y un espacio por cada cosa, como un inventario.

import { useLayoutEffect, useRef, useState } from 'react';
import { FEATURES, featureAvailable, featuresByCategory } from '../../../../core/guide/features.mjs';
import { useCapabilities } from '../../api/capabilities.js';
import Icon from '../../components/Icon.jsx';
import { FeatureSlot } from './FeatureIcon.jsx';
import { searchFeatures } from './feature-search.mjs';

const SECTIONS = featuresByCategory();
const APP_COUNT = FEATURES.filter((f) => f.category !== 'guides').length;

function Slots({ features, caps, onOpen }) {
  return (
    <ul className="slot-grid fguide-slots">
      {features.map((f) => (
        <li key={f.id}>
          <button type="button" className="slot-item" data-feature={f.id} title={f.summary} onClick={() => onOpen(f.id)}>
            <FeatureSlot icon={f.icon} />
            <span className="slot-label">{f.short}</span>
            {!featureAvailable(f, caps) && <span className="slot-note">Solo en la PC</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * @param {{
 *   start: { text?: string, category?: string, lastOpened?: string }|null,
 *   returnTo: { label: string, onReturn: () => void }|null,
 *   onOpen: (id: string, state: { text: string, category: string }) => void,
 * }} props
 *   start: cómo estaba al salir de ella. category: 'all' o una de CATEGORIES. lastOpened: la
 *   ficha de la que se vuelve; queda a la vista.
 */
export default function GuideList({ start, returnTo, onOpen }) {
  const [text, setText] = useState(start?.text ?? '');
  const [category, setCategory] = useState(start?.category ?? 'all');
  const lastOpened = start?.lastOpened ?? null;
  const open = (id) => onOpen(id, { text, category });
  const caps = useCapabilities();
  const rootRef = useRef(null);
  const searching = text.trim().length > 1;
  const found = searching ? searchFeatures(text, FEATURES, caps) : [];
  const shown = category === 'all' ? SECTIONS : SECTIONS.filter((s) => s.id === category);

  // Al volver de una ficha, el foco regresa a su espacio.
  useLayoutEffect(() => {
    const slot = lastOpened && rootRef.current?.querySelector(`[data-feature="${lastOpened}"]`);
    if (!slot) return;
    slot.scrollIntoView({ block: 'center' });
    slot.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="screen" ref={rootRef}>
      <div className="page guide-page">
        {returnTo && (
          <button type="button" className="guide-back" onClick={returnTo.onReturn}>
            <Icon name="back" />
            {returnTo.label}
          </button>
        )}
        <header className="fguide-top">
          <div className="fguide-top-text">
            <h1 className="page-title">Guía</h1>
            <p className="page-lead">{APP_COUNT} cosas que hace la app, paso por paso, y guías para jugar.</p>
          </div>
          <button type="button" className="btn fguide-keys" data-feature="keyboard" onClick={() => open('keyboard')}>
            <FeatureSlot icon="keycap" size={16} className="fguide-bare" />
            Teclado y gestos
          </button>
          <label className="fguide-search">
            <Icon name="search" />
            <span className="visually-hidden">Buscar en la Guía</span>
            <input
              type="search"
              className="input"
              value={text}
              placeholder="¿Qué buscas? Portal, cofre, me morí…"
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && found[0]) open(found[0].id);
                else if (e.key === 'Escape') setText('');
              }}
            />
          </label>
        </header>

        <p className="visually-hidden" role="status">
          {searching ? `${found.length} ${found.length === 1 ? 'resultado' : 'resultados'}` : ''}
        </p>

        {searching ? (
          <section aria-labelledby="guia-resultados" className="fguide-section">
            <h2 id="guia-resultados" className="fguide-section-title">
              {found.length ? 'Lo que encontramos' : 'Nada con esas palabras'}
            </h2>
            {found.length ? (
              <Slots features={found} caps={caps} onOpen={open} />
            ) : (
              <p className="muted">Prueba con otra palabra, como «portal», «copia» o «semilla», o borra la búsqueda para ver todo.</p>
            )}
          </section>
        ) : (
          <>
            <div className="fguide-chips" role="group" aria-label="Categorías">
              {[{ id: 'all', label: 'Todo', features: FEATURES }, ...SECTIONS].map((c) => (
                <button key={c.id} type="button" className="fguide-chip" aria-pressed={category === c.id} onClick={() => setCategory(c.id)}>
                  {c.label} <span className="fguide-chip-count">{c.features.length}</span>
                </button>
              ))}
            </div>
            {shown.map((s) => (
              <section key={s.id} aria-labelledby={`guia-${s.id}`} className="fguide-section">
                <h2 id={`guia-${s.id}`} className="fguide-section-title">
                  {s.label}
                </h2>
                <Slots features={s.features} caps={caps} onOpen={open} />
              </section>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
