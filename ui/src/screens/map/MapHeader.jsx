// Encabezado del mapa: nombre del mundo, seed, spawn, generación fijada,
// cambio de dimensión, búsqueda y "Agregar marcador".

import { useEffect, useId, useRef, useState } from 'react';
import { Icon, StructureIcon } from '../../map/icons.jsx';
import { MarkerChip } from '../../map/MarkerBadge.jsx';
import { DIM_LABELS } from '../../map/structure-types.mjs';

const DIMS = ['overworld', 'nether', 'end'];

function SearchBox({ worldId, onPick }) {
  const id = useId();
  const [text, setText] = useState('');
  const [results, setResults] = useState(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(null);
  const seqRef = useRef(0);
  const boxRef = useRef(null);

  useEffect(() => {
    const q = text.trim();
    if (q.length < 2) {
      setResults(null);
      setError(null);
      return undefined;
    }
    const seq = ++seqRef.current;
    const t = setTimeout(async () => {
      try {
        const list = await window.atlas.search.query(worldId, q);
        if (seq !== seqRef.current) return;
        setResults(list ?? []);
        setError(null);
        setOpen(true);
      } catch (err) {
        if (seq !== seqRef.current) return;
        setResults([]);
        setError(String(err?.message ?? err));
        setOpen(true);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [text, worldId]);

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => {
      if (!boxRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDoc);
    return () => document.removeEventListener('pointerdown', onDoc);
  }, [open]);

  function pick(r) {
    setOpen(false);
    onPick(r);
  }

  function onKeyDown(e) {
    if (e.key === 'Escape') {
      setOpen(false);
    } else if (e.key === 'Enter' && results?.length) {
      e.preventDefault();
      pick(results[0]);
    } else if (e.key === 'ArrowDown' && results?.length) {
      e.preventDefault();
      setOpen(true);
      boxRef.current?.querySelector('.map-search-result')?.focus();
    }
  }

  function onListKeyDown(e) {
    const items = [...boxRef.current.querySelectorAll('.map-search-result')];
    const i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' && i < items.length - 1) {
      e.preventDefault();
      items[i + 1].focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (i > 0) items[i - 1].focus();
      else boxRef.current.querySelector('input')?.focus();
    } else if (e.key === 'Escape') {
      setOpen(false);
      boxRef.current.querySelector('input')?.focus();
    }
  }

  const showList = open && results !== null;
  return (
    <div className="map-search" ref={boxRef}>
      <label htmlFor={`${id}-q`} className="map-sr-only">
        Buscar
      </label>
      <input
        id={`${id}-q`}
        type="search"
        placeholder="Buscar marcadores o estructuras"
        value={text}
        autoComplete="off"
        aria-controls={showList ? `${id}-list` : undefined}
        aria-expanded={showList}
        onChange={(e) => setText(e.target.value)}
        onFocus={() => results && setOpen(true)}
        onKeyDown={onKeyDown}
      />
      <span className="map-sr-only" aria-live="polite">
        {results === null ? '' : error ? 'No se pudo buscar' : `${results.length} ${results.length === 1 ? 'resultado' : 'resultados'}`}
      </span>
      {showList && (
        <div className="map-search-popup" id={`${id}-list`} onKeyDown={onListKeyDown}>
          {error && <p className="map-search-empty">No se pudo buscar: {error}</p>}
          {!error && results.length === 0 && <p className="map-search-empty">Nada con “{text.trim()}”.</p>}
          {results.length > 0 && (
            <ul>
              {results.map((r, i) => (
                <li key={`${r.kind}-${r.markerId ?? r.type}-${r.x}-${r.z}-${i}`}>
                  <button type="button" className="map-search-result" onClick={() => pick(r)}>
                    {r.kind === 'marker' ? (
                      <MarkerChip marker={r} size={28} />
                    ) : (
                      <span className="map-search-icon" aria-hidden="true">
                        <StructureIcon type={r.type} size={16} />
                      </span>
                    )}
                    <span className="map-search-text">
                      <span className="map-search-title">{r.title}</span>
                      <span className="map-search-meta">
                        {DIM_LABELS[r.dim] ?? r.dim} · X {r.x} · Z {r.z}
                        {r.snippet ? ` · ${r.snippet}` : ''}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export default function MapHeader({ world, spawn, dim, onDim, onSearchPick, onAddMarker }) {
  return (
    <header className="map-header">
      <div className="map-title">
        <h1>{world.name}</h1>
        <div className="map-meta">
          <span>Seed {world.seed}</span>
          <span>{spawn ? `Spawn ${spawn.x}, ${spawn.z}` : 'Spawn…'}</span>
          <span className="map-meta-lock">
            <Icon name="lock" size={12} />
            Mapa fijado a la generación {world.genVersion}
          </span>
        </div>
      </div>
      <div role="group" aria-label="Dimensión" className="map-dims">
        {DIMS.map((d) => (
          <button key={d} type="button" aria-pressed={dim === d} onClick={() => onDim(d)}>
            {DIM_LABELS[d]}
          </button>
        ))}
      </div>
      <SearchBox worldId={world.id} onPick={onSearchPick} />
      <button type="button" className="map-btn-primary map-add-marker" onClick={onAddMarker}>
        <Icon name="plus" size={16} strokeWidth={2.2} />
        <span className="map-add-marker-label">Agregar marcador</span>
      </button>
    </header>
  );
}
