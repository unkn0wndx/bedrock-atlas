// Búsqueda del mapa: coordenadas ("184 -96"), marcadores y notas (la base de datos) y tipos
// de estructura ("naufragio": las que ya se ven, de la más cercana al centro a la más lejana).
// Qué entiende está en ui/src/map/map-search.mjs; aquí se dibuja y se maneja con el teclado.
//
// Para agregar "la más cercana en todo el mundo": va en la sección de su tipo, como otro
// resultado o como otra acción (ver TypeSection y map-search.mjs).

import { useEffect, useId, useRef, useState } from 'react';
import { atlas } from '../../api/atlas.js';
import { useBackHandler } from '../../components/back-button.js';
import { Icon, StructureIcon } from '../../map/icons.jsx';
import { MarkerChip } from '../../map/MarkerBadge.jsx';
import { parseCoords, resultTitle, typeSections, withoutListed } from '../../map/map-search.mjs';
import { DIM_LABELS, statusLabel } from '../../map/structure-types.mjs';
import { axis, blocksText } from './ItemButton.jsx';
import { rescueFocus } from './rescue-focus.js';

const SEARCH_DELAY_MS = 250;
/** Lo que se recorre con las flechas. */
const CHOICES = '.map-search-result, .map-search-action';

const isTouch = () => window.matchMedia?.('(pointer: coarse)').matches ?? false;

function Result({ icon, title, meta, onClick }) {
  return (
    <button type="button" className="map-search-result" onClick={onClick}>
      {icon}
      <span className="map-search-text">
        <span className="map-search-title">{title}</span>
        <span className="map-search-meta">{meta}</span>
      </span>
    </button>
  );
}

const TypeIcon = ({ type }) => (
  <span className="map-search-icon" aria-hidden="true">
    <StructureIcon type={type} size={16} />
  </span>
);

function TypeSection({ section, onPick, onShowType }) {
  const { type, label, results, note, action } = section;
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
                meta={`${r.item.orphan ? 'Huérfana' : statusLabel(r.item.status)} · ${blocksText(r.distance)} del centro`}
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
              Mostrar
            </button>
          )}
        </p>
      )}
    </section>
  );
}

/**
 * @param {{
 *   worldId: string,
 *   dim: 'overworld'|'nether'|'end',
 *   scope: Parameters<typeof typeSections>[1],
 *   onPick: (result: object) => void,
 *   onShowType: (type: string) => void,
 *   ask?: { text: string, key: number }|null,
 * }} props
 *   scope: lo que hay en el mapa (typeSections). onPick recibe uno de los resultados que
 *   describe map-search.mjs. onShowType: muestra en el mapa un tipo oculto. ask: otra pantalla
 *   pidió buscar: con `key` nueva, pone ese texto y deja el campo listo para escribir.
 */
export default function MapSearch({ worldId, dim, scope, onPick, onShowType, ask = null }) {
  const id = useId();
  const [text, setText] = useState('');
  /** Marcadores y notas que encontró la base de datos (null: todavía no se busca). */
  const [found, setFound] = useState(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(null);
  const seqRef = useRef(0);
  const boxRef = useRef(null);
  const inputRef = useRef(null);
  const quietFocusRef = useRef(false);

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
    if (query.length < 2) {
      setFound(null);
      setError(null);
      return undefined;
    }
    const t = setTimeout(async () => {
      let list = [];
      let failure = null;
      try {
        list = (await atlas.search.query(worldId, query)) ?? [];
      } catch (err) {
        failure = String(err?.message ?? err);
      }
      if (seq !== seqRef.current) return;
      setFound(list);
      setError(failure);
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(t);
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
  const saved = found ? withoutListed(found, sections) : [];
  const structures = sections.flatMap((s) => s.results);
  const first = coords ? { kind: 'coords', ...coords } : saved[0] ?? structures[0] ?? null;
  const total = (coords ? 1 : 0) + saved.length + structures.length;
  const showList = open && query.length >= 2 && (found !== null || Boolean(coords) || sections.length > 0);
  useBackHandler(showList, () => setOpen(false));

  function pick(r) {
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
    onPick(r);
  }

  const choices = () => [...boxRef.current.querySelectorAll(CHOICES)];

  function onKeyDown(e) {
    if (e.key === 'Escape') {
      setOpen(false);
    } else if (e.key === 'Enter' && first) {
      e.preventDefault();
      pick(first);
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
        Buscar marcadores, estructuras o coordenadas
      </label>
      <input
        ref={inputRef}
        id={`${id}-q`}
        type="search"
        placeholder="Marcador, estructura o X Z"
        value={text}
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="search"
        aria-controls={showList ? `${id}-list` : undefined}
        aria-expanded={showList}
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
        {!showList ? '' : error && !total ? 'No se pudo buscar' : `${total} ${total === 1 ? 'resultado' : 'resultados'}`}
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
              title={`Ir a ${axis('X', coords.x)} · ${axis('Z', coords.z)}`}
              meta={`En ${DIM_LABELS[dim]}, la dimensión que estás viendo`}
              onClick={() => pick({ kind: 'coords', ...coords })}
            />
          )}
          {error && <p className="map-search-empty">No se pudieron buscar tus marcadores y notas: {error}</p>}
          {saved.length > 0 && (
            <ul aria-label="Tus marcadores y notas">
              {saved.map((r, i) => (
                <li key={`${r.kind}-${r.markerId ?? r.type}-${r.x}-${r.z}-${i}`}>
                  <Result
                    icon={r.kind === 'marker' ? <MarkerChip marker={r} size={28} /> : <TypeIcon type={r.type} />}
                    title={resultTitle(r)}
                    meta={`${DIM_LABELS[r.dim] ?? r.dim} · ${axis('X', r.x)} · ${axis('Z', r.z)}${r.snippet ? ` · ${r.snippet}` : ''}`}
                    onClick={() => pick(r)}
                  />
                </li>
              ))}
            </ul>
          )}
          {sections.map((s) => (
            <TypeSection key={s.type} section={s} onPick={pick} onShowType={onShowType} />
          ))}
          {!error && !total && !sections.length && (
            <p className="map-search-empty">Nada con “{query}”. Prueba con el nombre de un marcador, algo de tus notas, un tipo de estructura o unas coordenadas.</p>
          )}
        </div>
      )}
    </div>
  );
}
