// Búsqueda del mapa: coordenadas ("184 -96"), marcadores y notas (la base de datos) y tipos
// de estructura ("naufragio": las que ya se ven, de la más cercana al centro a la más lejana).
// Qué entiende está en ui/src/map/map-search.mjs; aquí se dibuja y se maneja con el teclado.
// También ofrece buscar lo más cercano de un tipo o un bioma, abrir una herramienta por su
// nombre (map-finds.mjs) y lo que dicen las guías (guide-finds.mjs). Ctrl+F lleva aquí.

import { useEffect, useId, useRef, useState } from 'react';
import { atlas } from '../../api/atlas.js';
import { useCapabilities } from '../../api/capabilities.js';
import { useBackHandler } from '../../components/back-button.js';
import { useFindKey } from '../../components/find-key.js';
import { usePhoneLayout } from '../../components/phone.js';
import { Icon, StructureIcon } from '../../map/icons.jsx';
import { MarkerChip } from '../../map/MarkerBadge.jsx';
import { findBiomes, findCommands, findInside } from '../../map/map-finds.mjs';
import { findIntent } from '../../map/map-intent.mjs';
import { pasteListHandler } from '../../map/paste-list.mjs';
import { parseCoords, resultTitle, typeSections, withoutListed } from '../../map/map-search.mjs';
import { DIM_LABELS, statusLabel } from '../../map/structure-types.mjs';
import FeatureIcon from '../guide/FeatureIcon.jsx';
import { topicMeta } from '../guides/topics.mjs';
import { findInGuide } from './guide-finds.mjs';
import { isTouch } from './is-touch.js';
import { axis } from './ItemButton.jsx';
import { rescueFocus } from './rescue-focus.js';
import { aroundMatch, orderResults } from './search-order.mjs';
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

const NO_GUIDE = { topics: [], features: [] };

function TypeSection({ section, onPick, onShowType, onDo }) {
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
                meta={`${r.item.orphan ? t('Huérfana') : statusLabel(r.item.status)} · ${tn(r.distance, 'a {n} bloque del centro', 'a {n} bloques del centro', { n: formatNumber(r.distance) })}`}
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
  const place = `${DIM_LABELS()[r.dim] ?? r.dim} · ${axis('X', r.x)} · ${axis('Z', r.z)}`;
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
 *   scope: Parameters<typeof typeSections>[1],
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
 *   scope: lo que hay en el mapa (typeSections). onPick recibe uno de los resultados que
 *   describe map-search.mjs. onShowType: muestra en el mapa un tipo oculto. onDo: lo que hay que abrir (una
 *   herramienta, buscar lo más cercano). onPasteList: se pegó una lista de lugares. onGuide: abre un tema de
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
  useEffect(() => {
    const seq = ++seqRef.current;
    enterRef.current = null;
    if (query.length < 2) {
      setFound(null);
      return undefined;
    }
    const timer = setTimeout(async () => {
      let list = [];
      let failure = null;
      try {
        list = (await atlas.search.query(worldId, query)) ?? [];
      } catch (err) {
        failure = String(err?.message ?? err);
      }
      if (seq === seqRef.current) setFound({ worldId, query, list, error: failure });
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [query, worldId]);

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => {
      if (!boxRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDoc);
    return () => document.removeEventListener('pointerdown', onDoc);
  }, [open]);

  const coords = parseCoords(query);
  const sections = open && !coords ? typeSections(query, scope) : [];
  const saved = found ? withoutListed(found.list, sections) : [];
  // Mientras llega lo nuevo se ven los resultados de antes, ordenados con lo que los encontró.
  const { blocks, notes, first: firstFound } = orderResults(found?.query ?? query, saved, sections);
  const error = found?.error ?? null;
  const searching = open && !coords;
  // Lo que se busca con "Lo más cercano": por lo que hay adentro ("elytra") y los biomas.
  const places = searching ? [...findInside(query, genVersion), ...findBiomes(query, { dim, genVersion })] : [];
  const placesFound = saved.length > 0 || sections.length > 0 || places.length > 0;
  const byName = searching ? findCommands(query) : [];
  const guide = searching ? findInGuide(query, { caps, gameVersion, commands: byName, placesFound: placesFound || byName.length > 0 }) : NO_GUIDE;
  const nothing = !placesFound && !byName.length && !guide.topics.length && !guide.features.length;
  const commands = searching && nothing && found !== null ? findCommands(query, { byWords: true }) : byName;
  const total = (coords ? 1 : 0) + saved.length + sections.reduce((sum, s) => sum + s.results.length, 0) + places.length + commands.length + guide.topics.length + guide.features.length;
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
          {blocks.map((b) =>
            b.kind === 'type' ? (
              <TypeSection key={b.section.type} section={b.section} onPick={pick} onShowType={onShowType} onDo={doIt} />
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
          {notes.length > 0 && (
            <section className="map-search-section" aria-label={t('En tus notas')}>
              <h3>{t('En tus notas')}</h3>
              <ul>
                {notes.map((r, i) => (
                  <li key={savedKey(r, i)}>
                    <SavedResult result={r} note={aroundMatch(r.snippet, found.query)} onPick={pick} />
                  </li>
                ))}
              </ul>
            </section>
          )}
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
