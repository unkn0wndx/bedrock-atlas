// Búsqueda del mapa: coordenadas ("184 -96"), marcadores y notas (la base de datos) y tipos
// de estructura ("naufragio": las que ya se ven, de la más cercana al centro a la más lejana).
// Qué entiende está en ui/src/map/map-search.mjs; aquí se dibuja y se maneja con el teclado.
// También ofrece buscar lo más cercano de un tipo o un bioma, abrir una herramienta por su
// nombre (map-finds.mjs) y lo que dicen las guías (guide-finds.mjs). Ctrl+F lleva aquí.

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { atlas } from '../../api/atlas.js';
import { useCapabilities } from '../../api/capabilities.js';
import { useBackHandler } from '../../components/back-button.js';
import { useFindKey } from '../../components/find-key.js';
import { usePhoneLayout } from '../../components/phone.js';
import { Icon, StructureIcon } from '../../map/icons.jsx';
import { MarkerChip } from '../../map/MarkerBadge.jsx';
import { markerKindText } from '../../map/detail-text.mjs';
import { findBiomes, findCommands, findInside } from '../../map/map-finds.mjs';
import { findIntent } from '../../map/map-intent.mjs';
import { pasteListHandler } from '../../map/paste-list.mjs';
import { notYetFound, parseCoords, resultTitle, typeSections, withoutListed } from '../../map/map-search.mjs';
import { DIM_LABELS, statusLabel } from '../../map/structure-types.mjs';
import FeatureIcon from '../guide/FeatureIcon.jsx';
import { guessAnywhere } from '../guide/typo-guess.mjs';
import { topicMeta } from '../guides/topics.mjs';
import { findInGuide } from './guide-finds.mjs';
import { isTouch } from './is-touch.js';
import { axis } from './ItemButton.jsx';
import { rescueFocus } from './rescue-focus.js';
import { aroundMatch, nameScore, orderResults } from './search-order.mjs';
import { formatNumber, perLanguage, t, tn } from '../../../../core/i18n/index.mjs';

/** Dónde queda lo que se escribe como coordenadas. */
const HERE = perLanguage(() => ({
  overworld: t('En la superficie, la dimensión que estás viendo'),
  nether: t('En el Nether, la dimensión que estás viendo'),
  end: t('En el End, la dimensión que estás viendo'),
}));

/** El botón para buscar un tipo de otra dimensión. */
const FIND_IN = perLanguage(() => ({ overworld: t('Buscar en la superficie'), nether: t('Buscar en el Nether'), end: t('Buscar en el End') }));

const SEARCH_DELAY_MS = 250;
/** Lo que se recorre con las flechas. */
const CHOICES = '.map-search-result, .map-search-action';

function Result({ icon, title, meta, note, onClick }) {
  return (
    <button type="button" className="map-search-result" onClick={onClick}>
      {icon}
      <span className="map-search-text">
        <span className="map-search-title">{title}</span>
        {meta && <span className="map-search-meta">{meta}</span>}
        {note && <span className="map-search-snippet">{note}</span>}
      </span>
    </button>
  );
}

const TypeIcon = ({ type }) => (
  <span className="map-search-icon" aria-hidden="true">
    <StructureIcon type={type} size={28} />
  </span>
);

const GuideIcon = ({ icon }) => (
  <span className="map-search-icon" aria-hidden="true">
    <FeatureIcon icon={icon} />
  </span>
);

const NOTHING = { sections: [], places: [], commands: [], guide: { topics: [], features: [] } };

/**
 * Lo que se encuentra sin ir a la base de datos: estructuras a la vista, lo que se busca con "Lo más
 * cercano" (por lo que hay adentro, "elytra", y los biomas), herramientas y la Guía.
 * @param {string} text
 * @param {{ scope: object, dim: string, genVersion: string, gameVersion: string|null, caps: object, hasSaved: boolean, byWords: boolean }} ctx
 *   hasSaved: hay marcadores o notas con ese texto. byWords: si no hay nada más, las herramientas también se
 *   buscan por otras palabras
 */
function lookUp(text, { scope, dim, genVersion, gameVersion, caps, hasSaved, byWords }) {
  const sections = typeSections(text, scope);
  const places = [...findInside(text, genVersion), ...findBiomes(text, { dim, genVersion })];
  const byName = findCommands(text);
  const placesFound = hasSaved || sections.length > 0 || places.length > 0;
  const guide = findInGuide(text, { caps, gameVersion, commands: byName, placesFound: placesFound || byName.length > 0 });
  const nothing = !placesFound && !byName.length && !guide.topics.length && !guide.features.length;
  return { sections, places, guide, commands: byWords && nothing ? findCommands(text, { byWords: true }) : byName };
}

const isEmpty = ({ sections, places, commands, guide }) => !sections.length && !places.length && !commands.length && !guide.topics.length && !guide.features.length;

/** `fromMe`: se mide desde "Tú"; si no, desde el centro del mapa. */
const distanceText = (n, fromMe) =>
  fromMe ? tn(n, 'a {n} bloque de ti', 'a {n} bloques de ti', { n: formatNumber(n) }) : tn(n, 'a {n} bloque del centro', 'a {n} bloques del centro', { n: formatNumber(n) });

function TypeSection({ section, fromMe, onPick, onShowType, onDo }) {
  const { type, dim, label, state, results, note, action } = section;
  return (
    <section className="map-search-section" aria-label={label}>
      <h3>{label}</h3>
      {results.length > 0 && (
        <ul>
          {results.map((r) => (
            <li key={r.item.key}>
              <Result
                icon={<TypeIcon type={type} />}
                title={`${axis('X', r.item.x)} · ${axis('Z', r.item.z)}`}
                meta={`${r.item.orphan ? t('Huérfana') : statusLabel(r.item.status)} · ${distanceText(r.distance, fromMe)}`}
                onClick={() => onPick(r)}
              />
            </li>
          ))}
        </ul>
      )}
      {note && (
        <p className="map-search-note">
          {results.length === 0 && <TypeIcon type={type} />}
          <span>{note}</span>
          {action === 'show-type' && (
            <button type="button" className="map-btn-secondary map-search-action" onClick={() => onShowType(type)}>
              {t('Mostrar')}
            </button>
          )}
          {action === 'find' && (
            <button type="button" className="map-btn-secondary map-search-action" onClick={() => onDo(findIntent({ kind: 'structure', id: type, dim }))}>
              {state === 'elsewhere' ? FIND_IN()[dim] : t('Buscar lo más cercano')}
            </button>
          )}
        </p>
      )}
    </section>
  );
}

/** Un marcador o la nota de una estructura. `note`: lo que coincidió, en su propio renglón. */
function SavedResult({ result: r, note = null, onPick }) {
  const place = [r.area && markerKindText(r), DIM_LABELS()[r.dim] ?? r.dim, axis('X', r.x), axis('Z', r.z)].filter(Boolean).join(' · ');
  return (
    <Result
      icon={r.kind === 'marker' ? <MarkerChip marker={r} size={28} /> : <TypeIcon type={r.type} />}
      title={resultTitle(r)}
      meta={note || !r.snippet ? place : `${place} · ${r.snippet}`}
      note={note}
      onClick={() => onPick(r)}
    />
  );
}

const savedKey = (r, i) => `${r.kind}-${r.markerId ?? r.type}-${r.x}-${r.z}-${i}`;

/**
 * @param {{
 *   worldId: string,
 *   dim: 'overworld'|'nether'|'end',
 *   scope: Parameters<typeof typeSections>[1] & { fromMe: boolean },
 *   onPick: (result: object) => void,
 *   onShowType: (type: string) => void,
 *   onDo: (intent: import('../../map/map-intent.mjs').MapIntent) => void,
 *   onPasteList: (text: string) => void,
 *   genVersion: string,
 *   gameVersion: string|null,
 *   onGuide: (to: { page: string, params?: object }) => void,
 *   onFeature: (feature: import('../../../../core/guide/features.mjs').Feature) => void,
 *   ask?: { text: string, key: number }|null,
 * }} props
 *   scope: lo que hay en el mapa (typeSections); `fromMe` si `center` es "Tú". onPick recibe uno de los
 *   resultados que describe map-search.mjs. onShowType: muestra en el mapa un tipo oculto. onDo: lo que hay
 *   que abrir (una herramienta, buscar lo más cercano). onPasteList: se pegó una lista de lugares. onGuide: abre un tema de
 *   las guías. onFeature: abre lo que explica una ficha. ask: otra pantalla pidió buscar: con `key` nueva, pone ese texto y deja el campo listo para escribir.
 */
export default function MapSearch({ worldId, genVersion, gameVersion, dim, scope, onPick, onShowType, onDo, onPasteList, onGuide, onFeature, ask = null }) {
  const id = useId();
  const [text, setText] = useState('');
  /** Marcadores y notas que encontró la base de datos, y con qué texto (null: todavía no se busca). */
  const [found, setFound] = useState(null);
  const [open, setOpen] = useState(false);
  const seqRef = useRef(0);
  /** Enter antes de que llegue la respuesta: con qué texto. Al llegar, se abre el primero. */
  const enterRef = useRef(null);
  const boxRef = useRef(null);
  const inputRef = useRef(null);
  const quietFocusRef = useRef(false);
  const phone = usePhoneLayout();
  const caps = useCapabilities();

  useFindKey(() => {
    setOpen(true);
    inputRef.current?.focus();
    inputRef.current?.select();
  });

  const askKey = ask?.key;
  useEffect(() => {
    if (!askKey) return;
    setText(ask.text);
    setOpen(true);
    inputRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [askKey]);

  const query = text.trim();
  const coords = parseCoords(query);
  // Un error de dedo («aldeaa»): se busca lo que seguramente se quiso escribir.
  const fixed = useMemo(
    () => (query.length < 2 || parseCoords(query) ? null : guessAnywhere(query, (words) => !isEmpty(lookUp(words, { scope, dim, genVersion, gameVersion, caps, hasSaved: false, byWords: true })))),
    // Sin `scope`, que cambia al mover el mapa: solo se quiere saber si con eso sale algo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [query, dim, genVersion, gameVersion, caps, scope.types.length],
  );
  useEffect(() => {
    const seq = ++seqRef.current;
    enterRef.current = null;
    if (query.length < 2) {
      setFound(null);
      return undefined;
    }
    const timer = setTimeout(async () => {
      let list = [];
      let alike = [];
      let failure = null;
      try {
        list = (await atlas.search.query(worldId, query)) ?? [];
        // Tus marcadores también, con la palabra corregida: «granha» encuentra tu granja.
        if (fixed) alike = notYetFound((await atlas.search.query(worldId, fixed)) ?? [], list);
      } catch (err) {
        failure = String(err?.message ?? err);
      }
      if (seq === seqRef.current) setFound({ worldId, query, list, alike, error: failure });
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [query, worldId, fixed]);

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => {
      if (!boxRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDoc);
    return () => document.removeEventListener('pointerdown', onDoc);
  }, [open]);

  const error = found?.error ?? null;
  const searching = open && !coords;
  // Si un marcador tuyo se llama así, no hay error que corregir.
  const guess = !searching || found?.list.some((r) => nameScore(found.query, resultTitle(r)) > 0) ? null : fixed;
  const { sections, places, commands, guide } = searching ? lookUp(guess ?? query, { scope, dim, genVersion, gameVersion, caps, hasSaved: !guess && Boolean(found?.list.length), byWords: found !== null }) : NOTHING;
  const saved = found ? withoutListed(found.list, sections) : [];
  // Mientras llega lo nuevo se ven los resultados de antes, ordenados con lo que los encontró. Lo que salió por
  // parecido va después de lo que anotaste, que sí coincide.
  const exact = orderResults(found?.query ?? query, saved, guess ? [] : sections);
  const savedAlike = guess ? withoutListed(found?.alike ?? [], sections) : [];
  const alike = guess ? orderResults(guess, savedAlike, sections) : null;
  const { blocks } = alike ?? exact;
  const firstFound = exact.first ?? alike?.first ?? null;
  const total = (coords ? 1 : 0) + saved.length + savedAlike.length + sections.reduce((sum, s) => sum + s.results.length, 0) + places.length + commands.length + guide.topics.length + guide.features.length;
  const showList = open && query.length >= 2 && (found !== null || Boolean(coords) || sections.length > 0 || places.length > 0 || commands.length > 0 || guide.topics.length > 0 || guide.features.length > 0);
  useBackHandler(showList, () => setOpen(false));

  /** Cierra la lista y hace lo que se eligió. */
  function finish(job) {
    setOpen(false);
    // Con el dedo se quita el teclado para ver el mapa, y el foco pasa al panel; si no, se
    // queda en el campo.
    if (isTouch()) {
      inputRef.current?.blur();
      setTimeout(rescueFocus, 60);
    } else if (document.activeElement !== inputRef.current) {
      quietFocusRef.current = true;
      inputRef.current?.focus();
    }
    job();
  }
  const pick = (r) => finish(() => onPick(r));
  const doIt = (intent) => finish(() => onDo(intent));
  const openTopic = (entry) => finish(() => onGuide({ page: entry.guide, params: { ...entry.params } }));
  const openCard = (feature) => finish(() => onFeature(feature));

  // Enter abre lo primero, pero solo de lo que ya se buscó con este texto: si no, espera.
  const upToDate = found?.query === query && found.worldId === worldId;
  function openFirst() {
    if (coords) pick({ kind: 'coords', ...coords });
    else if (!upToDate) enterRef.current = query;
    else if (firstFound) pick(firstFound);
    else if (!sections.length && (places[0] ?? commands[0])) doIt((places[0] ?? commands[0]).intent);
    else if (!sections.length && guide.topics.length) openTopic(guide.topics[0]);
    else if (!sections.length && guide.features.length) openCard(guide.features[0]);
  }
  useEffect(() => {
    if (!upToDate || enterRef.current !== query) return;
    enterRef.current = null;
    if (open) openFirst();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [upToDate]);

  const choices = () => [...boxRef.current.querySelectorAll(CHOICES)];

  function onKeyDown(e) {
    if (e.key === 'Escape') {
      setOpen(false);
    } else if (e.key === 'Enter' && query.length >= 2) {
      e.preventDefault();
      if (open) openFirst();
      else setOpen(true);
    } else if (e.key === 'ArrowDown') {
      const list = choices();
      if (!list.length) return;
      e.preventDefault();
      list[0].focus();
    }
  }

  function onListKeyDown(e) {
    const list = choices();
    const i = list.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' && i < list.length - 1) {
      e.preventDefault();
      list[i + 1].focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (i > 0) list[i - 1].focus();
      else inputRef.current?.focus();
    } else if (e.key === 'Escape') {
      setOpen(false);
      quietFocusRef.current = true;
      inputRef.current?.focus();
    }
  }

  // Al salir con Tab, la lista se cierra: si no, tapa lo que sigue.
  function onBlur(e) {
    if (e.relatedTarget && !boxRef.current?.contains(e.relatedTarget)) setOpen(false);
  }

  const guessText = guess && t('Quizás buscabas «{query}»', { query: guess });
  const fromNotes = (notes, words) =>
    notes.length > 0 && (
      <section className="map-search-section" aria-label={t('En tus notas')}>
        <h3>{t('En tus notas')}</h3>
        <ul>
          {notes.map((r, i) => (
            <li key={savedKey(r, i)}>
              <SavedResult result={r} note={aroundMatch(r.snippet, words)} onPick={pick} />
            </li>
          ))}
        </ul>
      </section>
    );

  return (
    <div className="map-search" ref={boxRef} onBlur={onBlur}>
      <label htmlFor={`${id}-q`} className="map-sr-only">
        {t('Buscar marcadores, estructuras o coordenadas')}
      </label>
      <input
        ref={inputRef}
        id={`${id}-q`}
        type="search"
        placeholder={phone ? t('Buscar') : t('Marcador, estructura o X Z')}
        title={phone ? undefined : t('Buscar (Ctrl+F)')}
        aria-keyshortcuts={phone ? undefined : 'Control+F'}
        value={text}
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="search"
        aria-controls={showList ? `${id}-list` : undefined}
        aria-expanded={showList}
        onPaste={pasteListHandler(onPasteList)}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
        }}
        onFocus={() => {
          if (!quietFocusRef.current) setOpen(true);
          quietFocusRef.current = false;
        }}
        onKeyDown={onKeyDown}
      />
      <span className="map-sr-only" aria-live="polite">
        {!showList ? '' : error && !total ? t('No se pudo buscar') : tn(total, '{n} resultado', '{n} resultados')}
        {showList && guess ? `. ${guessText}` : ''}
      </span>
      {showList && (
        <div className="map-search-popup" id={`${id}-list`} onKeyDown={onListKeyDown}>
          {coords && (
            <Result
              icon={
                <span className="map-search-icon" aria-hidden="true">
                  <Icon name="target" size={18} />
                </span>
              }
              title={t('Ir a {coords}', { coords: `${axis('X', coords.x)} · ${axis('Z', coords.z)}` })}
              meta={HERE()[dim]}
              onClick={() => pick({ kind: 'coords', ...coords })}
            />
          )}
          {error && <p className="map-search-empty">{t('No se pudieron buscar tus marcadores y notas: {error}', { error })}</p>}
          {guess && fromNotes(exact.notes, found?.query)}
          {guess && (
            <p className="map-search-empty" style={{ color: 'var(--text)' }}>
              <strong>{guessText}</strong>
            </p>
          )}
          {blocks.map((b) =>
            b.kind === 'type' ? (
              <TypeSection key={b.section.type} section={b.section} fromMe={scope.fromMe} onPick={pick} onShowType={onShowType} onDo={doIt} />
            ) : (
              <ul key={savedKey(b.results[0], 0)} aria-label={t('Tus marcadores y notas')}>
                {b.results.map((r, i) => (
                  <li key={savedKey(r, i)}>
                    <SavedResult result={r} onPick={pick} />
                  </li>
                ))}
              </ul>
            ),
          )}
          {guess ? fromNotes(alike.notes, guess) : fromNotes(exact.notes, found?.query)}
          {(places.length > 0 || commands.length > 0) && (
            <ul aria-label={t('También puedes')}>
              {places.map((b) => (
                <li key={`${b.id}|${b.want ?? ''}`}>
                  <Result
                    icon={
                      <span className="map-search-icon" aria-hidden="true">
                        <Icon name="search" />
                      </span>
                    }
                    title={t('Buscar lo más cercano: {place}', { place: b.label })}
                    meta={DIM_LABELS()[b.dim]}
                    onClick={() => doIt(b.intent)}
                  />
                </li>
              ))}
              {commands.map((c) => (
                <li key={c.id}>
                  <Result
                    icon={
                      <span className="map-search-icon" aria-hidden="true">
                        <Icon name={c.icon} />
                      </span>
                    }
                    title={c.label}
                    onClick={() => doIt(c.intent)}
                  />
                </li>
              ))}
            </ul>
          )}
          {guide.topics.length > 0 && (
            <section className="map-search-section" aria-label={t('En las guías del juego')}>
              <h3>{t('En las guías del juego')}</h3>
              <ul>
                {guide.topics.map((entry) => (
                  <li key={`${entry.guide}-${JSON.stringify(entry.params)}`}>
                    <Result icon={<GuideIcon icon={`guide:${entry.guide}`} />} title={entry.title} meta={topicMeta(entry, gameVersion)} onClick={() => openTopic(entry)} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          {guide.features.length > 0 && (
            <section className="map-search-section" aria-label={t('Qué puedes hacer')}>
              <h3>{t('Qué puedes hacer')}</h3>
              <ul>
                {guide.features.map((f) => (
                  <li key={f.id}>
                    <Result icon={<GuideIcon icon={f.icon} />} title={f.title} note={f.summary} onClick={() => openCard(f)} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          {!error && !total && !sections.length && (
            <p className="map-search-empty">{t('Nada con “{query}”. Prueba con el nombre de un marcador, algo de tus notas, un tipo de estructura o unas coordenadas.', { query })}</p>
          )}
        </div>
      )}
    </div>
  );
}
