// La portada de la Guía: el buscador con situaciones para tocar, las guías del juego y los temas
// de la app en pestañas, donde cada cosa dice qué hace. El buscador también da los temas de
// adentro de las guías del juego ("fortuna", "veneno").

import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { featuresByTheme, gameGuideFeatures } from '../../../../core/guide/features.mjs';
import { useCapabilities } from '../../api/capabilities.js';
import Icon from '../../components/Icon.jsx';
import FeatureIcon, { FeaturePlate } from './FeatureIcon.jsx';
import { topicMeta } from '../guides/topics.mjs';
import PcOnly from './PcOnly.jsx';
import { searchGuide } from './feature-search.mjs';
import { SITUATIONS } from './situations.mjs';
import { guessInGuide } from './typo-guess.mjs';
import { t, tn } from '../../../../core/i18n/index.mjs';

const MAX_TOPICS = 6;
const NOTHING = { features: [], topics: [], cardsFirst: false, guess: null };

/** Qué se tocó, para volver a dejarlo a la vista (data-key). */
const featureKey = (id) => `feature:${id}`;
const topicKey = (topic) => `topic:${topic.guide}|${JSON.stringify(topic.params)}`;
const situationKey = (s) => `situation:${s.id}`;

function Rows({ features, onOpen }) {
  return (
    <ul className="fguide-rows">
      {features.map((f) => (
        <li key={f.id}>
          <button type="button" className="fguide-row" data-key={featureKey(f.id)} onClick={() => onOpen(f.id)}>
            <FeaturePlate feature={f} />
            <span className="fguide-row-text">
              <span className="strong">
                {f.title} <PcOnly feature={f} />
              </span>
              <span className="small muted">{f.summary}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function Topics({ topics, version, onOpen }) {
  return (
    <ul className="fguide-topics">
      {topics.map((topic) => (
        <li key={topicKey(topic)}>
          <button type="button" className="fguide-topic" data-key={topicKey(topic)} onClick={() => onOpen(topic)}>
            <FeatureIcon icon={`guide:${topic.guide}`} />
            <span className="fguide-row-text">
              <span className="strong">{topic.title}</span>
              <span className="small muted">{topicMeta(topic, version)}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function Section({ title, children }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="fguide-section">
      <h2 id={id} className="guide-subtitle">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Las guías del juego, en tarjetas. */
function GameGuides({ onOpen }) {
  return (
    <ul className="fguide-cards">
      {gameGuideFeatures().map((f) => (
        <li key={f.id}>
          <button type="button" className="fguide-card" data-key={featureKey(f.id)} onClick={() => onOpen(f.id)}>
            <FeaturePlate feature={f} />
            <span className="fguide-row-text">
              <span className="strong">{f.title}</span>
              <span className="small muted">{f.summary}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Los temas de la app: pestañas y, del elegido, sus secciones. */
function Themes({ theme, onTheme, onOpen }) {
  const themes = featuresByTheme();
  const shown = themes.find((x) => x.id === theme) ?? themes[0];
  return (
    <>
      <div className="fguide-tabs" role="group" aria-label={t('Temas')}>
        {themes.map((x) => (
          <button key={x.id} type="button" className="fguide-tab" data-plate={x.id} aria-pressed={x === shown} onClick={() => onTheme(x.id)}>
            {x.label}
          </button>
        ))}
      </div>
      {shown.sections.map((s) => (
        <div key={s.id} className="fguide-group">
          {s.label && <h3 className="fguide-group-title">{s.label}</h3>}
          <Rows features={s.features} onOpen={onOpen} />
        </div>
      ))}
    </>
  );
}

/**
 * @typedef {{ text: string, theme: string|null, last: string }} ListState
 *   theme: el id de THEMES que se veía. last: lo que se abrió; al volver queda a la vista
 *
 * @param {{
 *   world: import('../../../../core/api/contract.mjs').World|null,
 *   start: ListState|null,
 *   returnTo: { label: string, onReturn: () => void }|null,
 *   onOpen: (id: string, state: ListState, params?: object) => void,
 * }} props  start: cómo estaba al salir de ella
 */
export default function GuideList({ world, start, returnTo, onOpen }) {
  const [text, setText] = useState(start?.text ?? '');
  const [theme, setTheme] = useState(start?.theme ?? null);
  const open = (id) => onOpen(id, { text, theme, last: featureKey(id) });
  const openTopic = (topic) => onOpen(topic.guide, { text, theme, last: topicKey(topic) }, topic.params);
  const openSituation = (s) => onOpen(s.page, { text, theme, last: situationKey(s) }, s.params);
  const caps = useCapabilities();
  const rootRef = useRef(null);
  const searching = text.trim().length > 1;
  const gameVersion = world?.gameVersion;
  const { features, topics, cardsFirst, guess } = useMemo(() => {
    if (!searching) return NOTHING;
    const search = (words) => searchGuide(words, caps, MAX_TOPICS, gameVersion);
    const meant = guessInGuide(text, (words) => {
      const found = search(words);
      return found.features.length + found.topics.length > 0;
    });
    return { ...search(meant ?? text), guess: meant };
  }, [searching, text, caps, gameVersion]);
  const total = features.length + topics.length;
  const guessText = guess && t('Quizás buscabas «{query}»', { query: guess });

  /** Enter abre lo que sale primero. */
  function openFirst() {
    if (topics[0] && !cardsFirst) openTopic(topics[0]);
    else if (features[0]) open(features[0].id);
  }

  const topicResults = topics.length > 0 && (
    <Section key="topics" title={t('En las guías del juego')}>
      <Topics topics={topics} version={world?.gameVersion} onOpen={openTopic} />
    </Section>
  );
  const cardResults = features.length > 0 && (
    <Section key="cards" title={topics.length ? t('Qué puedes hacer') : t('Lo que encontramos')}>
      <Rows features={features} onOpen={open} />
    </Section>
  );

  // Al volver de una página, el foco regresa a lo que la abrió.
  useLayoutEffect(() => {
    const button = start?.last && [...rootRef.current.querySelectorAll('[data-key]')].find((b) => b.dataset.key === start.last);
    if (!button) return;
    button.scrollIntoView({ block: 'center' });
    button.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="screen" ref={rootRef}>
      <div className="page guide-page fguide">
        {returnTo && (
          <button type="button" className="guide-back" onClick={returnTo.onReturn}>
            <Icon name="back" />
            {returnTo.label}
          </button>
        )}
        <header className="fguide-top">
          <h1 className="page-title">{t('Guía')}</h1>
          <button type="button" className="btn fguide-keys" data-key="keys" onClick={() => onOpen('keyboard', { text, theme, last: 'keys' })}>
            <FeatureIcon icon="keycap" size={16} />
            {t('Teclado y gestos')}
          </button>
        </header>

        <div className="fguide-ask">
          <label className="fguide-search">
            <Icon name="search" size={20} art={32} />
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
          {!searching && (
            <ul className="fguide-situations" aria-label={t('Lo que te puede pasar')}>
              {SITUATIONS().map((s) => (
                <li key={s.id}>
                  <button type="button" className="fguide-situation" data-key={situationKey(s)} onClick={() => openSituation(s)}>
                    {s.label}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <p className="visually-hidden" role="status">
          {searching ? tn(total, '{n} resultado', '{n} resultados') : ''}
          {guess ? `. ${guessText}` : ''}
        </p>

        {guess && <p className="fguide-guess">{guessText}</p>}

        <div className="page-group fguide-body">
          {searching ? (
            <>
              {cardsFirst ? [cardResults, topicResults] : [topicResults, cardResults]}
              {total === 0 && (
                <Section title={t('Nada con esas palabras')}>
                  <p className="muted">{t('Prueba con otra palabra, como «portal», «copia» o «semilla», o borra la búsqueda para ver todo.')}</p>
                </Section>
              )}
            </>
          ) : (
            <>
              <Section title={t('Para jugar')}>
                <GameGuides onOpen={open} />
              </Section>
              <Section title={t('Cómo usar la app')}>
                <Themes theme={theme} onTheme={setTheme} onOpen={open} />
              </Section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
