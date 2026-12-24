// La lista de la Guía: buscador, categorías y un espacio por cada cosa, como un inventario. El
// buscador también da los temas de adentro de las guías del juego ("fortuna", "veneno").

import { useLayoutEffect, useRef, useState } from 'react';
import { FEATURES, featureAvailable, featuresByCategory } from '../../../../core/guide/features.mjs';
import { useCapabilities } from '../../api/capabilities.js';
import Icon from '../../components/Icon.jsx';
import FeatureIcon, { FeatureSlot } from './FeatureIcon.jsx';
import { searchGuide } from './feature-search.mjs';
import { perLanguage, t, tn } from '../../../../core/i18n/index.mjs';

const SECTIONS = perLanguage(() => featuresByCategory());
const MAX_TOPICS = 6;
const NOTHING = { features: [], topics: [], cardsFirst: false };
const APP_COUNT = perLanguage(() => FEATURES().filter((f) => f.category !== 'guides').length);

function Slots({ features, caps, onOpen }) {
  return (
    <ul className="slot-grid fguide-slots">
      {features.map((f) => (
        <li key={f.id}>
          <button type="button" className="slot-item" data-feature={f.id} title={f.summary} onClick={() => onOpen(f.id)}>
            <FeatureSlot icon={f.icon} />
            <span className="slot-label">{f.short}</span>
            {!featureAvailable(f, caps) && <span className="slot-note">{t('Solo en la PC')}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

const topicKey = (topic) => `${topic.guide}|${JSON.stringify(topic.params)}`;

function Topics({ topics, onOpen }) {
  return (
    <ul className="fguide-topics">
      {topics.map((topic) => (
        <li key={topicKey(topic)}>
          <button type="button" className="fguide-topic" data-topic={topicKey(topic)} onClick={() => onOpen(topic)}>
            <FeatureIcon icon={`guide:${topic.guide}`} />
            <span className="fguide-topic-text">
              <span className="strong">{topic.title}</span>
              <span className="small muted">{topic.meta}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function Results({ id, title, children }) {
  return (
    <section aria-labelledby={id} className="fguide-section">
      <h2 id={id} className="fguide-section-title">
        {title}
      </h2>
      {children}
    </section>
  );
}

/**
 * @param {{
 *   start: { text?: string, category?: string, lastOpened?: string, lastTopic?: string }|null,
 *   returnTo: { label: string, onReturn: () => void }|null,
 *   onOpen: (id: string, state: { text: string, category: string, lastOpened?: string, lastTopic?: string }, params?: object) => void,
 * }} props
 *   start: cómo estaba al salir de ella. category: 'all' o una de CATEGORIES. lastOpened: la
 *   ficha de la que se vuelve, y lastTopic, el tema; queda a la vista.
 */
export default function GuideList({ start, returnTo, onOpen }) {
  const [text, setText] = useState(start?.text ?? '');
  const [category, setCategory] = useState(start?.category ?? 'all');
  const open = (id) => onOpen(id, { text, category, lastOpened: id });
  const openTopic = (topic) => onOpen(topic.guide, { text, category, lastTopic: topicKey(topic) }, topic.params);
  const caps = useCapabilities();
  const rootRef = useRef(null);
  const searching = text.trim().length > 1;
  const { features, topics, cardsFirst } = searching ? searchGuide(text, caps, MAX_TOPICS) : NOTHING;
  const total = features.length + topics.length;
  const shown = category === 'all' ? SECTIONS() : SECTIONS().filter((s) => s.id === category);

  /** Enter abre lo que sale primero. */
  function openFirst() {
    if (topics[0] && !cardsFirst) openTopic(topics[0]);
    else if (features[0]) open(features[0].id);
  }

  const topicResults = topics.length > 0 && (
    <Results key="topics" id="guia-temas" title={t('En las guías del juego')}>
      <Topics topics={topics} onOpen={openTopic} />
    </Results>
  );
  const cardResults = features.length > 0 && (
    <Results key="cards" id="guia-resultados" title={topics.length ? t('Qué puedes hacer') : t('Lo que encontramos')}>
      <Slots features={features} caps={caps} onOpen={open} />
    </Results>
  );

  // Al volver de una ficha, el foco regresa a su espacio.
  useLayoutEffect(() => {
    const buttons = [...rootRef.current.querySelectorAll('[data-feature], [data-topic]')];
    const slot = buttons.find((b) => (start?.lastTopic ? b.dataset.topic === start.lastTopic : start?.lastOpened && b.dataset.feature === start.lastOpened));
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
            <h1 className="page-title">{t('Guía')}</h1>
            <p className="page-lead">{t('{APP_COUNT} cosas que hace la app, paso por paso, y guías para jugar.', { APP_COUNT: APP_COUNT() })}</p>
          </div>
          <button type="button" className="btn fguide-keys" data-feature="keyboard" onClick={() => open('keyboard')}>
            <FeatureSlot icon="keycap" size={16} className="fguide-bare" />
            {t('Teclado y gestos')}
          </button>
          <label className="fguide-search">
            <Icon name="search" />
            <span className="visually-hidden">{t('Buscar en la Guía')}</span>
            <input
              type="search"
              className="input"
              value={text}
              placeholder={t('¿Qué buscas? Portal, cofre, me morí…')}
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') openFirst();
                else if (e.key === 'Escape') setText('');
              }}
            />
          </label>
        </header>

        <p className="visually-hidden" role="status">
          {searching ? tn(total, '{n} resultado', '{n} resultados') : ''}
        </p>

        {searching ? (
          <>
            {cardsFirst ? [cardResults, topicResults] : [topicResults, cardResults]}
            {total === 0 && (
              <Results id="guia-nada" title={t('Nada con esas palabras')}>
                <p className="muted">{t('Prueba con otra palabra, como «portal», «copia» o «semilla», o borra la búsqueda para ver todo.')}</p>
              </Results>
            )}
          </>
        ) : (
          <>
            <div className="fguide-chips" role="group" aria-label={t('Categorías')}>
              {[{ id: 'all', label: t('Todo'), features: FEATURES() }, ...SECTIONS()].map((c) => (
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
