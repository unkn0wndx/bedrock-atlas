// El buscador de Inicio: funciones, situaciones ("me morí"), temas de las guías, tus marcadores y notas,
// estructuras y biomas cercanos, y coordenadas. Mientras hay algo escrito, los resultados toman el
// lugar del resto de la pantalla. Qué entiende está en home-search.mjs.

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { featureAvailable } from '../../../../core/guide/features.mjs';
import { atlas } from '../../api/atlas.js';
import { useCapabilities } from '../../api/capabilities.js';
import { useFindKey } from '../../components/find-key.js';
import Icon from '../../components/Icon.jsx';
import { StructureIcon } from '../../map/icons.jsx';
import { MarkerChip } from '../../map/MarkerBadge.jsx';
import { findIntent } from '../../map/map-intent.mjs';
import { notYetFound, resultTitle } from '../../map/map-search.mjs';
import { pasteListHandler } from '../../map/paste-list.mjs';
import { DIM_LABELS } from '../../map/structure-types.mjs';
import FeatureIcon from '../guide/FeatureIcon.jsx';
import { openFeature } from '../guide/open-feature.js';
import { topicMeta } from '../guides/topics.mjs';
import { guessHome, savedQuery, searchHome, splitSaved } from './home-search.mjs';
import { t, tn } from '../../../../core/i18n/index.mjs';

const SEARCH_DELAY_MS = 200;
const MAX_SAVED = 6;

const WAITING = { list: null, error: null };

/** Marcadores y notas del mundo que coinciden con lo que está escrito ahora (null: todavía no se sabe). */
function useSaved(world, text) {
  const [saved, setSaved] = useState(WAITING);
  const query = savedQuery(text);
  useEffect(() => {
    if (!world || query.length < 2) {
      setSaved({ query, list: [], error: null });
      return undefined;
    }
    let alive = true;
    const timer = setTimeout(() => {
      atlas.search
        .query(world.id, query)
        .then((list) => alive && setSaved({ query, list: (list ?? []).slice(0, MAX_SAVED), error: null }))
        .catch((err) => alive && setSaved({ query, list: [], error: String(err?.message ?? err) }));
    }, SEARCH_DELAY_MS);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [world?.id, query]);
  // Los de lo que se escribió antes no cuentan: Enter abriría uno de esos.
  return saved.query === query ? saved : WAITING;
}

function Row({ icon, title, meta, onPick, more }) {
  return (
    <li className="home-result">
      <button type="button" className="home-row" data-result onClick={onPick}>
        <span className="home-row-icon" aria-hidden="true">
          {icon}
        </span>
        <span className="home-row-text">
          <span className="strong">{title}</span>
          {meta && <span className="home-row-meta">{meta}</span>}
        </span>
        <Icon name="arrowRight" size={16} color="var(--muted)" />
      </button>
      {more}
    </li>
  );
}

function Group({ title, children }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="home-group">
      <h2 id={id} className="home-group-title">
        {title}
      </h2>
      <ul>{children}</ul>
    </section>
  );
}

/**
 * @param {{
 *   world: import('../../../../core/api/contract.mjs').World,
 *   phone: boolean,
 *   text: string, onText: (text: string) => void,
 *   dim: 'overworld'|'nether'|'end',  la que se ve al abrir el mapa
 *   onNavigate: (screen: string, to?: object) => void,
 * }} props
 */
export default function HomeSearch({ world, phone, text, dim, onText, onNavigate }) {
  const caps = useCapabilities();
  const inputRef = useRef(null);
  const enterFor = useRef(/** @type {string|null} */ (null));
  const boxRef = useRef(null);
  useFindKey(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  });
  const query = text.trim();
  const { list: saved, error } = useSaved(world, query);
  const written = useMemo(() => searchHome(query, { world, caps }), [query, world, caps]);
  const { named, rest } = splitSaved(saved ?? [], query, written);
  // Con un marcador tuyo que se llama así no hay error que corregir.
  const fixed = useMemo(() => guessHome(query, { world, caps }), [query, world, caps]);
  const guess = named.length ? null : fixed;
  const { coords, features, topics, nearest, nearestFirst } = useMemo(() => (guess ? searchHome(guess, { world, caps }) : written), [guess, written, world, caps]);
  // Tus marcadores también se buscan con la palabra corregida: «granha» encuentra tu granja.
  const { list: savedAlike } = useSaved(world, fixed ?? '');
  const alike = splitSaved(guess ? notYetFound(savedAlike ?? [], saved ?? []) : [], guess ?? '', { features, topics, nearestFirst });
  const ready = Boolean(saved && (!guess || savedAlike));
  const total = (coords ? 1 : 0) + features.length + topics.length + nearest.length + (saved?.length ?? 0) + alike.named.length + alike.rest.length;

  // Enter antes de que lleguen los marcadores: se abre el primero cuando ya están, no una función
  // que iba a quedar debajo.
  useEffect(() => {
    if (enterFor.current === null || !ready) return;
    if (enterFor.current === query) rows()[0]?.click();
    enterFor.current = null;
  });

  const toMap = (intent) => onNavigate('map', { intent });
  // Al regresar, lo escrito sigue ahí.
  const here = { screen: 'home', label: t('Inicio'), params: { text } };
  const readMore = (f) => onNavigate('guide', { page: f.id, returnTo: here });
  const pickFeature = (f) => {
    // Una guía del juego, la hoja de teclas y lo que aquí no existe se leen; lo demás, se hace.
    if (f.category === 'guides' || f.open.page || !featureAvailable(f, caps)) readMore(f);
    else openFeature(f, { world, onNavigate });
  };

  const rows = () => [...boxRef.current.querySelectorAll('[data-result]')];
  function onKeyDown(e) {
    if (e.key === 'Escape') {
      onText('');
      inputRef.current?.focus();
      return;
    }
    const list = rows();
    if (e.key === 'Enter' && e.target === inputRef.current) {
      e.preventDefault();
      if (ready || coords) list[0]?.click();
      else enterFor.current = query;
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const at = list.indexOf(document.activeElement);
    const next = at + (e.key === 'ArrowDown' ? 1 : -1);
    if (next < 0) inputRef.current?.focus();
    else list[Math.min(next, list.length - 1)]?.focus();
  }

  const savedRow = (r) => (
    <Row
      key={`${r.kind}-${r.markerId ?? r.type}-${r.dim}-${r.x}-${r.z}`}
      icon={r.kind === 'marker' ? <MarkerChip marker={r} size={32} /> : <StructureIcon type={r.type} size={32} />}
      title={resultTitle(r)}
      meta={`${DIM_LABELS()[r.dim] ?? r.dim}, X ${r.x}, Z ${r.z}${r.snippet ? `. ${r.snippet}` : ''}`}
      onPick={() => toMap({ type: 'pick', pick: r })}
    />
  );

  const guessText = guess && t('Quizás buscabas «{query}»', { query: guess });
  const namedGroup = (list) => list.length > 0 && <Group title={t('Tus marcadores')}>{list.map(savedRow)}</Group>;
  const restGroup = (list) => list.length > 0 && <Group title={t('Lo que anotaste en {name}', { name: world.name })}>{list.map(savedRow)}</Group>;
  const nearestGroup = nearest.length > 0 && (
    <Group title={t('Buscar lo más cercano en tu mapa')}>
      {nearest.map((n) => (
        <Row
          key={`${n.kind}-${n.id}-${n.want ?? ''}`}
          icon={n.kind === 'structure' ? <StructureIcon type={n.id} size={32} /> : <FeatureIcon icon="map" />}
          title={n.label}
          meta={`${n.kind === 'biome' ? t('Bioma') : t('Estructura')}, ${DIM_LABELS()[n.dim]}`}
          onPick={() => toMap(findIntent(n))}
        />
      ))}
    </Group>
  );

  return (
    <div className="home-search" ref={boxRef} onKeyDown={onKeyDown} role="search">
      <label className="home-search-field">
        <Icon name="search" size={20} art={32} />
        <span className="visually-hidden">{t('Busca una función, un marcador o unas coordenadas')}</span>
        <input
          ref={inputRef}
          type="search"
          className="input"
          value={text}
          placeholder={phone ? t('Me morí, hierro, 184 -96') : t('Escribe qué te pasó o qué buscas: me morí, hierro, 184 -96')}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="go"
          onPaste={pasteListHandler((list) => toMap({ type: 'paste-list', text: list }))}
          onChange={(e) => onText(e.target.value)}
        />
      </label>
      <p className="visually-hidden" role="status">
        {query && ready ? tn(total, '{n} resultado', '{n} resultados') : ''}
        {query && ready && guess ? `. ${guessText}` : ''}
      </p>
      {query && (
        <div className="home-results">
          {namedGroup(named)}
          {/* Lo que salió por parecido va después de lo que sí coincide. */}
          {guess && restGroup(rest)}
          {guess && <p className="home-guess">{guessText}</p>}
          {namedGroup(alike.named)}
          {nearestFirst && nearestGroup}
          {coords && (
            <Group title={t('Coordenadas')}>
              <Row icon={<FeatureIcon icon="pin" />} title={t('Ir a X {x}, Z {z}', { x: coords.x, z: coords.z })} meta={t('En el mapa de {name}, {dimension}', { name: world.name, dimension: DIM_LABELS()[dim] })} onPick={() => toMap({ type: 'pick', pick: { kind: 'coords', ...coords } })} />
            </Group>
          )}
          {topics.length > 0 && (
            <Group title={t('En las guías del juego')}>
              {topics.map((entry) => (
                <Row
                  key={`${entry.guide}-${JSON.stringify(entry.params)}`}
                  icon={<FeatureIcon icon={`guide:${entry.guide}`} />}
                  title={entry.title}
                  meta={topicMeta(entry, world?.gameVersion)}
                  onPick={() => onNavigate('guide', { page: entry.guide, params: { ...entry.params }, returnTo: here })}
                />
              ))}
            </Group>
          )}
          {features.length > 0 && (
            <Group title={t('Qué puedes hacer')}>
              {features.map((f) => (
                <Row
                  key={f.id}
                  icon={<FeatureIcon icon={f.icon} />}
                  title={f.title}
                  meta={
                    featureAvailable(f, caps)
                      ? f.summary
                      : f.requires === 'sync'
                        ? t('Solo en PC y Android. {summary}', { summary: f.summary })
                        : t('Solo en la PC. {summary}', { summary: f.summary })
                  }
                  onPick={() => pickFeature(f)}
                  more={
                    f.steps.length > 0 && featureAvailable(f, caps) ? (
                      <button type="button" className="btn-link home-how" aria-label={t('Cómo se usa: {title}', { title: f.title })} onClick={() => readMore(f)}>
                        {t('Cómo se usa')}
                      </button>
                    ) : null
                  }
                />
              ))}
            </Group>
          )}
          {restGroup(guess ? alike.rest : rest)}
          {!nearestFirst && nearestGroup}
          {error && <p className="home-empty">{t('No se pudo buscar en tus marcadores y notas: {error}', { error })}</p>}
          {!error && saved && !total && (
            <p className="home-empty">{t('Nada con «{query}». Prueba con otra palabra: algo que te pasó, el nombre de un marcador, una estructura o unas coordenadas.', { query })}</p>
          )}
        </div>
      )}
    </div>
  );
}
